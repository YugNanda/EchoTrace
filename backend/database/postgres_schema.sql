-- VoiceGuard AI - Production PostgreSQL Schema (v1.0)
-- Mirror of SQLite schema used for local development (src/config/db.js)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'FAMILY_CONTACT', 'CYBER_CELL_OFFICER', 'ADMIN')),
  city TEXT,
  state TEXT,
  daily_safe_limit_inr DOUBLE PRECISION NOT NULL DEFAULT 10000,
  badge_number TEXT,
  unit_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notification_prefs JSONB NOT NULL DEFAULT '{"sms":true,"email":true,"realtime":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS family_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  safe_word_hash TEXT,
  challenge_question TEXT,
  challenge_answer_hash TEXT,
  voiceprint_status TEXT NOT NULL DEFAULT 'NOT_ENROLLED' CHECK (voiceprint_status IN ('NOT_ENROLLED', 'PENDING', 'ENROLLED')),
  voiceprint_ref TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verification_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_contact_id TEXT NOT NULL REFERENCES family_contacts(id) ON DELETE CASCADE,
  session_id TEXT,
  method TEXT NOT NULL CHECK (method IN ('SAFE_WORD', 'CHALLENGE_QUESTION', 'CALLBACK_OTP')),
  otp_hash TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'FAILED', 'EXPIRED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voice_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('RECORDING', 'LIVE', 'TRANSCRIPT_ONLY')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'FLAGGED', 'FAILED')),
  caller_phone TEXT,
  caller_label TEXT,
  claimed_identity TEXT,
  matched_family_contact_id TEXT REFERENCES family_contacts(id) ON DELETE SET NULL,
  family_verified BOOLEAN NOT NULL DEFAULT FALSE,
  audio_file_name TEXT,
  audio_storage_path TEXT,
  audio_mime_type TEXT,
  audio_size_bytes BIGINT,
  audio_duration_sec DOUBLE PRECISION,
  audio_sha256 TEXT,
  audio_fingerprint TEXT,
  speaker_cluster_id TEXT,
  transcript TEXT,
  language TEXT DEFAULT 'auto',
  clone_probability DOUBLE PRECISION NOT NULL DEFAULT 0,
  is_likely_cloned BOOLEAN NOT NULL DEFAULT FALSE,
  manipulation_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  combined_risk_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  risk_level TEXT NOT NULL DEFAULT 'LOW' CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  recommended_action TEXT NOT NULL DEFAULT 'ALLOW' CHECK (recommended_action IN ('ALLOW', 'WARN', 'HOLD', 'BLOCK')),
  detected_patterns JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanations JSONB NOT NULL DEFAULT '[]'::jsonb,
  ml_engine TEXT NOT NULL DEFAULT 'local_heuristic_fallback',
  ml_model_version TEXT,
  ml_latency_ms INTEGER,
  ml_raw_response JSONB,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analysis_chunks (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES voice_sessions(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  transcript_segment TEXT,
  clone_probability DOUBLE PRECISION NOT NULL DEFAULT 0,
  manipulation_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  chunk_risk_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  detected_patterns JSONB NOT NULL DEFAULT '[]'::jsonb,
  rms_energy DOUBLE PRECISION,
  silence_ratio DOUBLE PRECISION,
  engine TEXT NOT NULL DEFAULT 'local_heuristic_fallback',
  latency_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES voice_sessions(id) ON DELETE SET NULL,
  payee_name TEXT,
  payee_phone TEXT,
  payee_upi_id TEXT,
  payee_bank_account TEXT,
  payee_ifsc TEXT,
  amount_inr DOUBLE PRECISION NOT NULL,
  purpose TEXT,
  is_new_payee BOOLEAN NOT NULL DEFAULT TRUE,
  caller_claimed_urgency BOOLEAN NOT NULL DEFAULT FALSE,
  risk_score DOUBLE PRECISION NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  decision TEXT NOT NULL CHECK (decision IN ('ALLOW', 'WARN', 'HOLD', 'BLOCK')),
  score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  watchlist_hits JSONB NOT NULL DEFAULT '[]'::jsonb,
  user_action TEXT NOT NULL DEFAULT 'PENDING' CHECK (user_action IN ('PENDING', 'CANCELLED', 'VERIFIED_AND_PROCEEDED', 'PROCEEDED_WITH_WARNING', 'REPORTED_FRAUD')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  case_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES voice_sessions(id) ON DELETE SET NULL,
  payment_assessment_id TEXT REFERENCES payment_assessments(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  incident_type TEXT NOT NULL DEFAULT 'VOICE_CLONE_IMPERSONATION',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'ESCALATED_1930', 'BANK_FREEZE_REQUESTED', 'RESOLVED', 'FALSE_POSITIVE')),
  severity TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  risk_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  suspect_phone TEXT,
  suspect_upi_id TEXT,
  suspect_bank_account TEXT,
  suspect_ifsc TEXT,
  suspect_name TEXT,
  claimed_relationship TEXT,
  amount_requested_inr DOUBLE PRECISION,
  amount_lost_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
  money_saved_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
  city TEXT,
  state TEXT,
  call_timestamp TIMESTAMPTZ,
  modus_operandi_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  transcript_snapshot TEXT,
  audio_sha256 TEXT,
  audio_fingerprint TEXT,
  speaker_cluster_id TEXT,
  ncrp_reference_no TEXT,
  escalated_1930_at TIMESTAMPTZ,
  assigned_officer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  cluster_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evidence_items (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('AUDIO', 'TRANSCRIPT', 'SCREENSHOT_META', 'PAYMENT_RECEIPT_META', 'CALL_LOG_META', 'ML_REPORT', 'DOSSIER_1930')),
  title TEXT NOT NULL,
  original_filename TEXT,
  storage_path TEXT,
  mime_type TEXT,
  size_bytes BIGINT,
  payload_json JSONB,
  sha256_hash TEXT NOT NULL,
  prev_chain_hash TEXT NOT NULL,
  chain_hash TEXT NOT NULL,
  sequence_no INTEGER NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incident_links (
  id TEXT PRIMARY KEY,
  incident_a_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  incident_b_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  similarity_score DOUBLE PRECISION NOT NULL,
  link_strength TEXT NOT NULL CHECK (link_strength IN ('WEAK', 'MODERATE', 'STRONG', 'CONFIRMED')),
  reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(incident_a_id, incident_b_id)
);

CREATE TABLE IF NOT EXISTS incident_notes (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
  officer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fraud_watchlist (
  id TEXT PRIMARY KEY,
  indicator_type TEXT NOT NULL CHECK (indicator_type IN ('PHONE', 'UPI_ID', 'BANK_ACCOUNT', 'AUDIO_SHA256', 'SPEAKER_CLUSTER')),
  indicator_value TEXT NOT NULL,
  risk_weight INTEGER NOT NULL DEFAULT 80,
  report_count INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'INCIDENT_REPORT',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLEARED')),
  notes TEXT,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(indicator_type, indicator_value)
);

CREATE TABLE IF NOT EXISTS ml_model_evaluations (
  id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  architecture TEXT,
  dataset_name TEXT NOT NULL,
  sample_count INTEGER,
  accuracy DOUBLE PRECISION,
  precision_score DOUBLE PRECISION,
  recall_score DOUBLE PRECISION,
  f1_score DOUBLE PRECISION,
  eer DOUBLE PRECISION,
  roc_auc DOUBLE PRECISION,
  avg_latency_ms DOUBLE PRECISION,
  false_positive_rate DOUBLE PRECISION,
  false_negative_rate DOUBLE PRECISION,
  confusion_matrix JSONB,
  notes TEXT,
  is_production_active BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_by TEXT,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  ip_address TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_otps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_phone ON incidents(suspect_phone);
CREATE INDEX IF NOT EXISTS idx_incidents_upi ON incidents(suspect_upi_id);
CREATE INDEX IF NOT EXISTS idx_incidents_cluster ON incidents(cluster_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_lookup ON fraud_watchlist(indicator_type, indicator_value);
CREATE INDEX IF NOT EXISTS idx_voice_sessions_user ON voice_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_incident ON evidence_items(incident_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_pw_reset_email ON password_reset_otps(email, created_at DESC);
