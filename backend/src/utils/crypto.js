import crypto from 'node:crypto';
import fs from 'node:fs';

export function newId(prefix = 'vg') {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function sha256Text(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function sha256File(filePath) {
  const buffer = fs.readFileSync(filePath);
  return sha256Buffer(buffer);
}

export function generateOtp6() {
  return String(crypto.randomInt(100000, 999999));
}

export function generateCaseNumber() {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `VG-${y}${m}${day}-${rand}`;
}

export function generateNcrpReference() {
  const year = new Date().getUTCFullYear();
  const digits = String(crypto.randomInt(100000000, 999999999));
  return `NCRP-${year}-${digits}`;
}

export function normalizePhone(phone) {
  if (!phone) return null;
  const cleaned = String(phone).replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  // Normalize 10-digit Indian numbers to +91XXXXXXXXXX
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return cleaned.startsWith('+') ? cleaned : `+${digits}`;
}

export function normalizeUpi(upi) {
  if (!upi) return null;
  return String(upi).trim().toLowerCase() || null;
}

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
