import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import {
  generateOtp6,
  newId,
  normalizePhone,
  nowIso,
  safeEqual,
  sha256Text,
} from '../utils/crypto.js';
import { env } from '../config/env.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().max(160),
  phone: z.string().min(8).max(20).optional(),
  password: z.string().min(8).max(128),
  role: z.enum(['USER', 'FAMILY_CONTACT', 'CYBER_CELL_OFFICER']).optional().default('USER'),
  city: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  dailySafeLimitInr: z.number().positive().max(10000000).optional().default(10000),
  badgeNumber: z.string().max(60).optional(),
  unitName: z.string().max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

const forgotPasswordSchema = z.object({
  email: z.string().email().max(160),
});

const verifyResetOtpSchema = z.object({
  email: z.string().email().max(160),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a single 6-digit number'),
});

const resetPasswordSchema = z.object({
  email: z.string().email().max(160),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a single 6-digit number'),
  newPassword: z.string().min(8).max(128),
});

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;

function findActiveResetOtp(db, cleanEmail) {
  return db
    .prepare(
      `SELECT * FROM password_reset_otps
       WHERE email = ? AND used_at IS NULL AND invalidated_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(cleanEmail);
}

function validateAndConsumeOtpAttempt(db, record, otp) {
  const now = nowIso();
  if (!record) {
    throw new ApiError(400, 'No active reset OTP found. Please request a new 6-digit code.', 'OTP_NOT_FOUND');
  }
  if (Date.parse(record.expires_at) < Date.now()) {
    db.prepare('UPDATE password_reset_otps SET invalidated_at = ? WHERE id = ?').run(now, record.id);
    throw new ApiError(410, 'Your 6-digit OTP has expired. Please request a new one.', 'OTP_EXPIRED');
  }
  if (record.attempts >= record.max_attempts) {
    db.prepare('UPDATE password_reset_otps SET invalidated_at = ? WHERE id = ?').run(now, record.id);
    throw new ApiError(
      429,
      'Too many invalid OTP attempts. This code has been invalidated for security.',
      'OTP_ATTEMPTS_EXCEEDED'
    );
  }

  const matches = safeEqual(sha256Text(otp), record.otp_hash);
  if (!matches) {
    const nextAttempts = record.attempts + 1;
    const exhausted = nextAttempts >= record.max_attempts;
    db.prepare(
      'UPDATE password_reset_otps SET attempts = ?, invalidated_at = ? WHERE id = ?'
    ).run(nextAttempts, exhausted ? now : null, record.id);

    throw new ApiError(
      exhausted ? 429 : 400,
      exhausted
        ? 'Maximum OTP attempts reached. Code invalidated — please request a new OTP.'
        : `Incorrect 6-digit OTP. ${record.max_attempts - nextAttempts} attempt(s) remaining.`,
      exhausted ? 'OTP_ATTEMPTS_EXCEEDED' : 'OTP_INVALID',
      { attemptsRemaining: Math.max(0, record.max_attempts - nextAttempts) }
    );
  }
}

function serializeUser(u) {
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    city: u.city,
    state: u.state,
    dailySafeLimitInr: u.daily_safe_limit_inr,
    badgeNumber: u.badge_number,
    unitName: u.unit_name,
    notificationPrefs: parseJsonSafe(u.notification_prefs, {}),
    createdAt: u.created_at,
  };
}

function issueTokens(user) {
  const db = getDb();
  const tokenId = newId('rt');
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, tokenId);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(tokenId, user.id, sha256Text(refreshToken), expiresAt, nowIso());

  return { accessToken, refreshToken, tokenType: 'Bearer', expiresIn: '2h' };
}

router.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const {
      fullName,
      email,
      phone,
      password,
      role,
      city,
      state,
      dailySafeLimitInr,
      badgeNumber,
      unitName,
    } = req.body;

    const cleanEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      throw new ApiError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const id = newId('usr');
    const now = nowIso();

    db.prepare(
      `INSERT INTO users
        (id, full_name, email, phone, password_hash, role, city, state, daily_safe_limit_inr,
         badge_number, unit_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      fullName.trim(),
      cleanEmail,
      normalizePhone(phone),
      passwordHash,
      role,
      city || null,
      state || null,
      dailySafeLimitInr,
      badgeNumber || null,
      unitName || null,
      now,
      now
    );

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    const tokens = issueTokens(user);

    logAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_REGISTER',
      entityType: 'USER',
      entityId: user.id,
      ipAddress: req.ip,
      metadata: { email: cleanEmail, role },
    });

    res.status(201).json({
      success: true,
      data: {
        user: serializeUser(user),
        tokens,
      },
    });
  })
);

router.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const cleanEmail = req.body.email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
    if (!user || !user.is_active) {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const match = await bcrypt.compare(req.body.password, user.password_hash);
    if (!match) {
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const tokens = issueTokens(user);
    logAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entityType: 'USER',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        user: serializeUser(user),
        tokens,
      },
    });
  })
);

router.post(
  '/refresh',
  validate(refreshSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { refreshToken } = req.body;

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      throw new ApiError(401, 'Invalid or expired refresh token', 'REFRESH_INVALID');
    }

    const tokenHash = sha256Text(refreshToken);
    const stored = db
      .prepare('SELECT * FROM refresh_tokens WHERE id = ? AND token_hash = ?')
      .get(decoded.jti, tokenHash);

    if (!stored || stored.revoked_at || Date.parse(stored.expires_at) < Date.now()) {
      throw new ApiError(401, 'Refresh token has been revoked or expired', 'REFRESH_REVOKED');
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.sub);
    if (!user || !user.is_active) {
      throw new ApiError(401, 'User account unavailable', 'UNAUTHORIZED');
    }

    // Rotate refresh token
    db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE id = ?').run(nowIso(), stored.id);
    const tokens = issueTokens(user);

    res.json({
      success: true,
      data: { tokens },
    });
  })
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const refreshToken = req.body?.refreshToken;
    if (refreshToken) {
      db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ? AND user_id = ?').run(
        nowIso(),
        sha256Text(refreshToken),
        req.user.id
      );
    } else {
      db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
        nowIso(),
        req.user.id
      );
    }

    logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'AUTH_LOGOUT',
      entityType: 'USER',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Logged out successfully' });
  })
);

router.get('/me', authenticate, (req, res) => {
  res.json({
    success: true,
    data: serializeUser(req.user),
  });
});

router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const full = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    const match = await bcrypt.compare(req.body.currentPassword, full.password_hash);
    if (!match) {
      throw new ApiError(400, 'Current password is incorrect', 'WRONG_PASSWORD');
    }

    const newHash = await bcrypt.hash(req.body.newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash,
      nowIso(),
      req.user.id
    );
    db.prepare('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ?').run(nowIso(), req.user.id);

    logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'USER',
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Password updated successfully' });
  })
);

/**
 * Forgot Password - Step 1: Request a SINGLE 6-digit OTP (invalidates any prior OTP)
 * Uses generic anti-enumeration message for unknown emails.
 * In non-production dev/demo mode, returns `devOtp` so frontends display it in a
 * sleek non-popup toast/notification card (NEVER a raw browser alert() dialog).
 */
router.post(
  '/forgot-password',
  authLimiter,
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const cleanEmail = req.body.email.trim().toLowerCase();
    const user = db.prepare('SELECT id, email, role, is_active FROM users WHERE email = ?').get(cleanEmail);
    const now = nowIso();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

    if (!user || !user.is_active) {
      return res.json({
        success: true,
        data: {
          message: 'If an account exists for this email, a single 6-digit verification OTP has been dispatched.',
          expiresInSeconds: OTP_TTL_MS / 1000,
          otpLength: 6,
          sent: false,
        },
      });
    }

    // Invalidate ALL previous active reset OTPs so only ONE single 6-digit OTP is valid at a time
    db.prepare(
      `UPDATE password_reset_otps
       SET invalidated_at = ?
       WHERE user_id = ? AND used_at IS NULL AND invalidated_at IS NULL`
    ).run(now, user.id);

    const otp = generateOtp6();
    const id = newId('otp');

    db.prepare(
      `INSERT INTO password_reset_otps
        (id, user_id, email, otp_hash, attempts, max_attempts, expires_at, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?)`
    ).run(id, user.id, cleanEmail, sha256Text(otp), OTP_MAX_ATTEMPTS, expiresAt, now);

    logAudit({
      actorId: user.id,
      actorRole: user.role,
      action: 'AUTH_FORGOT_PASSWORD_OTP_ISSUED',
      entityType: 'PASSWORD_RESET_OTP',
      entityId: id,
      ipAddress: req.ip,
      metadata: { email: cleanEmail, expiresAt },
    });

    res.json({
      success: true,
      data: {
        message: 'A single 6-digit verification OTP has been sent. Please enter it within 10 minutes.',
        requestId: id,
        maskedEmail: cleanEmail.replace(/^(..)(.*)(@.*)$/, '$1***$3'),
        expiresAt,
        expiresInSeconds: OTP_TTL_MS / 1000,
        otpLength: 6,
        maxAttempts: OTP_MAX_ATTEMPTS,
        notificationStyle: 'IN_APP_TOAST',
        sent: true,
        // Exposed ONLY outside production for live demo / testing without paid email/SMS gateway
        ...(env.IS_PROD ? {} : { devOtp: otp }),
      },
    });
  })
);

/**
 * Forgot Password - Step 2 (optional pre-check): Verify the single 6-digit OTP before showing New Password form
 */
router.post(
  '/verify-reset-otp',
  authLimiter,
  validate(verifyResetOtpSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const cleanEmail = req.body.email.trim().toLowerCase();
    const record = findActiveResetOtp(db, cleanEmail);

    validateAndConsumeOtpAttempt(db, record, req.body.otp);

    const now = nowIso();
    db.prepare('UPDATE password_reset_otps SET verified_at = ? WHERE id = ?').run(now, record.id);

    logAudit({
      actorId: record.user_id,
      actorRole: null,
      action: 'AUTH_FORGOT_PASSWORD_OTP_VERIFIED',
      entityType: 'PASSWORD_RESET_OTP',
      entityId: record.id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      data: {
        verified: true,
        email: cleanEmail,
        expiresAt: record.expires_at,
        message: 'OTP verified successfully. You may now set your new password.',
      },
    });
  })
);

/**
 * Forgot Password - Step 3: Reset password using the single-use 6-digit OTP & revoke old JWT refresh sessions
 */
router.post(
  '/reset-password',
  authLimiter,
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const cleanEmail = req.body.email.trim().toLowerCase();
    const record = findActiveResetOtp(db, cleanEmail);

    validateAndConsumeOtpAttempt(db, record, req.body.otp);

    const now = nowIso();
    const newHash = await bcrypt.hash(req.body.newPassword, 10);

    // Update password, consume OTP (single-use), and revoke ALL active refresh tokens across devices
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash,
      now,
      record.user_id
    );
    db.prepare(
      'UPDATE password_reset_otps SET verified_at = COALESCE(verified_at, ?), used_at = ? WHERE id = ?'
    ).run(now, now, record.id);
    db.prepare(
      'UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL'
    ).run(now, record.user_id);

    logAudit({
      actorId: record.user_id,
      actorRole: null,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entityType: 'USER',
      entityId: record.user_id,
      ipAddress: req.ip,
      metadata: { otpId: record.id, sessionsRevoked: true },
    });

    res.json({
      success: true,
      data: {
        reset: true,
        message: 'Password has been reset successfully and all previous sessions were signed out. Please log in with your new password.',
      },
    });
  })
);

export default router;
