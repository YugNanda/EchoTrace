import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { newId } from '../utils/crypto.js';
import { ApiError } from './errorHandler.js';

fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set([
  '.wav', '.mp3', '.ogg', '.opus', '.m4a', '.aac', '.webm', '.flac', '.mp4',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
    cb(null, env.UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.wav';
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    cb(null, `${newId('audio')}${safeExt}`);
  },
});

function audioFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isAudioMime = (file.mimetype || '').startsWith('audio/') || file.mimetype === 'application/octet-stream' || file.mimetype === 'video/webm';
  if (ALLOWED_EXTENSIONS.has(ext) || isAudioMime) {
    return cb(null, true);
  }
  cb(new ApiError(400, `Unsupported audio format: ${file.mimetype || ext}. Allowed: WAV, MP3, OGG, M4A, AAC, WEBM, FLAC.`, 'UNSUPPORTED_MEDIA'));
}

export const uploadAudio = multer({
  storage,
  fileFilter: audioFileFilter,
  limits: {
    fileSize: env.MAX_AUDIO_SIZE_MB * 1024 * 1024,
  },
});

export const uploadEvidenceFile = multer({
  storage,
  limits: {
    fileSize: env.MAX_AUDIO_SIZE_MB * 1024 * 1024,
  },
});
