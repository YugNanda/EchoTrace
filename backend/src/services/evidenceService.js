import fs from 'node:fs';
import { getDb } from '../config/db.js';
import { newId, nowIso, sha256File, sha256Text } from '../utils/crypto.js';

const GENESIS_HASH = '0'.repeat(64);

/**
 * Adds a tamper-evident evidence item linked via SHA-256 hash chain per incident.
 * chain_hash = SHA256(prev_chain_hash + "|" + sequence_no + "|" + sha256_hash + "|" + captured_at)
 */
export function addEvidenceItem({
  incidentId,
  uploadedBy,
  evidenceType,
  title,
  originalFilename = null,
  storagePath = null,
  mimeType = null,
  sizeBytes = null,
  payloadJson = null,
  overrideSha256 = null,
}) {
  const db = getDb();

  const last = db
    .prepare(
      `SELECT sequence_no, chain_hash FROM evidence_items
       WHERE incident_id = ? ORDER BY sequence_no DESC LIMIT 1`
    )
    .get(incidentId);

  const sequenceNo = last ? last.sequence_no + 1 : 1;
  const prevChainHash = last ? last.chain_hash : GENESIS_HASH;
  const capturedAt = nowIso();

  let sha256Hash = overrideSha256;
  if (!sha256Hash) {
    if (storagePath && fs.existsSync(storagePath)) {
      sha256Hash = sha256File(storagePath);
    } else {
      sha256Hash = sha256Text(JSON.stringify(payloadJson ?? { title, evidenceType, capturedAt }));
    }
  }

  const chainInput = `${prevChainHash}|${sequenceNo}|${sha256Hash}|${capturedAt}`;
  const chainHash = sha256Text(chainInput);
  const id = newId('evd');

  db.prepare(
    `INSERT INTO evidence_items
      (id, incident_id, uploaded_by, evidence_type, title, original_filename, storage_path,
       mime_type, size_bytes, payload_json, sha256_hash, prev_chain_hash, chain_hash, sequence_no, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    incidentId,
    uploadedBy,
    evidenceType,
    title,
    originalFilename,
    storagePath,
    mimeType,
    sizeBytes,
    payloadJson ? JSON.stringify(payloadJson) : null,
    sha256Hash,
    prevChainHash,
    chainHash,
    sequenceNo,
    capturedAt
  );

  return db.prepare(`SELECT * FROM evidence_items WHERE id = ?`).get(id);
}

/**
 * Verifies the entire SHA-256 hash chain AND underlying audio file integrity for an incident.
 */
export function verifyIncidentEvidenceChain(incidentId) {
  const db = getDb();
  const items = db
    .prepare(`SELECT * FROM evidence_items WHERE incident_id = ? ORDER BY sequence_no ASC`)
    .all(incidentId);

  let expectedPrev = GENESIS_HASH;
  const results = [];
  let allValid = true;

  for (const item of items) {
    const prevLinkOk = item.prev_chain_hash === expectedPrev;
    const expectedChainHash = sha256Text(
      `${item.prev_chain_hash}|${item.sequence_no}|${item.sha256_hash}|${item.captured_at}`
    );
    const chainHashOk = item.chain_hash === expectedChainHash;

    let fileIntegrityOk = true;
    let fileStatus = 'NOT_FILE_BASED';
    if (item.storage_path) {
      if (fs.existsSync(item.storage_path)) {
        const diskHash = sha256File(item.storage_path);
        fileIntegrityOk = diskHash === item.sha256_hash;
        fileStatus = fileIntegrityOk ? 'MATCH' : 'MODIFIED_ON_DISK';
      } else {
        fileIntegrityOk = false;
        fileStatus = 'FILE_MISSING';
      }
    }

    const itemValid = prevLinkOk && chainHashOk && fileIntegrityOk;
    if (!itemValid) allValid = false;

    results.push({
      evidenceId: item.id,
      sequenceNo: item.sequence_no,
      title: item.title,
      evidenceType: item.evidence_type,
      prevLinkOk,
      chainHashOk,
      fileIntegrityOk,
      fileStatus,
      sha256Hash: item.sha256_hash,
      chainHash: item.chain_hash,
      valid: itemValid,
    });

    expectedPrev = item.chain_hash;
  }

  return {
    incidentId,
    totalItems: items.length,
    chainIntact: allValid,
    verifiedAt: nowIso(),
    items: results,
  };
}
