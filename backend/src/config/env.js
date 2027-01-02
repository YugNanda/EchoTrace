import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

const parseOrigins = (value) => {
  if (!value || value.trim() === '*') return ['*'];
  return value
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
};

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const WRITABLE_BASE = IS_SERVERLESS ? '/tmp/echotrace' : ROOT_DIR;

export const env = {
  ROOT_DIR,
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: process.env.NODE_ENV === 'production',
  IS_SERVERLESS,
  PORT: Number(process.env.PORT) || 5000,
  HOST: process.env.HOST || '0.0.0.0',
  API_PREFIX: process.env.API_PREFIX || '/api/v1',
  CORS_ORIGINS: parseOrigins(
    process.env.CORS_ORIGINS ||
      'http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173,https://echotrace-mu.vercel.app'
  ),

  DB_CLIENT: (process.env.DB_CLIENT || 'sqlite').toLowerCase(),
  SQLITE_PATH: process.env.SQLITE_PATH
    ? path.resolve(ROOT_DIR, process.env.SQLITE_PATH)
    : path.resolve(WRITABLE_BASE, 'data', 'voiceguard.db'),
  DATABASE_URL: process.env.DATABASE_URL || '',

  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET || 'vg_fallback_access_secret_rotate_in_production_2026',
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET || 'vg_fallback_refresh_secret_rotate_in_production_2026',
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '2h',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  UPLOAD_DIR: process.env.UPLOAD_DIR
    ? path.resolve(ROOT_DIR, process.env.UPLOAD_DIR)
    : path.resolve(WRITABLE_BASE, 'storage', 'evidence'),
  MAX_AUDIO_SIZE_MB: Number(process.env.MAX_AUDIO_SIZE_MB) || 25,

  ML_SERVICE_URL: (process.env.ML_SERVICE_URL || '').replace(/\/+$/, ''),
  ML_SERVICE_API_KEY: process.env.ML_SERVICE_API_KEY || '',
  ML_SERVICE_TIMEOUT_MS: Number(process.env.ML_SERVICE_TIMEOUT_MS) || 8000,
  ML_WEBHOOK_SECRET: process.env.ML_WEBHOOK_SECRET || 'vg_dev_ml_webhook_secret_2026',

  RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  RATE_LIMIT_MAX: Number(process.env.RATE_LIMIT_MAX) || 500,
  AUTH_RATE_LIMIT_MAX: Number(process.env.AUTH_RATE_LIMIT_MAX) || 60,

  RISK_HOLD_THRESHOLD: Number(process.env.RISK_HOLD_THRESHOLD) || 60,
  RISK_BLOCK_THRESHOLD: Number(process.env.RISK_BLOCK_THRESHOLD) || 80,
};

if (env.IS_PROD) {
  if (
    env.JWT_ACCESS_SECRET.includes('fallback') ||
    env.JWT_REFRESH_SECRET.includes('fallback') ||
    env.JWT_ACCESS_SECRET.includes('change_me') ||
    env.JWT_REFRESH_SECRET.includes('change_me')
  ) {
    console.warn(
      '[SECURITY WARNING] Using default JWT secrets in production. Set strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET env vars.'
    );
  }
}
