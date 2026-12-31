import { Router } from 'express';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../middleware/errorHandler.js';
import {
  generateCaseNumber,
  generateNcrpReference,
  newId,
  normalizePhone,
  normalizeUpi,
  nowIso,
} from '../utils/crypto.js';
import { analyzeTranscript } from '../services/nlpPatternService.js';
import { addEvidenceItem } from '../services/evidenceService.js';
import { linkIncident, upsertWatchlistFromIncident } from '../services/caseLinker.js';
import { build1930Dossier } from '../services/report1930Service.js';
import { broadcastToCyberCell } from '../services/wsHub.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(authenticate);

const createIncidentSchema = z.object({
  sessionId: z.string().optional(),
  paymentAssessmentId: z.string().optional(),
  title: z.string().min(4).max(160),
  description: z.string().min(10).max(5000),
  incidentType: z
    .enum([
      'VOICE_CLONE_IMPERSONATION',
      'FAMILY_EMERGENCY_SCAM',
      'DIGITAL_ARREST_COERCION',
      'UPI_CREDENTIAL_THEFT',
      'OTHER',
    ])
    .optional()
    .default('VOICE_CLONE_IMPERSONATION'),
  suspectPhone: z.string().max(25).optional(),
  suspectUpiId: z.string().max(120).optional(),
  suspectBankAccount: z.string().max(40).optional(),
  suspectIfsc: z.string().max(20).optional(),
  suspectName: z.string().max(120).optional(),
  claimedRelationship: z.string().max(80).optional(),
  amountRequestedInr: z.number().nonnegative().optional(),
  amountLostInr: z.number().nonnegative().optional().default(0),
  moneySavedInr: z.number().nonnegative().optional().default(0),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  callTimestamp: z.string().optional(),
  transcriptSnapshot: z.string().max(15000).optional(),
  modusOperandiTags: z.array(z.string()).optional(),
});

function serializeIncident(row) {
  return {
    id: row.id,
    caseNumber: row.case_number,
    userId: row.user_id,
    sessionId: row.session_id,
    paymentAssessmentId: row.payment_assessment_id,
    title: row.title,
    description: row.description,
    incidentType: row.incident_type,
    status: row.status,
    severity: row.severity,
    riskScore: row.risk_score,
    suspectPhone: row.suspect_phone,
    suspectUpiId: row.suspect_upi_id,
    suspectBankAccount: row.suspect_bank_account,
    suspectIfsc: row.suspect_ifsc,
    suspectName: row.suspect_name,
    claimedRelationship: row.claimed_relationship,
    amountRequestedInr: row.amount_requested_inr,
    amountLostInr: row.amount_lost_inr,
    moneySavedInr: row.money_saved_inr,
    city: row.city,
    state: row.state,
    callTimestamp: row.call_timestamp,
    modusOperandiTags: parseJsonSafe(row.modus_operandi_tags, []),
    transcriptSnapshot: row.transcript_snapshot,
    audioSha256: row.audio_sha256,
    audioFingerprint: row.audio_fingerprint,
    speakerClusterId: row.speaker_cluster_id,
    ncrpReferenceNo: row.ncrp_reference_no,
    escalated1930At: row.escalated_1930_at,
    assignedOfficerId: row.assigned_officer_id,
    clusterId: row.cluster_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Create a new fraud incident report.
 * Automatically:
 *  - Inherits voice analysis metadata & attaches tamper-evident audio/transcript evidence
 *  - Adds suspect indicators to fraud watchlist
 *  - Runs automated case linking engine to detect fraud rings!
 *  - Broadcasts live alert to Cyber Cell dashboard WebSocket
 */
router.post('/', validate(createIncidentSchema), (req, res) => {
  const db = getDb();
  const body = req.body;

  let session = null;
  if (body.sessionId) {
    session = db
      .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
      .get(body.sessionId, req.user.id);
    if (!session) throw new ApiError(404, 'Referenced voice session not found', 'SESSION_NOT_FOUND');
  }

  let assessment = null;
  if (body.paymentAssessmentId) {
    assessment = db
      .prepare('SELECT * FROM payment_assessments WHERE id = ? AND user_id = ?')
      .get(body.paymentAssessmentId, req.user.id);
  }

  const transcript = body.transcriptSnapshot || session?.transcript || '';
  const nlp = analyzeTranscript(`${body.description} ${transcript}`);
  const mergedTags = [
    ...new Set([
      ...(body.modusOperandiTags || []),
      ...nlp.modusOperandiTags,
    ]),
  ];

  const riskScore = Math.max(
    session?.combined_risk_score || 0,
    assessment?.risk_score || 0,
    nlp.manipulationScore,
    body.amountLostInr > 0 ? 75 : 40
  );

  let severity = 'MEDIUM';
  if (riskScore >= 80 || body.amountLostInr >= 50000) severity = 'CRITICAL';
  else if (riskScore >= 60 || body.amountLostInr >= 10000) severity = 'HIGH';
  else if (riskScore < 35) severity = 'LOW';

  const id = newId('inc');
  const caseNumber = generateCaseNumber();
  const now = nowIso();
  const suspectPhone = normalizePhone(body.suspectPhone || session?.caller_phone || assessment?.payee_phone);
  const suspectUpi = normalizeUpi(body.suspectUpiId || assessment?.payee_upi_id || nlp.extractedEntities.upiIds[0]);
  const suspectBank = body.suspectBankAccount || assessment?.payee_bank_account || null;
  const suspectIfsc = (body.suspectIfsc || assessment?.payee_ifsc || '').toUpperCase() || null;

  const amountRequested = body.amountRequestedInr ?? assessment?.amount_inr ?? null;
  const moneySaved =
    body.moneySavedInr ||
    (body.amountLostInr === 0 && amountRequested && (session?.risk_level === 'HIGH' || session?.risk_level === 'CRITICAL' || assessment?.decision === 'BLOCK')
      ? amountRequested
      : 0);

  db.prepare(
    `INSERT INTO incidents
      (id, case_number, user_id, session_id, payment_assessment_id, title, description, incident_type,
       status, severity, risk_score, suspect_phone, suspect_upi_id, suspect_bank_account, suspect_ifsc,
       suspect_name, claimed_relationship, amount_requested_inr, amount_lost_inr, money_saved_inr,
       city, state, call_timestamp, modus_operandi_tags, transcript_snapshot, audio_sha256,
       audio_fingerprint, speaker_cluster_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    caseNumber,
    req.user.id,
    session?.id || null,
    assessment?.id || null,
    body.title.trim(),
    body.description.trim(),
    body.incidentType,
    severity,
    Math.round(riskScore),
    suspectPhone,
    suspectUpi,
    suspectBank,
    suspectIfsc,
    body.suspectName || session?.caller_label || null,
    body.claimedRelationship || session?.claimed_identity || null,
    amountRequested,
    body.amountLostInr,
    moneySaved,
    body.city || req.user.city || null,
    body.state || req.user.state || null,
    body.callTimestamp || session?.started_at || now,
    JSON.stringify(mergedTags),
    transcript || null,
    session?.audio_sha256 || null,
    session?.audio_fingerprint || null,
    session?.speaker_cluster_id || null,
    now,
    now
  );

  // Auto-attach linked session audio & ML analysis report to tamper-evident evidence chain
  if (session?.audio_storage_path) {
    addEvidenceItem({
      incidentId: id,
      uploadedBy: req.user.id,
      evidenceType: 'AUDIO',
      title: `Call Recording (${session.audio_file_name || 'audio'})`,
      originalFilename: session.audio_file_name,
      storagePath: session.audio_storage_path,
      mimeType: session.audio_mime_type,
      sizeBytes: session.audio_size_bytes,
      overrideSha256: session.audio_sha256,
      payloadJson: { sessionId: session.id, durationSec: session.audio_duration_sec },
    });
  }
  if (session) {
    addEvidenceItem({
      incidentId: id,
      uploadedBy: req.user.id,
      evidenceType: 'ML_REPORT',
      title: 'VoiceGuard AI Detection Summary',
      payloadJson: {
        sessionId: session.id,
        cloneProbability: session.clone_probability,
        manipulationScore: session.manipulation_score,
        combinedRiskScore: session.combined_risk_score,
        riskLevel: session.risk_level,
        mlEngine: session.ml_engine,
        modelVersion: session.ml_model_version,
      },
    });
  }
  if (transcript) {
    addEvidenceItem({
      incidentId: id,
      uploadedBy: req.user.id,
      evidenceType: 'TRANSCRIPT',
      title: 'Conversation Transcript Snapshot',
      payloadJson: { transcript, detectedTags: mergedTags },
    });
  }

  const incident = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);

  // Populate watchlist & run automated similarity linking engine
  upsertWatchlistFromIncident(incident);
  const linkStats = linkIncident(id);
  const refreshed = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id);
  const data = serializeIncident(refreshed);

  logAudit({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'INCIDENT_REPORTED',
    entityType: 'INCIDENT',
    entityId: id,
    ipAddress: req.ip,
    metadata: { caseNumber, severity, clusterId: linkStats.clusterId, linksFound: linkStats.linksFound },
  });

  broadcastToCyberCell('NEW_INCIDENT', { incident: data, linkStats });

  res.status(201).json({
    success: true,
    data: {
      incident: data,
      caseLinking: linkStats,
      reportingChannels: {
        helpline: '1930',
        portal: 'https://cybercrime.gov.in',
        nextStep: `Call GET /api/v1/incidents/${id}/1930-dossier to download your official reporting package.`,
      },
    },
  });
});

router.get('/', (req, res) => {
  const db = getDb();
  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(req.user.role);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  const rows = isOfficer && req.query.scope === 'all'
    ? db.prepare('SELECT * FROM incidents ORDER BY created_at DESC LIMIT ? OFFSET ?').all(limit, offset)
    : db
        .prepare('SELECT * FROM incidents WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?')
        .all(req.user.id, limit, offset);

  res.json({
    success: true,
    data: rows.map(serializeIncident),
    pagination: { limit, offset, count: rows.length },
  });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!inc) throw new ApiError(404, 'Incident not found', 'INCIDENT_NOT_FOUND');

  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(req.user.role);
  if (!isOfficer && inc.user_id !== req.user.id) {
    throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
  }

  const evidenceCount = db
    .prepare('SELECT COUNT(*) AS c FROM evidence_items WHERE incident_id = ?')
    .get(inc.id).c;
  const linkedCases = db
    .prepare(
      `SELECT l.*,
              CASE WHEN l.incident_a_id = ? THEN i2.case_number ELSE i1.case_number END AS linked_case_number,
              CASE WHEN l.incident_a_id = ? THEN i2.id ELSE i1.id END AS linked_incident_id,
              CASE WHEN l.incident_a_id = ? THEN i2.title ELSE i1.title END AS linked_title
       FROM incident_links l
       JOIN incidents i1 ON i1.id = l.incident_a_id
       JOIN incidents i2 ON i2.id = l.incident_b_id
       WHERE l.incident_a_id = ? OR l.incident_b_id = ?
       ORDER BY l.similarity_score DESC`
    )
    .all(inc.id, inc.id, inc.id, inc.id, inc.id)
    .map((l) => ({
      linkedIncidentId: l.linked_incident_id,
      linkedCaseNumber: l.linked_case_number,
      linkedTitle: l.linked_title,
      similarityScore: l.similarity_score,
      linkStrength: l.link_strength,
      reasons: parseJsonSafe(l.reasons, []),
    }));

  const notes = isOfficer
    ? db
        .prepare(
          `SELECT n.*, u.full_name AS officer_name, u.badge_number
           FROM incident_notes n JOIN users u ON u.id = n.officer_id
           WHERE n.incident_id = ? ORDER BY n.created_at DESC`
        )
        .all(inc.id)
    : [];

  res.json({
    success: true,
    data: {
      ...serializeIncident(inc),
      evidenceCount,
      linkedCases,
      ...(isOfficer ? { officerNotes: notes } : {}),
    },
  });
});

/**
 * Generate 1930 / cybercrime.gov.in NCRP Incident Dossier (JSON or printable text)
 */
router.get('/:id/1930-dossier', (req, res) => {
  const db = getDb();
  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!inc) throw new ApiError(404, 'Incident not found', 'INCIDENT_NOT_FOUND');

  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(req.user.role);
  if (!isOfficer && inc.user_id !== req.user.id) {
    throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
  }

  const reporter = db
    .prepare('SELECT id, full_name, email, phone, city, state FROM users WHERE id = ?')
    .get(inc.user_id);
  const session = inc.session_id
    ? db.prepare('SELECT * FROM voice_sessions WHERE id = ?').get(inc.session_id)
    : null;
  const evidenceItems = db
    .prepare('SELECT * FROM evidence_items WHERE incident_id = ? ORDER BY sequence_no ASC')
    .all(inc.id);
  const linkedCount = db
    .prepare('SELECT COUNT(*) AS c FROM incident_links WHERE incident_a_id = ? OR incident_b_id = ?')
    .get(inc.id, inc.id).c;

  const { dossierJson, printableText } = build1930Dossier({
    incident: inc,
    reporter,
    session,
    evidenceItems,
    linkedCount,
  });

  if (req.query.format === 'text') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${inc.case_number}-1930-dossier.txt"`
    );
    return res.send(printableText);
  }

  res.json({
    success: true,
    data: {
      dossier: dossierJson,
      printableText,
    },
  });
});

/**
 * Mark incident as escalated to 1930 / NCRP and lock a dossier snapshot in the evidence chain
 */
router.post('/:id/escalate-1930', (req, res) => {
  const db = getDb();
  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!inc) throw new ApiError(404, 'Incident not found', 'INCIDENT_NOT_FOUND');

  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(req.user.role);
  if (!isOfficer && inc.user_id !== req.user.id) {
    throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
  }

  const ncrpRef = req.body?.ncrpReferenceNo || inc.ncrp_reference_no || generateNcrpReference();
  const now = nowIso();

  db.prepare(
    `UPDATE incidents
     SET status = 'ESCALATED_1930', ncrp_reference_no = ?, escalated_1930_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(ncrpRef, now, now, inc.id);

  const updated = db.prepare('SELECT * FROM incidents WHERE id = ?').get(inc.id);
  addEvidenceItem({
    incidentId: inc.id,
    uploadedBy: req.user.id,
    evidenceType: 'DOSSIER_1930',
    title: `1930 / NCRP Escalation Snapshot (${ncrpRef})`,
    payloadJson: {
      caseNumber: inc.case_number,
      ncrpReferenceNo: ncrpRef,
      escalatedAt: now,
      suspectPhone: inc.suspect_phone,
      suspectUpiId: inc.suspect_upi_id,
      amountLostInr: inc.amount_lost_inr,
    },
  });

  logAudit({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'INCIDENT_ESCALATED_1930',
    entityType: 'INCIDENT',
    entityId: inc.id,
    ipAddress: req.ip,
    metadata: { ncrpReferenceNo: ncrpRef },
  });

  broadcastToCyberCell('INCIDENT_ESCALATED_1930', serializeIncident(updated));

  res.json({
    success: true,
    data: {
      incident: serializeIncident(updated),
      helplineInstructions: {
        helpline: '1930',
        portal: 'https://cybercrime.gov.in',
        ncrpReferenceNo: ncrpRef,
        message: 'Escalation recorded and dossier snapshot sealed in tamper-evident evidence vault.',
      },
    },
  });
});

export default router;
