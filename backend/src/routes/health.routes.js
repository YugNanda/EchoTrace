import { Router } from 'express';
import { getDb } from '../config/db.js';
import { checkMlServiceHealth } from '../services/mlAdapter.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'VoiceGuard AI Backend API',
    version: '1.0.0',
    status: 'OK',
    environment: env.NODE_ENV,
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

router.get('/ready', (_req, res) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) AS users FROM users').get();
    res.json({
      success: true,
      ready: true,
      database: 'sqlite',
      usersCount: row.users,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      ready: false,
      error: err.message,
    });
  }
});

router.get('/ml-status', async (_req, res) => {
  const status = await checkMlServiceHealth();
  res.json({
    success: true,
    data: status,
  });
});

export default router;
