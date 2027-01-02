import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDb, getDb } from './config/db.js';
import { attachWebSocketServer } from './services/wsHub.js';
import { logger } from './utils/logger.js';

// Initialize DB & upload directories before accepting requests
getDb();

const app = createApp();
const server = http.createServer(app);
attachWebSocketServer(server);

if (!env.IS_SERVERLESS) {
  server.listen(env.PORT, env.HOST, () => {
    logger.info('VoiceGuard AI Backend started', {
      url: `http://localhost:${env.PORT}`,
      apiBase: `http://localhost:${env.PORT}${env.API_PREFIX}`,
      swaggerDocs: `http://localhost:${env.PORT}/api-docs`,
      wsLive: `ws://localhost:${env.PORT}/ws/live`,
      wsCyberCell: `ws://localhost:${env.PORT}/ws/cyber-cell`,
      env: env.NODE_ENV,
      mlMode: env.ML_SERVICE_URL ? `connected (${env.ML_SERVICE_URL})` : 'local_heuristic_fallback',
    });
  });

  const shutdown = (signal) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default server;
