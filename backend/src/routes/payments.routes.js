import { Router } from 'express';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../middleware/errorHandler.js';
import { newId, normalizePhone, normalizeUpi, nowIso } from '../utils/crypto.js';
import { assessPrePaymentRisk, lookupWatchlist } from '../services/riskEngine.js';
import { broadcastToCyberCell } from '../services/wsHub.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(authenticate);

const assessSchema = z.object({
  sessionId: z.string().optional(),
  payeeName: z.string().max(120).optional(),
  payeePhone: z.string().max(25).optional(),
  payeeUpiId: z.string().max(120).optional(),
  payeeBankAccount: z.string().max(40).optional(),
  payeeIfsc: z.string().max(20).optional(),
  amountInr: z.number().positive().max(100000000),
  purpose: z.string().max(200).optional(),
  isNewPayee: z.boolean().optional().default(true),
  callerClaimedUrgency: z.boolean().optional().default(false),
});

const actionSchema = z.object({
  userAction: z.enum([
    'CANCELLED',
    'VERIFIED_AND_PROCEEDED',
    'PROCEEDED_WITH_WARNING',
    'REPORTED_FRAUD',
  ]),
});

function serializeAssessment(row) {
  return {
    id: row.id,
    userId: row.user_id,
    sessionId: row.session_id,
    payeeName: row.payee_name,
    payeePhone: row.payee_phone,
    payeeUpiId: row.payee_upi_id,
    payeeBankAccount: row.payee_bank_account,
    payeeIfsc: row.payee_ifsc,
    amountInr: row.amount_inr,
    purpose: row.purpose,
    isNewPayee: Boolean(row.is_new_payee),
    callerClaimedUrgency: Boolean(row.caller_claimed_urgency),
    riskScore: row.risk_score,
    riskLevel: row.risk_level,
    decision: row.decision,
    scoreBreakdown: parseJsonSafe(row.score_breakdown, {}),
    reasons: parseJsonSafe(row.reasons, []),
    recommendedSteps: parseJsonSafe(row.recommended_steps, []),
    watchlistHits: parseJsonSafe(row.watchlist_hits, []),
    userAction: row.user_action,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Pre-Payment Risk Check — called BEFORE user approves UPI/bank payment!
 */
router.post('/assess', validate(assessSchema), (req, res) => {
  const db = getDb();
  const {
    sessionId,
    payeeName,
    payeePhone,
    payeeUpiId,
    payeeBankAccount,
    payeeIfsc,
    amountInr,
    purpose,
    isNewPayee,
    callerClaimedUrgency,
  } = req.body;

  let session = null;
  if (sessionId) {
    session = db
      .prepare('SELECT * FROM voice_sessions WHERE id = ? AND user_id = ?')
      .get(sessionId, req.user.id);
    if (!session) {
      throw new ApiError(404, 'Referenced voice session not found', 'SESSION_NOT_FOUND');
    }
  }

  const result = assessPrePaymentRisk({
    user: req.user,
    session,
    payeePhone,
    payeeUpiId,
    payeeBankAccount,
    amountInr,
    isNewPayee,
    callerClaimedUrgency,
  });

  const id = newId('pay');
  const now = nowIso();

  db.prepare(
    `INSERT INTO payment_assessments
      (id, user_id, session_id, payee_name, payee_phone, payee_upi_id, payee_bank_account, payee_ifsc,
       amount_inr, purpose, is_new_payee, caller_claimed_urgency, risk_score, risk_level, decision,
       score_breakdown, reasons, recommended_steps, watchlist_hits, user_action, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`
  ).run(
    id,
    req.user.id,
    session?.id || null,
    payeeName || null,
    normalizePhone(payeePhone),
    normalizeUpi(payeeUpiId),
    payeeBankAccount || null,
    payeeIfsc ? payeeIfsc.toUpperCase() : null,
    amountInr,
    purpose || null,
    isNewPayee ? 1 : 0,
    callerClaimedUrgency ? 1 : 0,
    result.riskScore,
    result.riskLevel,
    result.decision,
    JSON.stringify(result.scoreBreakdown),
    JSON.stringify(result.reasons),
    JSON.stringify(result.recommendedSteps),
    JSON.stringify(result.watchlistHits),
    now,
    now
  );

  const row = db.prepare('SELECT * FROM payment_assessments WHERE id = ?').get(id);
  const data = serializeAssessment(row);

  logAudit({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: `PAYMENT_ASSESSED_${result.decision}`,
    entityType: 'PAYMENT_ASSESSMENT',
    entityId: id,
    ipAddress: req.ip,
    metadata: { amountInr, riskScore: result.riskScore, decision: result.decision },
  });

  if (result.decision === 'BLOCK') {
    broadcastToCyberCell('PAYMENT_BLOCKED_ALERT', data);
  }

  res.status(201).json({ success: true, data });
});

/**
 * Quick Watchlist Lookup (check phone/UPI/bank account before paying)
 */
router.get('/watchlist-check', (req, res) => {
  const { phone, upiId, bankAccount } = req.query;
  if (!phone && !upiId && !bankAccount) {
    throw new ApiError(400, 'Provide at least one query param: phone, upiId, or bankAccount', 'MISSING_QUERY');
  }
  const hits = lookupWatchlist({ phone, upiId, bankAccount });
  res.json({
    success: true,
    data: {
      flagged: hits.length > 0,
      hits,
    },
  });
});

router.get('/assessments', (req, res) => {
  const db = getDb();
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const rows = db
    .prepare('SELECT * FROM payment_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(req.user.id, limit);
  res.json({ success: true, data: rows.map(serializeAssessment) });
});

router.get('/assessments/:id', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM payment_assessments WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) throw new ApiError(404, 'Payment assessment not found', 'NOT_FOUND');
  res.json({ success: true, data: serializeAssessment(row) });
});

router.patch('/assessments/:id/action', validate(actionSchema), (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM payment_assessments WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id);
  if (!row) throw new ApiError(404, 'Payment assessment not found', 'NOT_FOUND');

  db.prepare('UPDATE payment_assessments SET user_action = ?, updated_at = ? WHERE id = ?').run(
    req.body.userAction,
    nowIso(),
    row.id
  );
  const updated = db.prepare('SELECT * FROM payment_assessments WHERE id = ?').get(row.id);
  res.json({ success: true, data: serializeAssessment(updated) });
});

export default router;
