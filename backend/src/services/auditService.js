import { getDb } from '../config/db.js';
import { newId, nowIso } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

export function logAudit({
  actorId = null,
  actorRole = null,
  action,
  entityType = null,
  entityId = null,
  ipAddress = null,
  metadata = {},
}) {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, ip_address, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId('aud'),
      actorId,
      actorRole,
      action,
      entityType,
      entityId,
      ipAddress,
      JSON.stringify(metadata || {}),
      nowIso()
    );
  } catch (err) {
    logger.warn('Failed to write audit log', { action, error: err.message });
  }
}
