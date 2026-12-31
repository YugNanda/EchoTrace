import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import {
  generateOtp6,
  newId,
  normalizePhone,
  nowIso,
  safeEqual,
  sha256Text,
} from '../utils/crypto.js';
import { combineVoiceAndTextRisk } from '../services/riskEngine.js';
import { logAudit } from '../services/auditService.js';
import { env } from '../config/env.js';

const router = Router();
router.use(authenticate);

const createContactSchema = z.object({
  name: z.string().min(2).max(100),
  relationship: z.string().min(2).max(50),
  phone: z.string().min(8).max(20),
  email: z.string().email().optional(),
  safeWord: z.string().min(3).max(60),
  challengeQuestion: z.string().min(5).max(200),
  challengeAnswer: z.string().min(2).max(100),
});

const updateContactSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  relationship: z.string().min(2).max(50).optional(),
  phone: z.string().min(8).max(20).optional(),
  email: z.string().email().optional(),
  safeWord: z.string().min(3).max(60).optional(),
  challengeQuestion: z.string().min(5).max(200).optional(),
  challengeAnswer: z.string().min(2).max(100).optional(),
});

const verifySecretSchema = z.object({
  safeWord: z.string().optional(),
  challengeAnswer: z.string().optional(),
  sessionId: z.string().optional(),
});

const createChallengeSchema = z.object({
  sessionId: z.string().optional(),
});

const confirmOtpSchema = z.object({
  challengeId: z.string().min(4),
  otp: z.string().length(6),
});

function serializeContact(row) {
  return {
    id: row.id,
    name: row.name,
    relationship: row.relationship,
    phone: row.phone,
    email: row.email,
    challengeQuestion: row.challenge_question,
    voiceprintStatus: row.voiceprint_status,
    isVerified: Boolean(row.is_verified),
    failedAttempts: row.failed_attempts,
    isLocked: Boolean(row.locked_until && Date.parse(row.locked_until) > Date.now()),
    lastVerifiedAt: row.last_verified_at,
    createdAt: row.created_at,
  };
}

function hashSecret(value) {
  return sha256Text(String(value || '').trim().toLowerCase());
}

function markSessionVerified(userId, sessionId, contactId) {
  if (!sessionId) return;
  const db = getDb();
  const session = db
    .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
    .get(sessionId, userId);
  if (!session) return;

  const updatedRisk = combineVoiceAndTextRisk({
    cloneProbability: session.clone_probability,
    manipulationScore: session.manipulation_score,
    familyVerified: true,
    mode: session.mode,
  });

  db.prepare(
    `UPDATE voice_sessions
     SET matched_family_contact_id = ?, family_verified = 1,
         combined_risk_score = ?, risk_level = ?, recommended_action = ?, updated_at = ?
     WHERE id = ?`
  ).run(contactId, updatedRisk.score, updatedRisk.riskLevel, updatedRisk.decision, nowIso(), sessionId);
}

router.get('/', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM family_contacts WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user.id);
  res.json({ success: true, data: rows.map(serializeContact) });
});

router.post(
  '/',
  validate(createContactSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = newId('fam');
    const now = nowIso();
    const { name, relationship, phone, email, safeWord, challengeQuestion, challengeAnswer } = req.body;

    db.prepare(
      `INSERT INTO family_contacts
        (id, user_id, name, relationship, phone, email, safe_word_hash, challenge_question,
         challenge_answer_hash, voiceprint_status, is_verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'NOT_ENROLLED', 0, ?, ?)`
    ).run(
      id,
      req.user.id,
      name.trim(),
      relationship.trim(),
      normalizePhone(phone),
      email || null,
      hashSecret(safeWord),
      challengeQuestion.trim(),
      hashSecret(challengeAnswer),
      now,
      now
    );

    const row = db.prepare('SELECT * FROM family_contacts WHERE id = ?').get(id);
    logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'FAMILY_CONTACT_ADDED',
      entityType: 'FAMILY_CONTACT',
      entityId: id,
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, data: serializeContact(row) });
  })
);

router.patch('/:id', validate(updateContactSchema), (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM family_contacts WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) throw new ApiError(404, 'Family contact not found', 'NOT_FOUND');

  db.prepare(
    `UPDATE family_contacts
     SET name = ?, relationship = ?, phone = ?, email = ?, safe_word_hash = ?,
         challenge_question = ?, challenge_answer_hash = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    req.body.name?.trim() || row.name,
    req.body.relationship?.trim() || row.relationship,
    req.body.phone ? normalizePhone(req.body.phone) : row.phone,
    req.body.email ?? row.email,
    req.body.safeWord ? hashSecret(req.body.safeWord) : row.safe_word_hash,
    req.body.challengeQuestion?.trim() || row.challenge_question,
    req.body.challengeAnswer ? hashSecret(req.body.challengeAnswer) : row.challenge_answer_hash,
    nowIso(),
    row.id
  );

  const updated = db.prepare('SELECT * FROM family_contacts WHERE id = ?').get(row.id);
  res.json({ success: true, data: serializeContact(updated) });
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM family_contacts WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user.id);
  if (result.changes === 0) throw new ApiError(404, 'Family contact not found', 'NOT_FOUND');
  res.json({ success: true, message: 'Family contact removed' });
});

/**
 * Verify caller identity using Family Safe Word or Personal Challenge Question Answer.
 * Includes brute-force lockout after 5 failed attempts (15 minutes).
 */
router.post('/:id/verify', validate(verifySecretSchema), (req, res) => {
  const db = getDb();
  const contact = db
    .prepare('SELECT * FROM family_contacts WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);

  if (!contact) throw new ApiError(404, 'Family contact not found', 'NOT_FOUND');

  if (contact.locked_until && Date.parse(contact.locked_until) > Date.now()) {
    throw new ApiError(
      423,
      'Verification temporarily locked due to repeated failed attempts. Call the real family member directly.',
      'VERIFICATION_LOCKED'
    );
  }

  const { safeWord, challengeAnswer, sessionId } = req.body;
  if (!safeWord && !challengeAnswer) {
    throw new ApiError(400, 'Provide safeWord or challengeAnswer to verify identity', 'MISSING_ANSWER');
  }

  const safeWordOk = safeWord
    ? safeEqual(hashSecret(safeWord), contact.safe_word_hash)
    : false;
  const answerOk = challengeAnswer
    ? safeEqual(hashSecret(challengeAnswer), contact.challenge_answer_hash)
    : false;

  const verified = safeWordOk || answerOk;
  const now = nowIso();
  const challengeId = newId('vch');

  if (verified) {
    db.prepare(
      `UPDATE family_contacts
       SET is_verified = 1, failed_attempts = 0, locked_until = NULL, last_verified_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(now, now, contact.id);

    markSessionVerified(req.user.id, sessionId, contact.id);

    db.prepare(
      `INSERT INTO verification_challenges
        (id, user_id, family_contact_id, session_id, method, status, attempts, expires_at, verified_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'VERIFIED', 1, ?, ?, ?)`
    ).run(
      challengeId,
      req.user.id,
      contact.id,
      sessionId || null,
      safeWordOk ? 'SAFE_WORD' : 'CHALLENGE_QUESTION',
      now,
      now,
      now
    );

    logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'FAMILY_IDENTITY_VERIFIED',
      entityType: 'FAMILY_CONTACT',
      entityId: contact.id,
      ipAddress: req.ip,
      metadata: { sessionId: sessionId || null, method: safeWordOk ? 'SAFE_WORD' : 'CHALLENGE_QUESTION' },
    });

    return res.json({
      success: true,
      data: {
        verified: true,
        method: safeWordOk ? 'SAFE_WORD' : 'CHALLENGE_QUESTION',
        contactName: contact.name,
        message: 'Identity verified. Trust updated for active session.',
      },
    });
  }

  // Failed verification attempt
  const nextFailures = contact.failed_attempts + 1;
  const lockUntil =
    nextFailures >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;

  db.prepare(
    `UPDATE family_contacts SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?`
  ).run(nextFailures, lockUntil, now, contact.id);

  db.prepare(
    `INSERT INTO verification_challenges
      (id, user_id, family_contact_id, session_id, method, status, attempts, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, 'FAILED', ?, ?, ?)`
  ).run(
    challengeId,
    req.user.id,
    contact.id,
    sessionId || null,
    safeWord ? 'SAFE_WORD' : 'CHALLENGE_QUESTION',
    nextFailures,
    now,
    now
  );

  logAudit({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'FAMILY_IDENTITY_FAILED',
    entityType: 'FAMILY_CONTACT',
    entityId: contact.id,
    ipAddress: req.ip,
    metadata: { sessionId: sessionId || null, attempts: nextFailures, locked: Boolean(lockUntil) },
  });

  res.status(403).json({
    success: false,
    error: {
      code: 'IDENTITY_MISMATCH',
      message: lockUntil
        ? 'Verification FAILED and locked for 15 min! HIGH RISK OF IMPERSONATION — disconnect and dial saved number.'
        : 'Safe word / answer did NOT match! Caller may be an impersonator. Do NOT send money.',
      attemptsRemaining: Math.max(0, 5 - nextFailures),
    },
  });
});

/**
 * Out-of-Band Callback OTP Challenge (sent to real family member's registered number)
 */
router.post('/:id/challenge/otp', validate(createChallengeSchema), (req, res) => {
  const db = getDb();
  const contact = db
    .prepare('SELECT * FROM family_contacts WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!contact) throw new ApiError(404, 'Family contact not found', 'NOT_FOUND');

  const otp = generateOtp6();
  const id = newId('vch');
  const now = nowIso();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO verification_challenges
      (id, user_id, family_contact_id, session_id, method, otp_hash, status, attempts, expires_at, created_at)
     VALUES (?, ?, ?, ?, 'CALLBACK_OTP', ?, 'PENDING', 0, ?, ?)`
  ).run(id, req.user.id, contact.id, req.body.sessionId || null, sha256Text(otp), expiresAt, now);

  res.status(201).json({
    success: true,
    data: {
      challengeId: id,
      sentToPhone: contact.phone,
      expiresAt,
      message: 'Out-of-band verification code generated. Ask the real family member to read it from their registered phone.',
      // Exposed ONLY in non-production dev/demo mode so Frontend & judges can test without paid SMS gateway
      ...(env.IS_PROD ? {} : { demoOtp: otp }),
    },
  });
});

router.post('/:id/challenge/confirm', validate(confirmOtpSchema), (req, res) => {
  const db = getDb();
  const challenge = db
    .prepare(
      `SELECT * FROM verification_challenges
       WHERE id = ? AND family_contact_id = ? AND user_id = ? AND method = 'CALLBACK_OTP'`
    )
    .get(req.body.challengeId, req.params.id, req.user.id);

  if (!challenge) throw new ApiError(404, 'Verification challenge not found', 'NOT_FOUND');
  if (challenge.status !== 'PENDING') {
    throw new ApiError(409, `Challenge is already ${challenge.status}`, 'CHALLENGE_CLOSED');
  }
  if (Date.parse(challenge.expires_at) < Date.now()) {
    db.prepare("UPDATE verification_challenges SET status = 'EXPIRED' WHERE id = ?").run(challenge.id);
    throw new ApiError(410, 'Verification code expired', 'CHALLENGE_EXPIRED');
  }

  const ok = safeEqual(sha256Text(req.body.otp), challenge.otp_hash);
  const now = nowIso();
  if (!ok) {
    const attempts = challenge.attempts + 1;
    const status = attempts >= 3 ? 'FAILED' : 'PENDING';
    db.prepare('UPDATE verification_challenges SET attempts = ?, status = ? WHERE id = ?').run(
      attempts,
      status,
      challenge.id
    );
    throw new ApiError(403, 'Invalid OTP code — caller identity NOT verified', 'INVALID_OTP');
  }

  db.prepare(
    "UPDATE verification_challenges SET status = 'VERIFIED', verified_at = ? WHERE id = ?"
  ).run(now, challenge.id);
  db.prepare(
    'UPDATE family_contacts SET is_verified = 1, last_verified_at = ?, updated_at = ? WHERE id = ?'
  ).run(now, now, req.params.id);
  markSessionVerified(req.user.id, challenge.session_id, req.params.id);

  res.json({
    success: true,
    data: {
      verified: true,
      method: 'CALLBACK_OTP',
      sessionId: challenge.session_id,
      message: 'Out-of-band family verification succeeded.',
    },
  });
});

export default router;
