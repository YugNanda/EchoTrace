import { getDb, parseJsonSafe } from '../config/db.js';
import { newId, nowIso, normalizePhone, normalizeUpi } from '../utils/crypto.js';
import { computeTranscriptSimilarity } from './nlpPatternService.js';

/**
 * Automated Cyber Cell Case Linking & Fraud Ring Clustering Engine
 * Compares incidents across:
 *   - Suspect Phone Number (exact)
 *   - Suspect UPI ID / VPA (exact)
 *   - Suspect Bank Account / IFSC (exact)
 *   - Audio SHA-256 hash (exact recording reuse)
 *   - Audio Acoustic Fingerprint / Speaker Cluster (similar cloned voice)
 *   - Transcript similarity (reused scam script - Jaccard unigram+bigram overlap)
 *   - Shared Modus Operandi tags
 *   - Temporal burst proximity (within 48 hours)
 */

function computePairLink(a, b) {
  let score = 0;
  const reasons = [];

  const phoneA = normalizePhone(a.suspect_phone);
  const phoneB = normalizePhone(b.suspect_phone);
  if (phoneA && phoneB && phoneA === phoneB) {
    score += 100;
    reasons.push(`Same suspect phone number (${phoneA})`);
  }

  const upiA = normalizeUpi(a.suspect_upi_id);
  const upiB = normalizeUpi(b.suspect_upi_id);
  if (upiA && upiB && upiA === upiB) {
    score += 95;
    reasons.push(`Same mule UPI ID (${upiA})`);
  }

  if (a.suspect_bank_account && b.suspect_bank_account && a.suspect_bank_account.trim() === b.suspect_bank_account.trim()) {
    score += 95;
    reasons.push(`Same suspect bank account (${a.suspect_bank_account.trim()})`);
  }

  if (a.audio_sha256 && b.audio_sha256 && a.audio_sha256 === b.audio_sha256) {
    score += 90;
    reasons.push('Identical audio evidence file (SHA-256 match)');
  } else if (a.audio_fingerprint && b.audio_fingerprint && a.audio_fingerprint === b.audio_fingerprint) {
    score += 70;
    reasons.push(`Matching audio acoustic fingerprint (${a.audio_fingerprint})`);
  }

  if (a.speaker_cluster_id && b.speaker_cluster_id && a.speaker_cluster_id === b.speaker_cluster_id) {
    score += 75;
    reasons.push(`Matching cloned voice speaker cluster (${a.speaker_cluster_id})`);
  }

  const txSim = computeTranscriptSimilarity(a.transcript_snapshot, b.transcript_snapshot);
  if (txSim >= 0.25) {
    const pts = Math.min(60, Math.round(txSim * 85));
    score += pts;
    reasons.push(`Similar scam script transcript (${Math.round(txSim * 100)}% overlap)`);
  }

  const tagsA = new Set(parseJsonSafe(a.modus_operandi_tags, []));
  const tagsB = new Set(parseJsonSafe(b.modus_operandi_tags, []));
  const sharedTags = [...tagsA].filter((t) => tagsB.has(t));
  if (sharedTags.length >= 2) {
    const pts = Math.min(40, sharedTags.length * 12);
    score += pts;
    reasons.push(`Shared modus operandi (${sharedTags.join(', ')})`);
  }

  // Temporal burst proximity (within 48h)
  const timeA = Date.parse(a.call_timestamp || a.created_at);
  const timeB = Date.parse(b.call_timestamp || b.created_at);
  if (score >= 25 && !Number.isNaN(timeA) && !Number.isNaN(timeB)) {
    const diffHours = Math.abs(timeA - timeB) / (1000 * 60 * 60);
    if (diffHours <= 48) {
      score += 12;
      reasons.push(`Reported within ${Math.max(1, Math.round(diffHours))}h of each other`);
    }
  }

  const similarityScore = Math.min(100, Math.round(score));
  let linkStrength = null;
  if (similarityScore >= 85) linkStrength = 'CONFIRMED';
  else if (similarityScore >= 55) linkStrength = 'STRONG';
  else if (similarityScore >= 35) linkStrength = 'MODERATE';
  else if (similarityScore >= 24 && reasons.length > 0) linkStrength = 'WEAK';

  return { similarityScore, linkStrength, reasons };
}

function orderPair(id1, id2) {
  return id1 < id2 ? [id1, id2] : [id2, id1];
}

export function upsertWatchlistFromIncident(incident) {
  const db = getDb();
  const now = nowIso();
  const entries = [];

  const phone = normalizePhone(incident.suspect_phone);
  const upi = normalizeUpi(incident.suspect_upi_id);
  const bank = incident.suspect_bank_account ? String(incident.suspect_bank_account).trim() : null;

  if (phone) entries.push(['PHONE', phone, 82]);
  if (upi) entries.push(['UPI_ID', upi, 88]);
  if (bank) entries.push(['BANK_ACCOUNT', bank, 90]);
  if (incident.audio_sha256) entries.push(['AUDIO_SHA256', incident.audio_sha256, 95]);
  if (incident.speaker_cluster_id) entries.push(['SPEAKER_CLUSTER', incident.speaker_cluster_id, 78]);

  const selectStmt = db.prepare(
    `SELECT id, report_count, risk_weight FROM fraud_watchlist WHERE indicator_type = ? AND indicator_value = ?`
  );
  const insertStmt = db.prepare(
    `INSERT INTO fraud_watchlist (id, indicator_type, indicator_value, risk_weight, report_count, source, status, notes, last_seen_at, created_at)
     VALUES (?, ?, ?, ?, 1, 'INCIDENT_REPORT', 'ACTIVE', ?, ?, ?)`
  );
  const updateStmt = db.prepare(
    `UPDATE fraud_watchlist SET report_count = ?, risk_weight = ?, last_seen_at = ?, status = 'ACTIVE' WHERE id = ?`
  );

  for (const [type, value, baseWeight] of entries) {
    const existing = selectStmt.get(type, value);
    if (existing) {
      const nextCount = existing.report_count + 1;
      const nextWeight = Math.min(100, Math.max(existing.risk_weight, baseWeight) + 4);
      updateStmt.run(nextCount, nextWeight, now, existing.id);
    } else {
      insertStmt.run(
        newId('wl'),
        type,
        value,
        baseWeight,
        `Auto-added from incident ${incident.case_number}`,
        now,
        now
      );
    }
  }
}

/**
 * Recompute links for a single incident against all others and refresh cluster IDs.
 */
export function linkIncident(incidentId) {
  const db = getDb();
  const target = db.prepare(`SELECT * FROM incidents WHERE id = ?`).get(incidentId);
  if (!target) return { linksFound: 0, clusterId: null };

  const others = db.prepare(`SELECT * FROM incidents WHERE id != ?`).all(incidentId);
  const now = nowIso();
  const upsertStmt = db.prepare(
    `INSERT INTO incident_links (id, incident_a_id, incident_b_id, similarity_score, link_strength, reasons, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(incident_a_id, incident_b_id) DO UPDATE SET
       similarity_score = excluded.similarity_score,
       link_strength = excluded.link_strength,
       reasons = excluded.reasons,
       updated_at = excluded.updated_at`
  );

  let linksFound = 0;
  for (const other of others) {
    const { similarityScore, linkStrength, reasons } = computePairLink(target, other);
    if (linkStrength) {
      const [idA, idB] = orderPair(target.id, other.id);
      upsertStmt.run(
        newId('lnk'),
        idA,
        idB,
        similarityScore,
        linkStrength,
        JSON.stringify(reasons),
        now,
        now
      );
      linksFound++;
    }
  }

  recomputeClusters();
  const updated = db.prepare(`SELECT cluster_id FROM incidents WHERE id = ?`).get(incidentId);
  return { linksFound, clusterId: updated?.cluster_id || null };
}

/**
 * Full re-index across all incidents (useful for Risk Intelligence dashboard button).
 */
export function rebuildAllCaseLinks() {
  const db = getDb();
  const incidents = db.prepare(`SELECT * FROM incidents ORDER BY created_at ASC`).all();
  const now = nowIso();

  db.exec('DELETE FROM incident_links');
  const insertStmt = db.prepare(
    `INSERT INTO incident_links (id, incident_a_id, incident_b_id, similarity_score, link_strength, reasons, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  let totalLinks = 0;
  for (let i = 0; i < incidents.length; i++) {
    for (let j = i + 1; j < incidents.length; j++) {
      const { similarityScore, linkStrength, reasons } = computePairLink(incidents[i], incidents[j]);
      if (linkStrength) {
        const [idA, idB] = orderPair(incidents[i].id, incidents[j].id);
        insertStmt.run(
          newId('lnk'),
          idA,
          idB,
          similarityScore,
          linkStrength,
          JSON.stringify(reasons),
          now,
          now
        );
        totalLinks++;
      }
    }
  }

  const clusterCount = recomputeClusters();
  return { incidentsScanned: incidents.length, totalLinks, clusterCount };
}

/**
 * Connected components (Union-Find) grouping STRONG/CONFIRMED linked cases into fraud rings.
 * Generic tactic overlaps (WEAK/MODERATE) remain visible as graph edges without merging unrelated gangs.
 */
function recomputeClusters() {
  const db = getDb();
  const incidents = db.prepare(`SELECT id, case_number FROM incidents`).all();
  const links = db
    .prepare(
      `SELECT incident_a_id, incident_b_id FROM incident_links
       WHERE link_strength IN ('STRONG', 'CONFIRMED')`
    )
    .all();

  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    while (parent.get(x) !== r) {
      const next = parent.get(x);
      parent.set(x, r);
      x = next;
    }
    return r;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const inc of incidents) find(inc.id);
  for (const l of links) union(l.incident_a_id, l.incident_b_id);

  const groups = new Map();
  for (const inc of incidents) {
    const root = find(inc.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(inc.id);
  }

  const updateStmt = db.prepare(`UPDATE incidents SET cluster_id = ? WHERE id = ?`);
  let clusterIdx = 1;
  for (const members of groups.values()) {
    if (members.length >= 2) {
      const cid = `RING-${String(clusterIdx++).padStart(3, '0')}`;
      for (const id of members) updateStmt.run(cid, id);
    } else {
      updateStmt.run(null, members[0]);
    }
  }
  return clusterIdx - 1;
}
