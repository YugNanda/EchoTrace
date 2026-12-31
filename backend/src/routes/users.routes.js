import { Router } from 'express';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { normalizePhone, nowIso } from '../utils/crypto.js';

const router = Router();
router.use(authenticate);

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(8).max(20).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  dailySafeLimitInr: z.number().positive().max(10000000).optional(),
  notificationPrefs: z
    .object({
      sms: z.boolean().optional(),
      email: z.boolean().optional(),
      realtime: z.boolean().optional(),
    })
    .optional(),
});

router.get('/profile', (req, res) => {
  const db = getDb();
  const u = req.user;
  const familyCount = db.prepare('SELECT COUNT(*) AS c FROM family_contacts WHERE user_id = ?').get(u.id).c;
  const sessionsCount = db.prepare('SELECT COUNT(*) AS c FROM voice_sessions WHERE user_id = ?').get(u.id).c;
  const flaggedCount = db
    .prepare("SELECT COUNT(*) AS c FROM voice_sessions WHERE user_id = ? AND risk_level IN ('HIGH', 'CRITICAL')")
    .get(u.id).c;
  const incidentsCount = db.prepare('SELECT COUNT(*) AS c FROM incidents WHERE user_id = ?').get(u.id).c;
  const savedRow = db
    .prepare('SELECT COALESCE(SUM(money_saved_inr), 0) AS total FROM incidents WHERE user_id = ?')
    .get(u.id);

  res.json({
    success: true,
    data: {
      id: u.id,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      city: u.city,
      state: u.state,
      dailySafeLimitInr: u.daily_safe_limit_inr,
      notificationPrefs: parseJsonSafe(u.notification_prefs, {}),
      stats: {
        familyContactsCount: familyCount,
        voiceScansCount: sessionsCount,
        highRiskAlertsCount: flaggedCount,
        incidentsReportedCount: incidentsCount,
        estimatedMoneySavedInr: savedRow.total,
      },
    },
  });
});

router.patch('/profile', validate(updateProfileSchema), (req, res) => {
  const db = getDb();
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const currentPrefs = parseJsonSafe(current.notification_prefs, { sms: true, email: true, realtime: true });
  const nextPrefs = req.body.notificationPrefs
    ? { ...currentPrefs, ...req.body.notificationPrefs }
    : currentPrefs;

  db.prepare(
    `UPDATE users
     SET full_name = ?, phone = ?, city = ?, state = ?, daily_safe_limit_inr = ?,
         notification_prefs = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    req.body.fullName?.trim() || current.full_name,
    req.body.phone ? normalizePhone(req.body.phone) : current.phone,
    req.body.city ?? current.city,
    req.body.state ?? current.state,
    req.body.dailySafeLimitInr ?? current.daily_safe_limit_inr,
    JSON.stringify(nextPrefs),
    nowIso(),
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({
    success: true,
    data: {
      id: updated.id,
      fullName: updated.full_name,
      email: updated.email,
      phone: updated.phone,
      role: updated.role,
      city: updated.city,
      state: updated.state,
      dailySafeLimitInr: updated.daily_safe_limit_inr,
      notificationPrefs: parseJsonSafe(updated.notification_prefs, {}),
    },
  });
});

export default router;
