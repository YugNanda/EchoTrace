import { verifyAccessToken } from '../utils/jwt.js';
import { getDb } from '../config/db.js';
import { ApiError } from './errorHandler.js';

function loadSafeUser(userId) {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, full_name, email, phone, role, city, state, daily_safe_limit_inr,
              badge_number, unit_name, is_active, notification_prefs, created_at, updated_at
       FROM users WHERE id = ?`
    )
    .get(userId);
}

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return next(new ApiError(401, 'Missing or invalid Authorization Bearer token', 'UNAUTHORIZED'));
  }

  const token = header.slice(7).trim();
  try {
    const decoded = verifyAccessToken(token);
    const user = loadSafeUser(decoded.sub);
    if (!user || !user.is_active) {
      return next(new ApiError(401, 'Account not found or deactivated', 'UNAUTHORIZED'));
    }
    req.user = user;
    next();
  } catch (err) {
    return next(new ApiError(401, 'Access token expired or invalid', 'TOKEN_INVALID'));
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required', 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Forbidden: requires role ${allowedRoles.join(' or ')}`,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}
