import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let dbInstance = null;

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

-- 1. Users (citizens, family contacts, cyber cell officers, admins)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'FAMILY_CONTACT', 'CYBER_CELL_OFFICER', 'ADMIN')),
  city TEXT,
  state TEXT,
  daily_safe_limit_inr REAL NOT NULL DEFAULT 10000,
  badge_number TEXT,
  unit_name TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  notification_prefs TEXT NOT NULL DEFAULT '{"sms":true,"email":true,"realtime":true}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Refresh Tokens (revocable sessions)
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Trusted Family Contacts (Family Identity Verification)
CREATE TABLE IF NOT EXISTS family_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  safe_word_hash TEXT,
  challenge_question TEXT,
  challenge_answer_hash TEXT,
  voiceprint_status TEXT NOT NULL DEFAULT 'NOT_ENROLLED' CHECK (voiceprint_status IN ('NOT_ENROLLED', 'PENDING', 'ENROLLED')),
  voiceprint_ref TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_verified_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4. Out-of-Band Identity Verification Challenges
CREATE TABLE IF NOT EXISTS verification_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  family_contact_id TEXT NOT NULL,
  session_id TEXT,
  method TEXT NOT NULL CHECK (method IN ('SAFE_WORD', 'CHALLENGE_QUESTION', 'CALLBACK_OTP')),
  otp_hash TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'FAILED', 'EXPIRED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (family_contact_id) REFERENCES family_contacts(id) ON DELETE CASCADE
);

-- 5. Voice Analysis Sessions (uploaded recordings & live streaming sessions)
CREATE TABLE IF NOT EXISTS voice_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('RECORDING', 'LIVE', 'TRANSCRIPT_ONLY')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'FLAGGED', 'FAILED')),
  caller_phone TEXT,
  caller_label TEXT,
  claimed_identity TEXT,
  matched_family_contact_id TEXT,
  family_verified INTEGER NOT NULL DEFAULT 0,
  audio_file_name TEXT,
  audio_storage_path TEXT,
  audio_mime_type TEXT,
  audio_size_bytes INTEGER,
  audio_duration_sec REAL,
  audio_sha256 TEXT,
  audio_fingerprint TEXT,
  speaker_cluster_id TEXT,
  transcript TEXT,
  language TEXT DEFAULT 'auto',
  clone_probability REAL NOT NULL DEFAULT 0,
  is_likely_cloned INTEGER NOT NULL DEFAULT 0,
  manipulation_score REAL NOT NULL DEFAULT 0,
  combined_risk_score REAL NOT NULL DEFAULT 0,
  risk_level TEXT NOT NULL DEFAULT 'LOW' CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  recommended_action TEXT NOT NULL DEFAULT 'ALLOW' CHECK (recommended_action IN ('ALLOW', 'WARN', 'HOLD', 'BLOCK')),
  detected_patterns TEXT NOT NULL DEFAULT '[]',
  explanations TEXT NOT NULL DEFAULT '[]',
  ml_engine TEXT NOT NULL DEFAULT 'local_heuristic_fallback',
  ml_model_version TEXT,
  ml_latency_ms INTEGER,
  ml_raw_response TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (matched_family_contact_id) REFERENCES family_contacts(id) ON DELETE SET NULL
);

-- 6. Live Audio Chunks (for real-time streaming sessions)
CREATE TABLE IF NOT EXISTS analysis_chunks (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  transcript_segment TEXT,
  clone_probability REAL NOT NULL DEFAULT 0,
  manipulation_score REAL NOT NULL DEFAULT 0,
  chunk_risk_score REAL NOT NULL DEFAULT 0,
  detected_patterns TEXT NOT NULL DEFAULT '[]',
  rms_energy REAL,
  silence_ratio REAL,
  engine TEXT NOT NULL DEFAULT 'local_heuristic_fallback',
  latency_ms INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES voice_sessions(id) ON DELETE CASCADE
);

-- 7. Pre-Payment Risk Assessments
CREATE TABLE IF NOT EXISTS payment_assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  session_id TEXT,
  payee_name TEXT,
  payee_phone TEXT,
  payee_upi_id TEXT,
  payee_bank_account TEXT,
  payee_ifsc TEXT,
  amount_inr REAL NOT NULL,
  purpose TEXT,
  is_new_payee INTEGER NOT NULL DEFAULT 1,
  caller_claimed_urgency INTEGER NOT NULL DEFAULT 0,
  risk_score REAL NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  decision TEXT NOT NULL CHECK (decision IN ('ALLOW', 'WARN', 'HOLD', 'BLOCK')),
  score_breakdown TEXT NOT NULL DEFAULT '{}',
  reasons TEXT NOT NULL DEFAULT '[]',
  recommended_steps TEXT NOT NULL DEFAULT '[]',
  watchlist_hits TEXT NOT NULL DEFAULT '[]',
  user_action TEXT NOT NULL DEFAULT 'PENDING' CHECK (user_action IN ('PENDING', 'CANCELLED', 'VERIFIED_AND_PROCEEDED', 'PROCEEDED_WITH_WARNING', 'REPORTED_FRAUD')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES voice_sessions(id) ON DELETE SET NULL
);

-- 8. Fraud Incidents (linked to Cyber Cell Dashboard & 1930 reporting)
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  case_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  session_id TEXT,
  payment_assessment_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  incident_type TEXT NOT NULL DEFAULT 'VOICE_CLONE_IMPERSONATION',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED_1930', 'BANK_FREEZE_REQUESTED', 'RESOLVED', 'FALSE_POSITIVE')),
  severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  risk_score REAL NOT NULL DEFAULT 0,
  suspect_phone TEXT,
  suspect_upi_id TEXT,
  suspect_bank_account TEXT,
  suspect_ifsc TEXT,
  suspect_name TEXT,
  claimed_relationship TEXT,
  amount_requested_inr REAL,
  amount_lost_inr REAL NOT NULL DEFAULT 0,
  money_saved_inr REAL NOT NULL DEFAULT 0,
  city TEXT,
  state TEXT,
  call_timestamp TEXT,
  modus_operandi_tags TEXT NOT NULL DEFAULT '[]',
  transcript_snapshot TEXT,
  audio_sha256 TEXT,
  audio_fingerprint TEXT,
  speaker_cluster_id TEXT,
  ncrp_reference_no TEXT,
  escalated_1930_at TEXT,
  assigned_officer_id TEXT,
  cluster_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES voice_sessions(id) ON DELETE SET NULL,
  FOREIGN KEY (payment_assessment_id) REFERENCES payment_assessments(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_officer_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 9. Tamper-Evident Evidence Items (SHA-256 hash chain per incident)
CREATE TABLE IF NOT EXISTS evidence_items (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('AUDIO', 'TRANSCRIPT', 'SCREENSHOT_META', 'PAYMENT_RECEIPT_META', 'CALL_LOG_META', 'ML_REPORT', 'DOSSIER_1930')),
  title TEXT NOT NULL,
  original_filename TEXT,
  storage_path TEXT,
  mime_type TEXT,
  size_bytes INTEGER,
  payload_json TEXT,
  sha256_hash TEXT NOT NULL,
  prev_chain_hash TEXT NOT NULL,
  chain_hash TEXT NOT NULL,
  sequence_no INTEGER NOT NULL,
  captured_at TEXT NOT NULL,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
);

-- 10. Incident Case Links (Automated Similarity Graph for Cyber Cell)
CREATE TABLE IF NOT EXISTS incident_links (
  id TEXT PRIMARY KEY,
  incident_a_id TEXT NOT NULL,
  incident_b_id TEXT NOT NULL,
  similarity_score REAL NOT NULL,
  link_strength TEXT NOT NULL CHECK (link_strength IN ('WEAK', 'MODERATE', 'STRONG', 'CONFIRMED')),
  reasons TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(incident_a_id, incident_b_id),
  FOREIGN KEY (incident_a_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (incident_b_id) REFERENCES incidents(id) ON DELETE CASCADE
);

-- 11. Cyber Cell Officer Investigation Notes
CREATE TABLE IF NOT EXISTS incident_notes (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  officer_id TEXT NOT NULL,
  note TEXT NOT NULL,
  is_internal INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (officer_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 12. Fraud Watchlist (repeat mule phones, UPI IDs, bank accounts, audio hashes)
CREATE TABLE IF NOT EXISTS fraud_watchlist (
  id TEXT PRIMARY KEY,
  indicator_type TEXT NOT NULL CHECK (indicator_type IN ('PHONE', 'UPI_ID', 'BANK_ACCOUNT', 'AUDIO_SHA256', 'SPEAKER_CLUSTER')),
  indicator_value TEXT NOT NULL,
  risk_weight INTEGER NOT NULL DEFAULT 80,
  report_count INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'INCIDENT_REPORT',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLEARED')),
  notes TEXT,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(indicator_type, indicator_value)
);

-- 13. AI/ML Model Evaluation Registry (for Phase 3 AI/ML team integration)
CREATE TABLE IF NOT EXISTS ml_model_evaluations (
  id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  architecture TEXT,
  dataset_name TEXT NOT NULL,
  sample_count INTEGER,
  accuracy REAL,
  precision_score REAL,
  recall_score REAL,
  f1_score REAL,
  eer REAL,
  roc_auc REAL,
  avg_latency_ms REAL,
  false_positive_rate REAL,
  false_negative_rate REAL,
  confusion_matrix TEXT,
  notes TEXT,
  is_production_active INTEGER NOT NULL DEFAULT 0,
  submitted_by TEXT,
  evaluated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 14. Immutable Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  ip_address TEXT,
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

-- 15. Password Reset OTPs (single active 6-digit OTP per user, SHA-256 hashed)
CREATE TABLE IF NOT EXISTS password_reset_otps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  used_at TEXT,
  invalidated_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Indexes for high-speed search & Cyber Cell analytics
CREATE INDEX IF NOT EXISTS idx_voice_sessions_user ON voice_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_sessions_caller ON voice_sessions(caller_phone);
CREATE INDEX IF NOT EXISTS idx_analysis_chunks_session ON analysis_chunks(session_id, chunk_index);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payment_assessments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_upi ON payment_assessments(payee_upi_id);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_user ON incidents(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_phone ON incidents(suspect_phone);
CREATE INDEX IF NOT EXISTS idx_incidents_upi ON incidents(suspect_upi_id);
CREATE INDEX IF NOT EXISTS idx_incidents_cluster ON incidents(cluster_id);
CREATE INDEX IF NOT EXISTS idx_evidence_incident ON evidence_items(incident_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_links_a ON incident_links(incident_a_id);
CREATE INDEX IF NOT EXISTS idx_links_b ON incident_links(incident_b_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_lookup ON fraud_watchlist(indicator_type, indicator_value);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pw_reset_email ON password_reset_otps(email, created_at DESC);
`;

export function getDb() {
  if (dbInstance) return dbInstance;

  const dbDir = path.dirname(env.SQLITE_PATH);
  fs.mkdirSync(dbDir, { recursive: true });
  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

  dbInstance = new DatabaseSync(env.SQLITE_PATH);
  dbInstance.exec(SCHEMA_SQL);

  logger.info('SQLite database initialized', { path: env.SQLITE_PATH });
  return dbInstance;
}

export function runInTransaction(fn) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function parseJsonSafe(str, fallback = null) {
  if (str === null || str === undefined) return fallback;
  if (typeof str !== 'string') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
