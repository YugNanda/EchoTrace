import { Router } from 'express';
import { z } from 'zod';
import { getDb, parseJsonSafe } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../middleware/errorHandler.js';
import { newId, normalizePhone, normalizeUpi, nowIso } from '../utils/crypto.js';
import { rebuildAllCaseLinks } from '../services/caseLinker.js';
import { broadcastToCyberCell } from '../services/wsHub.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

// Protected: Cyber Cell Officers & Admins ONLY
router.use(authenticate, requireRole('CYBER_CELL_OFFICER', 'ADMIN'));

const updateStatusSchema = z.object({
  status: z.enum([
    'OPEN',
    'UNDER_REVIEW',
    'ESCALATED_1930',
    'BANK_FREEZE_REQUESTED',
    'RESOLVED',
    'FALSE_POSITIVE',
  ]),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assignToMe: z.boolean().optional(),
  assignedOfficerId: z.string().optional(),
});

const noteSchema = z.object({
  note: z.string().min(3).max(2000),
  isInternal: z.boolean().optional().default(true),
});

const watchlistAddSchema = z.object({
  indicatorType: z.enum(['PHONE', 'UPI_ID', 'BANK_ACCOUNT', 'AUDIO_SHA256', 'SPEAKER_CLUSTER']),
  indicatorValue: z.string().min(3).max(200),
  riskWeight: z.number().int().min(10).max(100).optional().default(85),
  notes: z.string().max(400).optional(),
});

/**
 * 1) Dashboard Overview KPIs (Phase 4: Risk Intelligence & Cyber Cell Dashboard)
 */
router.get('/dashboard/overview', (_req, res) => {
  const db = getDb();

  const totals = db
    .prepare(
      `SELECT
         COUNT(*) AS totalIncidents,
         SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS openCount,
         SUM(CASE WHEN status = 'UNDER_REVIEW' THEN 1 ELSE 0 END) AS underReviewCount,
         SUM(CASE WHEN status = 'ESCALATED_1930' THEN 1 ELSE 0 END) AS escalated1930Count,
         SUM(CASE WHEN status = 'BANK_FREEZE_REQUESTED' THEN 1 ELSE 0 END) AS bankFreezeCount,
         SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolvedCount,
         SUM(CASE WHEN severity = 'CRITICAL' THEN 1 ELSE 0 END) AS criticalCount,
         COALESCE(SUM(amount_lost_inr), 0) AS totalAmountLostInr,
         COALESCE(SUM(money_saved_inr), 0) AS totalMoneySavedInr,
         COUNT(DISTINCT cluster_id) AS activeFraudRings
       FROM incidents`
    )
    .get();

  const scansTotal = db.prepare('SELECT COUNT(*) AS c FROM voice_sessions').get().c;
  const highRiskScans = db
    .prepare("SELECT COUNT(*) AS c FROM voice_sessions WHERE risk_level IN ('HIGH', 'CRITICAL')")
    .get().c;
  const paymentsBlocked = db
    .prepare("SELECT COUNT(*) AS c FROM payment_assessments WHERE decision = 'BLOCK'")
    .get().c;
  const watchlistActive = db
    .prepare("SELECT COUNT(*) AS c FROM fraud_watchlist WHERE status = 'ACTIVE'")
    .get().c;
  const linksTotal = db.prepare('SELECT COUNT(*) AS c FROM incident_links').get().c;

  // By City / Hotspot
  const cityHotspots = db
    .prepare(
      `SELECT COALESCE(city, 'Unknown') AS city,
              COALESCE(state, 'Unknown') AS state,
              COUNT(*) AS incidentCount,
              COALESCE(SUM(amount_lost_inr), 0) AS amountLostInr
       FROM incidents
       GROUP BY city, state
       ORDER BY incidentCount DESC
       LIMIT 10`
    )
    .all();

  // Top Modus Operandi Tags
  const allIncidentsTags = db.prepare('SELECT modus_operandi_tags FROM incidents').all();
  const tagCounts = new Map();
  for (const row of allIncidentsTags) {
    const tags = parseJsonSafe(row.modus_operandi_tags, []);
    for (const t of tags) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
  }
  const topTactics = [...tagCounts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Top repeat suspect indicators
  const topWatchlist = db
    .prepare(
      `SELECT indicator_type AS type, indicator_value AS value, report_count AS reportCount,
              risk_weight AS riskWeight, last_seen_at AS lastSeenAt
       FROM fraud_watchlist
       WHERE status = 'ACTIVE'
       ORDER BY report_count DESC, risk_weight DESC
       LIMIT 10`
    )
    .all();

  res.json({
    success: true,
    data: {
      kpis: {
        ...totals,
        totalVoiceScans: scansTotal,
        highRiskScans,
        paymentsBlocked,
        activeWatchlistIndicators: watchlistActive,
        totalCaseLinks: linksTotal,
      },
      cityHotspots,
      topTactics,
      topWatchlist,
    },
  });
});

/**
 * 2) Incident Queue with filtering & search
 */
router.get('/incidents', (req, res) => {
  const db = getDb();
  const { status, severity, clusterId, city, q } = req.query;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const offset = Math.max(0, Number(req.query.offset) || 0);

  const clauses = [];
  const params = [];

  if (status) {
    clauses.push('i.status = ?');
    params.push(status);
  }
  if (severity) {
    clauses.push('i.severity = ?');
    params.push(severity);
  }
  if (clusterId) {
    clauses.push('i.cluster_id = ?');
    params.push(clusterId);
  }
  if (city) {
    clauses.push('LOWER(i.city) = LOWER(?)');
    params.push(city);
  }
  if (q) {
    const like = `%${String(q).trim().toLowerCase()}%`;
    clauses.push(
      '(LOWER(i.case_number) LIKE ? OR LOWER(i.title) LIKE ? OR LOWER(COALESCE(i.suspect_phone, \'\')) LIKE ? OR LOWER(COALESCE(i.suspect_upi_id, \'\')) LIKE ?)'
    );
    params.push(like, like, like, like);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT i.*, u.full_name AS reporter_name, u.phone AS reporter_phone,
              (SELECT COUNT(*) FROM incident_links l WHERE l.incident_a_id = i.id OR l.incident_b_id = i.id) AS link_count,
              (SELECT COUNT(*) FROM evidence_items e WHERE e.incident_id = i.id) AS evidence_count
       FROM incidents i
       JOIN users u ON u.id = i.user_id
       ${where}
       ORDER BY i.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = db.prepare(`SELECT COUNT(*) AS c FROM incidents i ${where}`).get(...params).c;

  res.json({
    success: true,
    data: rows.map((r) => ({
      id: r.id,
      caseNumber: r.case_number,
      title: r.title,
      incidentType: r.incident_type,
      status: r.status,
      severity: r.severity,
      riskScore: r.risk_score,
      suspectPhone: r.suspect_phone,
      suspectUpiId: r.suspect_upi_id,
      amountLostInr: r.amount_lost_inr,
      moneySavedInr: r.money_saved_inr,
      city: r.city,
      state: r.state,
      clusterId: r.cluster_id,
      linkCount: r.link_count,
      evidenceCount: r.evidence_count,
      reporterName: r.reporter_name,
      reporterPhone: r.reporter_phone,
      assignedOfficerId: r.assigned_officer_id,
      ncrpReferenceNo: r.ncrp_reference_no,
      modusOperandiTags: parseJsonSafe(r.modus_operandi_tags, []),
      createdAt: r.created_at,
    })),
    pagination: { total, limit, offset },
  });
});

/**
 * 3) Update incident status / severity / officer assignment
 */
router.patch('/incidents/:id', validate(updateStatusSchema), (req, res) => {
  const db = getDb();
  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.id);
  if (!inc) throw new ApiError(404, 'Incident not found', 'INCIDENT_NOT_FOUND');

  const assignedId = req.body.assignToMe
    ? req.user.id
    : req.body.assignedOfficerId ?? inc.assigned_officer_id;
  const now = nowIso();

  db.prepare(
    `UPDATE incidents
     SET status = ?, severity = ?, assigned_officer_id = ?, updated_at = ?
     WHERE id = ?`
  ).run(req.body.status, req.body.severity || inc.severity, assignedId, now, inc.id);

  logAudit({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: 'INCIDENT_TRIAGE_UPDATED',
    entityType: 'INCIDENT',
    entityId: inc.id,
    ipAddress: req.ip,
    metadata: { status: req.body.status, severity: req.body.severity || inc.severity, assignedId },
  });

  const updated = db.prepare('SELECT * FROM incidents WHERE id = ?').get(inc.id);
  broadcastToCyberCell('INCIDENT_UPDATED', {
    id: updated.id,
    caseNumber: updated.case_number,
    status: updated.status,
    severity: updated.severity,
    assignedOfficerId: updated.assigned_officer_id,
  });

  res.json({
    success: true,
    data: {
      id: updated.id,
      caseNumber: updated.case_number,
      status: updated.status,
      severity: updated.severity,
      assignedOfficerId: updated.assigned_officer_id,
      updatedAt: updated.updated_at,
    },
  });
});

/**
 * 4) Add investigation note to an incident
 */
router.post('/incidents/:id/notes', validate(noteSchema), (req, res) => {
  const db = getDb();
  const inc = db.prepare('SELECT id FROM incidents WHERE id = ?').get(req.params.id);
  if (!inc) throw new ApiError(404, 'Incident not found', 'INCIDENT_NOT_FOUND');

  const id = newId('note');
  const now = nowIso();
  db.prepare(
    `INSERT INTO incident_notes (id, incident_id, officer_id, note, is_internal, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, inc.id, req.user.id, req.body.note.trim(), req.body.isInternal ? 1 : 0, now);

  res.status(201).json({
    success: true,
    data: {
      id,
      incidentId: inc.id,
      officerId: req.user.id,
      officerName: req.user.full_name,
      note: req.body.note.trim(),
      isInternal: req.body.isInternal,
      createdAt: now,
    },
  });
});

/**
 * 5) Case Correlation Graph (ready for D3 / Cytoscape / React Flow visualization!)
 */
router.get('/graph/links', (req, res) => {
  const db = getDb();
  const minScore = Number(req.query.minScore) || 24;

  const nodes = db
    .prepare(
      `SELECT id, case_number AS caseNumber, title, severity, status, risk_score AS riskScore,
              cluster_id AS clusterId, suspect_phone AS suspectPhone, suspect_upi_id AS suspectUpiId,
              amount_lost_inr AS amountLostInr, city, state
       FROM incidents`
    )
    .all();

  const edges = db
    .prepare(
      `SELECT id, incident_a_id AS source, incident_b_id AS target,
              similarity_score AS similarityScore, link_strength AS linkStrength, reasons
       FROM incident_links
       WHERE similarity_score >= ?
       ORDER BY similarity_score DESC`
    )
    .all(minScore)
    .map((e) => ({ ...e, reasons: parseJsonSafe(e.reasons, []) }));

  res.json({
    success: true,
    data: {
      nodes,
      edges,
      summary: {
        totalNodes: nodes.length,
        totalEdges: edges.length,
      },
    },
  });
});

/**
 * 6) Clustered Fraud Rings
 */
router.get('/clusters', (_req, res) => {
  const db = getDb();
  const clustered = db
    .prepare(
      `SELECT * FROM incidents WHERE cluster_id IS NOT NULL ORDER BY cluster_id ASC, created_at DESC`
    )
    .all();

  const map = new Map();
  for (const row of clustered) {
    if (!map.has(row.cluster_id)) {
      map.set(row.cluster_id, {
        clusterId: row.cluster_id,
        caseCount: 0,
        totalAmountLostInr: 0,
        totalMoneySavedInr: 0,
        suspectPhones: new Set(),
        suspectUpis: new Set(),
        cities: new Set(),
        cases: [],
      });
    }
    const c = map.get(row.cluster_id);
    c.caseCount++;
    c.totalAmountLostInr += Number(row.amount_lost_inr) || 0;
    c.totalMoneySavedInr += Number(row.money_saved_inr) || 0;
    if (row.suspect_phone) c.suspectPhones.add(row.suspect_phone);
    if (row.suspect_upi_id) c.suspectUpis.add(row.suspect_upi_id);
    if (row.city) c.cities.add(row.city);
    c.cases.push({
      id: row.id,
      caseNumber: row.case_number,
      title: row.title,
      severity: row.severity,
      status: row.status,
      amountLostInr: row.amount_lost_inr,
      city: row.city,
    });
  }

  const clusters = [...map.values()].map((c) => ({
    clusterId: c.clusterId,
    caseCount: c.caseCount,
    totalAmountLostInr: c.totalAmountLostInr,
    totalMoneySavedInr: c.totalMoneySavedInr,
    suspectPhones: [...c.suspectPhones],
    suspectUpis: [...c.suspectUpis],
    cities: [...c.cities],
    cases: c.cases,
  }));

  res.json({ success: true, data: clusters });
});

/**
 * 7) Trigger Full Case-Linking Re-Index
 */
router.post('/graph/rebuild', (_req, res) => {
  const stats = rebuildAllCaseLinks();
  res.json({ success: true, data: stats });
});

/**
 * 8) Fraud Watchlist Management (mule phones, UPI IDs, bank accounts, audio hashes)
 */
router.get('/watchlist', (req, res) => {
  const db = getDb();
  const type = req.query.type;
  const rows = type
    ? db
        .prepare('SELECT * FROM fraud_watchlist WHERE indicator_type = ? ORDER BY report_count DESC, last_seen_at DESC')
        .all(type)
    : db.prepare('SELECT * FROM fraud_watchlist ORDER BY report_count DESC, last_seen_at DESC').all();

  res.json({
    success: true,
    data: rows.map((r) => ({
      id: r.id,
      indicatorType: r.indicator_type,
      indicatorValue: r.indicator_value,
      riskWeight: r.risk_weight,
      reportCount: r.report_count,
      source: r.source,
      status: r.status,
      notes: r.notes,
      lastSeenAt: r.last_seen_at,
    })),
  });
});

router.post('/watchlist', validate(watchlistAddSchema), (req, res) => {
  const db = getDb();
  let value = req.body.indicatorValue.trim();
  if (req.body.indicatorType === 'PHONE') value = normalizePhone(value) || value;
  if (req.body.indicatorType === 'UPI_ID') value = normalizeUpi(value) || value;
  const now = nowIso();
  const id = newId('wl');

  db.prepare(
    `INSERT INTO fraud_watchlist
      (id, indicator_type, indicator_value, risk_weight, report_count, source, status, notes, last_seen_at, created_at)
     VALUES (?, ?, ?, ?, 1, 'CYBER_CELL_MANUAL', 'ACTIVE', ?, ?, ?)
     ON CONFLICT(indicator_type, indicator_value) DO UPDATE SET
       risk_weight = excluded.risk_weight,
       status = 'ACTIVE',
       notes = COALESCE(excluded.notes, fraud_watchlist.notes),
       last_seen_at = excluded.last_seen_at`
  ).run(id, req.body.indicatorType, value, req.body.riskWeight, req.body.notes || null, now, now);

  const row = db
    .prepare('SELECT * FROM fraud_watchlist WHERE indicator_type = ? AND indicator_value = ?')
    .get(req.body.indicatorType, value);

  res.status(201).json({ success: true, data: row });
});

/**
 * 9) Audit Logs Viewer
 */
router.get('/audit-logs', (req, res) => {
  const db = getDb();
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const rows = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit)
    .map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorRole: r.actor_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      ipAddress: r.ip_address,
      metadata: parseJsonSafe(r.metadata, {}),
      createdAt: r.created_at,
    }));

  res.json({ success: true, data: rows });
});

export default router;
