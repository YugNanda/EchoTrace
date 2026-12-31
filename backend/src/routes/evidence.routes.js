import { Router } from 'express';
import fs from 'node:fs';
import { getDb, parseJsonSafe } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { uploadEvidenceFile } from '../middleware/upload.js';
import { ApiError } from '../middleware/errorHandler.js';
import { addEvidenceItem, verifyIncidentEvidenceChain } from '../services/evidenceService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();
router.use(authenticate);

function serializeEvidence(row) {
  return {
    id: row.id,
    incidentId: row.incident_id,
    uploadedBy: row.uploaded_by,
    evidenceType: row.evidence_type,
    title: row.title,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    payload: parseJsonSafe(row.payload_json, null),
    sha256Hash: row.sha256_hash,
    prevChainHash: row.prev_chain_hash,
    chainHash: row.chain_hash,
    sequenceNo: row.sequence_no,
    capturedAt: row.captured_at,
  };
}

function assertIncidentAccess(incidentId, user) {
  const db = getDb();
  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId);
  if (!inc) throw new ApiError(404, 'Incident not found', 'INCIDENT_NOT_FOUND');
  const isOfficer = ['CYBER_CELL_OFFICER', 'ADMIN'].includes(user.role);
  if (!isOfficer && inc.user_id !== user.id) {
    throw new ApiError(403, 'Not authorized to access this incident evidence', 'FORBIDDEN');
  }
  return inc;
}

/**
 * List evidence items for an incident
 */
router.get('/incident/:incidentId', (req, res) => {
  assertIncidentAccess(req.params.incidentId, req.user);
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM evidence_items WHERE incident_id = ? ORDER BY sequence_no ASC')
    .all(req.params.incidentId);
  res.json({ success: true, data: rows.map(serializeEvidence) });
});

/**
 * Verify cryptographic integrity of an incident's entire SHA-256 evidence chain
 */
router.get('/incident/:incidentId/verify', (req, res) => {
  assertIncidentAccess(req.params.incidentId, req.user);
  const result = verifyIncidentEvidenceChain(req.params.incidentId);
  res.json({ success: true, data: result });
});

/**
 * Upload new evidence file or metadata record to an incident's tamper-evident vault
 */
router.post('/incident/:incidentId', uploadEvidenceFile.single('file'), (req, res) => {
  assertIncidentAccess(req.params.incidentId, req.user);

  const validTypes = new Set([
    'AUDIO', 'TRANSCRIPT', 'SCREENSHOT_META', 'PAYMENT_RECEIPT_META',
    'CALL_LOG_META', 'ML_REPORT', 'DOSSIER_1930',
  ]);
  const evidenceType = String(req.body.evidenceType || (req.file ? 'AUDIO' : 'CALL_LOG_META')).toUpperCase();
  if (!validTypes.has(evidenceType)) {
    throw new ApiError(400, `Invalid evidenceType: ${evidenceType}`, 'INVALID_EVIDENCE_TYPE');
  }

  const title = req.body.title || req.file?.originalname || `Evidence ${evidenceType}`;
  let payloadJson = null;
  if (req.body.metadata) {
    try {
      payloadJson = typeof req.body.metadata === 'string' ? JSON.parse(req.body.metadata) : req.body.metadata;
    } catch {
      payloadJson = { notes: req.body.metadata };
    }
  }

  const item = addEvidenceItem({
    incidentId: req.params.incidentId,
    uploadedBy: req.user.id,
    evidenceType,
    title,
    originalFilename: req.file?.originalname || null,
    storagePath: req.file?.path || null,
    mimeType: req.file?.mimetype || null,
    sizeBytes: req.file?.size || null,
    payloadJson,
  });

  logAudit({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'EVIDENCE_ADDED',
    entityType: 'EVIDENCE',
    entityId: item.id,
    ipAddress: req.ip,
    metadata: { incidentId: req.params.incidentId, evidenceType, sha256: item.sha256_hash },
  });

  res.status(201).json({ success: true, data: serializeEvidence(item) });
});

/**
 * Download an evidence file with SHA-256 verification header
 */
router.get('/:evidenceId/download', (req, res) => {
  const db = getDb();
  const item = db.prepare('SELECT * FROM evidence_items WHERE id = ?').get(req.params.evidenceId);
  if (!item) throw new ApiError(404, 'Evidence item not found', 'NOT_FOUND');

  assertIncidentAccess(item.incident_id, req.user);

  if (!item.storage_path || !fs.existsSync(item.storage_path)) {
    throw new ApiError(404, 'No downloadable binary file attached to this evidence record', 'FILE_NOT_FOUND');
  }

  res.setHeader('X-Evidence-SHA256', item.sha256_hash);
  res.setHeader('X-Evidence-Chain-Hash', item.chain_hash);
  res.download(item.storage_path, item.original_filename || `${item.id}.bin`);
});

export default router;
