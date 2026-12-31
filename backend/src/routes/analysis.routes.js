import { Router } from 'express';
import fs from 'node:fs';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/auth.js';
import { uploadAudio } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { newId, normalizePhone, nowIso, safeEqual, sha256File } from '../utils/crypto.js';
import { analyzeTranscript } from '../services/nlpPatternService.js';
import { analyzeVoiceSample } from '../services/mlAdapter.js';
import { combineVoiceAndTextRisk } from '../services/riskEngine.js';
import { broadcastToCyberCell, broadcastToLiveSession } from '../services/wsHub.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

const startLiveSchema = z.object({
  callerPhone: z.string().max(25).optional(),
  callerLabel: z.string().max(120).optional(),
  claimedIdentity: z.string().max(120).optional(),
  matchedFamilyContactId: z.string().max(80).optional(),
  language: z.string().max(20).optional().default('auto'),
});

const liveChunkSchema = z.object({
  chunkIndex: z.number().int().min(0),
  transcriptSegment: z.string().max(4000).optional().default(''),
  audioBase64: z.string().optional(),
  mimeType: z.string().max(60).optional().default('audio/wav'),
  hintCloneProbability: z.number().min(0).max(1).optional(),
});

const transcriptScanSchema = z.object({
  transcript: z.string().min(3).max(15000),
  callerPhone: z.string().max(25).optional(),
  callerLabel: z.string().max(120).optional(),
  claimedIdentity: z.string().max(120).optional(),
  language: z.string().max(20).optional().default('auto'),
  hintCloneProbability: z.number().min(0).max(1).optional(),
});

const mlWebhookSchema = z.object({
  sessionId: z.string().min(4),
  cloneProbability: z.number().min(0).max(1),
  isLikelyCloned: z.boolean().optional(),
  transcript: z.string().optional(),
  speakerClusterId: z.string().optional(),
  audioFingerprint: z.string().optional(),
  modelVersion: z.string().optional(),
  explanations: z.array(z.string()).optional(),
});

function serializeSession(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    mode: row.mode,
    status: row.status,
    callerPhone: row.caller_phone,
    callerLabel: row.caller_label,
    claimedIdentity: row.claimed_identity,
    matchedFamilyContactId: row.matched_family_contact_id,
    familyVerified: Boolean(row.family_verified),
    audio: row.audio_file_name
      ? {
          fileName: row.audio_file_name,
          mimeType: row.audio_mime_type,
          sizeBytes: row.audio_size_bytes,
          durationSec: row.audio_duration_sec,
          sha256: row.audio_sha256,
          fingerprint: row.audio_fingerprint,
        }
      : null,
    speakerClusterId: row.speaker_cluster_id,
    transcript: row.transcript,
    language: row.language,
    cloneProbability: row.clone_probability,
    isLikelyCloned: Boolean(row.is_likely_cloned),
    manipulationScore: row.manipulation_score,
    combinedRiskScore: row.combined_risk_score,
    riskLevel: row.risk_level,
    recommendedAction: row.recommended_action,
    detectedPatterns: parseJsonSafe(row.detected_patterns, []),
    explanations: parseJsonSafe(row.explanations, []),
    mlEngine: row.ml_engine,
    mlModelVersion: row.ml_model_version,
    mlLatencyMs: row.ml_latency_ms,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Webhook callback endpoint for asynchronous AI/ML team jobs.
 * Authenticated via X-ML-Webhook-Secret header (no user JWT required).
 */
router.post(
  '/ml-webhook',
  validate(mlWebhookSchema),
  asyncHandler(async (req, res) => {
    const providedSecret = req.headers['x-ml-webhook-secret'] || '';
    if (!safeEqual(providedSecret, env.ML_WEBHOOK_SECRET)) {
      throw new ApiError(401, 'Invalid ML webhook secret', 'INVALID_WEBHOOK_SECRET');
    }

    const db = getDb();
    const session = db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(req.body.sessionId);
    if (!session) {
      throw new ApiError(404, 'Voice session not found', 'SESSION_NOT_FOUND');
    }

    const transcript = req.body.transcript || session.transcript || '';
    const nlp = analyzeTranscript(transcript);
    const combined = combineVoiceAndTextRisk({
      cloneProbability: req.body.cloneProbability,
      manipulationScore: nlp.manipulationScore,
      familyVerified: Boolean(session.family_verified),
      mode: session.mode,
    });

    const isCloned = req.body.isLikelyCloned ?? req.body.cloneProbability >= 0.6;
    const explanations = [
      ...(req.body.explanations || []),
      ...nlp.explanations,
    ];
    const now = nowIso();

    db.prepare(
      `UPDATE voice_sessions
       SET transcript = ?, clone_probability = ?, is_likely_cloned = ?, manipulation_score = ?,
           combined_risk_score = ?, risk_level = ?, recommended_action = ?, detected_patterns = ?,
           explanations = ?, speaker_cluster_id = ?, audio_fingerprint = ?, ml_engine = 'ml_service',
           ml_model_version = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      transcript,
      req.body.cloneProbability,
      isCloned ? 1 : 0,
      nlp.manipulationScore,
      combined.score,
      combined.riskLevel,
      combined.decision,
      JSON.stringify(nlp.detectedPatterns),
      JSON.stringify(explanations),
      req.body.speakerClusterId || session.speaker_cluster_id,
      req.body.audioFingerprint || session.audio_fingerprint,
      req.body.modelVersion || 'external-ml-async',
      combined.riskLevel === 'HIGH' || combined.riskLevel === 'CRITICAL' ? 'FLAGGED' : 'COMPLETED',
      now,
      session.id
    );

    const updated = db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(session.id);
    const serialized = serializeSession(updated);

    broadcastToLiveSession(session.id, 'ML_RESULT_UPDATED', serialized);
    if (combined.riskLevel === 'HIGH' || combined.riskLevel === 'CRITICAL') {
      broadcastToCyberCell('HIGH_RISK_SESSION_ALERT', serialized);
    }

    res.json({ success: true, data: serialized });
  })
);

// All remaining endpoints require user authentication
router.use(authenticate);

/**
 * 1) Analyze an uploaded suspicious voice recording (multipart/form-data: audio file + optional metadata)
 */
router.post(
  '/upload',
  uploadAudio.single('audio'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, 'Please attach an audio file in form field "audio"', 'AUDIO_REQUIRED');
    }

    const db = getDb();
    const {
      callerPhone,
      callerLabel,
      claimedIdentity,
      matchedFamilyContactId,
      transcript = '',
      language = 'auto',
      hintCloneProbability,
    } = req.body || {};

    const parsedHint =
      hintCloneProbability !== undefined && hintCloneProbability !== ''
        ? Number(hintCloneProbability)
        : undefined;

    const nlpInitial = analyzeTranscript(transcript);
    const mlResult = await analyzeVoiceSample({
      filePath: req.file.path,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      transcript,
      manipulationScore: nlpInitial.manipulationScore,
      hintCloneProbability: parsedHint,
    });

    const finalTranscript = mlResult.transcriptFromMl || transcript;
    const nlp = mlResult.transcriptFromMl ? analyzeTranscript(finalTranscript) : nlpInitial;

    const combined = combineVoiceAndTextRisk({
      cloneProbability: mlResult.cloneProbability,
      manipulationScore: nlp.manipulationScore,
      familyVerified: false,
      mode: 'RECORDING',
    });

    const sha256 = sha256File(req.file.path);
    const id = newId('ses');
    const now = nowIso();
    const explanations = [...(mlResult.flags || []), ...nlp.explanations];
    const status = combined.riskLevel === 'HIGH' || combined.riskLevel === 'CRITICAL' ? 'FLAGGED' : 'COMPLETED';

    // Validate matchedFamilyContactId belongs to user if supplied
    let safeFamilyId = null;
    if (matchedFamilyContactId) {
      const fam = db
        .prepare('SELECT id FROM family_contacts WHERE id = ? AND user_id = ?')
        .get(matchedFamilyContactId, req.user.id);
      if (fam) safeFamilyId = fam.id;
    }

    db.prepare(
      `INSERT INTO voice_sessions
        (id, user_id, mode, status, caller_phone, caller_label, claimed_identity, matched_family_contact_id,
         audio_file_name, audio_storage_path, audio_mime_type, audio_size_bytes, audio_duration_sec,
         audio_sha256, audio_fingerprint, speaker_cluster_id, transcript, language,
         clone_probability, is_likely_cloned, manipulation_score, combined_risk_score,
         risk_level, recommended_action, detected_patterns, explanations,
         ml_engine, ml_model_version, ml_latency_ms, ml_raw_response,
         started_at, ended_at, created_at, updated_at)
       VALUES (?, ?, 'RECORDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user.id,
      status,
      normalizePhone(callerPhone),
      callerLabel || null,
      claimedIdentity || null,
      safeFamilyId,
      req.file.originalname,
      req.file.path,
      req.file.mimetype,
      req.file.size,
      mlResult.durationSec,
      sha256,
      mlResult.audioFingerprint,
      mlResult.speakerClusterId,
      finalTranscript,
      language,
      mlResult.cloneProbability,
      mlResult.isLikelyCloned ? 1 : 0,
      nlp.manipulationScore,
      combined.score,
      combined.riskLevel,
      combined.decision,
      JSON.stringify(nlp.detectedPatterns),
      JSON.stringify(explanations),
      mlResult.engine,
      mlResult.modelVersion,
      mlResult.latencyMs,
      JSON.stringify(mlResult.rawResponse || {}),
      now,
      now,
      now,
      now
    );

    const row = db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(id);
    const data = serializeSession(row);

    logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'VOICE_RECORDING_ANALYZED',
      entityType: 'VOICE_SESSION',
      entityId: id,
      ipAddress: req.ip,
      metadata: {
        cloneProbability: mlResult.cloneProbability,
        riskLevel: combined.riskLevel,
        engine: mlResult.engine,
      },
    });

    if (combined.riskLevel === 'HIGH' || combined.riskLevel === 'CRITICAL') {
      broadcastToCyberCell('HIGH_RISK_SESSION_ALERT', data);
    }

    res.status(201).json({
      success: true,
      data: {
        ...data,
        extractedEntities: nlp.extractedEntities,
        modusOperandiTags: nlp.modusOperandiTags,
      },
    });
  })
);

/**
 * 2) Analyze a conversation transcript directly (quick check / WhatsApp / call notes)
 */
router.post(
  '/transcript',
  validate(transcriptScanSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { transcript, callerPhone, callerLabel, claimedIdentity, language, hintCloneProbability } = req.body;

    const nlp = analyzeTranscript(transcript);
    const mlResult = await analyzeVoiceSample({
      transcript,
      manipulationScore: nlp.manipulationScore,
      hintCloneProbability,
    });

    const combined = combineVoiceAndTextRisk({
      cloneProbability: mlResult.cloneProbability,
      manipulationScore: nlp.manipulationScore,
      familyVerified: false,
      mode: 'TRANSCRIPT_ONLY',
    });

    const id = newId('ses');
    const now = nowIso();
    const status = combined.riskLevel === 'HIGH' || combined.riskLevel === 'CRITICAL' ? 'FLAGGED' : 'COMPLETED';
    const explanations = [...(mlResult.flags || []), ...nlp.explanations];

    db.prepare(
      `INSERT INTO voice_sessions
        (id, user_id, mode, status, caller_phone, caller_label, claimed_identity, transcript, language,
         clone_probability, is_likely_cloned, manipulation_score, combined_risk_score,
         risk_level, recommended_action, detected_patterns, explanations,
         ml_engine, ml_model_version, ml_latency_ms, started_at, ended_at, created_at, updated_at)
       VALUES (?, ?, 'TRANSCRIPT_ONLY', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user.id,
      status,
      normalizePhone(callerPhone),
      callerLabel || null,
      claimedIdentity || null,
      transcript,
      language,
      mlResult.cloneProbability,
      mlResult.isLikelyCloned ? 1 : 0,
      nlp.manipulationScore,
      combined.score,
      combined.riskLevel,
      combined.decision,
      JSON.stringify(nlp.detectedPatterns),
      JSON.stringify(explanations),
      mlResult.engine,
      mlResult.modelVersion,
      mlResult.latencyMs,
      now,
      now,
      now,
      now
    );

    const row = db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(id);
    res.status(201).json({
      success: true,
      data: {
        ...serializeSession(row),
        extractedEntities: nlp.extractedEntities,
        modusOperandiTags: nlp.modusOperandiTags,
      },
    });
  })
);

/**
 * 3) Live Audio Session Lifecycle: Start -> Send Chunks -> End
 */
router.post(
  '/sessions/start',
  validate(startLiveSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { callerPhone, callerLabel, claimedIdentity, matchedFamilyContactId, language } = req.body;
    const id = newId('ses');
    const now = nowIso();

    let safeFamilyId = null;
    if (matchedFamilyContactId) {
      const fam = db
        .prepare('SELECT id FROM family_contacts WHERE id = ? AND user_id = ?')
        .get(matchedFamilyContactId, req.user.id);
      if (fam) safeFamilyId = fam.id;
    }

    db.prepare(
      `INSERT INTO voice_sessions
        (id, user_id, mode, status, caller_phone, caller_label, claimed_identity,
         matched_family_contact_id, language, started_at, created_at, updated_at)
       VALUES (?, ?, 'LIVE', 'ACTIVE', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user.id,
      normalizePhone(callerPhone),
      callerLabel || null,
      claimedIdentity || null,
      safeFamilyId,
      language,
      now,
      now,
      now
    );

    const row = db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(id);
    res.status(201).json({
      success: true,
      data: {
        session: serializeSession(row),
        websocketUrl: `/ws/live?sessionId=${id}`,
      },
    });
  })
);

router.post(
  '/sessions/:sessionId/chunk',
  validate(liveChunkSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const session = db
      .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
      .get(req.params.sessionId, req.user.id);

    if (!session) {
      throw new ApiError(404, 'Live session not found', 'SESSION_NOT_FOUND');
    }
    if (session.status === 'COMPLETED') {
      throw new ApiError(409, 'Live session has already ended', 'SESSION_CLOSED');
    }

    const { chunkIndex, transcriptSegment, audioBase64, mimeType, hintCloneProbability } = req.body;
    const buffer = audioBase64 ? Buffer.from(audioBase64, 'base64') : null;

    const mergedTranscript = [session.transcript || '', transcriptSegment || ''].filter(Boolean).join(' ').trim();
    const nlp = analyzeTranscript(mergedTranscript);
    const mlResult = await analyzeVoiceSample({
      buffer,
      mimeType,
      transcript: transcriptSegment,
      sessionId: session.id,
      chunkIndex,
      manipulationScore: nlp.manipulationScore,
      hintCloneProbability,
    });

    const chunkRisk = combineVoiceAndTextRisk({
      cloneProbability: mlResult.cloneProbability,
      manipulationScore: nlp.manipulationScore,
      familyVerified: Boolean(session.family_verified),
      mode: buffer ? 'LIVE' : 'TRANSCRIPT_ONLY',
    });

    // Running peak/weighted smoothing for live session
    const updatedCloneProb = Number(
      Math.max(session.clone_probability * 0.75, mlResult.cloneProbability).toFixed(4)
    );
    const sessionRisk = combineVoiceAndTextRisk({
      cloneProbability: updatedCloneProb,
      manipulationScore: nlp.manipulationScore,
      familyVerified: Boolean(session.family_verified),
      mode: 'LIVE',
    });

    const chunkId = newId('chk');
    const now = nowIso();
    db.prepare(
      `INSERT INTO analysis_chunks
        (id, session_id, chunk_index, transcript_segment, clone_probability, manipulation_score,
         chunk_risk_score, detected_patterns, rms_energy, silence_ratio, engine, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      chunkId,
      session.id,
      chunkIndex,
      transcriptSegment,
      mlResult.cloneProbability,
      nlp.manipulationScore,
      chunkRisk.score,
      JSON.stringify(nlp.detectedPatterns),
      mlResult.rmsEnergy,
      mlResult.silenceRatio,
      mlResult.engine,
      mlResult.latencyMs,
      now
    );

    const nextStatus =
      sessionRisk.riskLevel === 'HIGH' || sessionRisk.riskLevel === 'CRITICAL' ? 'FLAGGED' : 'ACTIVE';
    const explanations = [...new Set([...(mlResult.flags || []), ...nlp.explanations])];

    db.prepare(
      `UPDATE voice_sessions
       SET transcript = ?, clone_probability = ?, is_likely_cloned = ?, manipulation_score = ?,
           combined_risk_score = ?, risk_level = ?, recommended_action = ?,
           detected_patterns = ?, explanations = ?, audio_fingerprint = ?, speaker_cluster_id = ?,
           ml_engine = ?, ml_model_version = ?, ml_latency_ms = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      mergedTranscript,
      updatedCloneProb,
      updatedCloneProb >= 0.6 ? 1 : 0,
      nlp.manipulationScore,
      sessionRisk.score,
      sessionRisk.riskLevel,
      sessionRisk.decision,
      JSON.stringify(nlp.detectedPatterns),
      JSON.stringify(explanations),
      mlResult.audioFingerprint || session.audio_fingerprint,
      mlResult.speakerClusterId || session.speaker_cluster_id,
      mlResult.engine,
      mlResult.modelVersion,
      mlResult.latencyMs,
      nextStatus,
      now,
      session.id
    );

    const alertPayload = {
      chunkId,
      chunkIndex,
      cloneProbability: mlResult.cloneProbability,
      sessionCloneProbability: updatedCloneProb,
      manipulationScore: nlp.manipulationScore,
      combinedRiskScore: sessionRisk.score,
      riskLevel: sessionRisk.riskLevel,
      recommendedAction: sessionRisk.decision,
      detectedPatterns: nlp.detectedPatterns,
      explanations,
      engine: mlResult.engine,
      latencyMs: mlResult.latencyMs,
    };

    broadcastToLiveSession(session.id, 'CHUNK_ANALYZED', alertPayload);
    if (sessionRisk.riskLevel === 'HIGH' || sessionRisk.riskLevel === 'CRITICAL') {
      broadcastToLiveSession(session.id, 'FRAUD_ALERT', alertPayload);
    }

    res.json({ success: true, data: alertPayload });
  })
);

router.post(
  '/sessions/:sessionId/end',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const session = db
      .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
      .get(req.params.sessionId, req.user.id);

    if (!session) {
      throw new ApiError(404, 'Session not found', 'SESSION_NOT_FOUND');
    }

    const now = nowIso();
    const finalStatus =
      session.risk_level === 'HIGH' || session.risk_level === 'CRITICAL' ? 'FLAGGED' : 'COMPLETED';
    db.prepare(
      'UPDATE voice_sessions SET status = ?, ended_at = ?, updated_at = ? WHERE id = ?'
    ).run(finalStatus, now, now, session.id);

    const updated = db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(session.id);
    const data = serializeSession(updated);
    broadcastToLiveSession(session.id, 'SESSION_ENDED', data);

    res.json({ success: true, data });
  })
);

/**
 * 4) List & inspect user's voice analysis sessions
 */
router.get('/sessions', (req, res) => {
  const db = getDb();
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const riskLevel = req.query.riskLevel;

  let where = 'WHERE user_id = ?';
  const params = [req.user.id];
  if (riskLevel && ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(riskLevel)) {
    where += ' AND risk_level = ?';
    params.push(riskLevel);
  }

  const rows = db
    .prepare(`SELECT * FROM voice_sessions ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) AS c FROM voice_sessions ${where}`).get(...params).c;

  res.json({
    success: true,
    data: rows.map(serializeSession),
    pagination: { total, limit, offset },
  });
});

router.get('/sessions/:sessionId', (req, res) => {
  const db = getDb();
  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(req.user.role);
  const session = isOfficer
    ? db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(req.params.sessionId)
    : db
        .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.sessionId, req.user.id);

  if (!session) {
    throw new ApiError(404, 'Voice session not found', 'SESSION_NOT_FOUND');
  }

  const chunks = db
    .prepare('SELECT * FROM analysis_chunks WHERE session_id = ? ORDER BY chunk_index ASC')
    .all(session.id)
    .map((c) => ({
      id: c.id,
      chunkIndex: c.chunk_index,
      transcriptSegment: c.transcript_segment,
      cloneProbability: c.clone_probability,
      manipulationScore: c.manipulation_score,
      chunkRiskScore: c.chunk_risk_score,
      detectedPatterns: parseJsonSafe(c.detected_patterns, []),
      rmsEnergy: c.rms_energy,
      silenceRatio: c.silence_ratio,
      engine: c.engine,
      latencyMs: c.latency_ms,
      createdAt: c.created_at,
    }));

  res.json({
    success: true,
    data: {
      ...serializeSession(session),
      chunks,
    },
  });
});

router.get('/sessions/:sessionId/audio', (req, res) => {
  const db = getDb();
  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(req.user.role);
  const session = isOfficer
    ? db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(req.params.sessionId)
    : db
        .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
        .get(req.params.sessionId, req.user.id);

  if (!session || !session.audio_storage_path || !fs.existsSync(session.audio_storage_path)) {
    throw new ApiError(404, 'Audio file not found', 'AUDIO_NOT_FOUND');
  }

  res.setHeader('X-Content-SHA256', session.audio_sha256 || '');
  res.download(session.audio_storage_path, session.audio_file_name || 'recording.wav');
});

export default router;
