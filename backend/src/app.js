import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';
import { openApiSpec } from './docs/openapi.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  // Security headers (relaxed CSP only for Swagger UI assets)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // CORS
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true); // curl / Postman / mobile apps
        if (env.CORS_ORIGINS.includes('*') || env.CORS_ORIGINS.includes(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(requestLogger);

  // Rate limiting on API routes
  app.use(env.API_PREFIX, apiLimiter);

  // Welcome landing route
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      name: 'VoiceGuard AI Backend API',
      version: '1.0.0',
      description: 'Real-Time Voice Cloning Fraud Detection & Prevention System',
      docsUrl: '/api-docs',
      openApiJsonUrl: '/api-docs.json',
      authDemoUrl: '/auth-demo',
      apiBaseUrl: env.API_PREFIX,
      websockets: ['/ws/live?sessionId=<id>&token=<jwt>', '/ws/cyber-cell?token=<officer_jwt>'],
    });
  });

  // Professional JWT & Forgot-Password Single 6-Digit OTP Toast Demo (no browser alert() popup)
  app.get('/auth-demo', (_req, res) => {
    res.sendFile(path.join(env.ROOT_DIR, 'public', 'auth-demo.html'));
  });

  // Swagger / OpenAPI Interactive Docs
  app.get('/api-docs.json', (_req, res) => res.json(openApiSpec));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: 'VoiceGuard AI API Docs' }));

  // Main API router
  app.use(env.API_PREFIX, apiRoutes);

  // 404 & global error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
