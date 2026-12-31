export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'VoiceGuard AI Backend API',
    version: '1.0.0',
    description:
      'Real-Time Voice Cloning Fraud Detection & Prevention System API. Covers authentication, voice/live audio scanning, English/Hinglish fraud pattern detection, family identity verification, pre-payment risk assessment, tamper-evident evidence vault, 1930/NCRP dossier export, Cyber Cell case linking dashboard, and AI/ML model evaluation registry.',
  },
  servers: [
    { url: 'http://localhost:5000/api/v1', description: 'Local Development Server' },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Server readiness & ML connection status' },
    { name: 'Auth', description: 'Register, login, refresh token, logout' },
    { name: 'Users', description: 'Profile, safe limits, and personal stats' },
    { name: 'Voice Analysis', description: 'Audio upload, transcript scan, live streaming chunks, ML webhook' },
    { name: 'Family Verification', description: 'Trusted contacts, safe words, challenge Q&A, callback OTP' },
    { name: 'Pre-Payment Risk', description: 'Assess payment risk BEFORE transfer & watchlist lookup' },
    { name: 'Evidence Vault', description: 'Tamper-evident SHA-256 hash-chained evidence artifacts' },
    { name: 'Incidents & 1930', description: 'Incident reporting & 1930 / cybercrime.gov.in dossiers' },
    { name: 'Cyber Cell Dashboard', description: 'RBAC KPIs, triage queue, fraud ring graph, watchlist, audit logs' },
    { name: 'AI/ML Evaluation', description: 'Model version evaluation metrics & active model tracking' },
  ],
  paths: {
    '/health': {
      get: { tags: ['Health'], summary: 'Health check', responses: { 200: { description: 'Server healthy' } } },
    },
    '/health/ready': {
      get: { tags: ['Health'], summary: 'Database readiness check', responses: { 200: { description: 'DB ready' } } },
    },
    '/health/ml-status': {
      get: { tags: ['Health'], summary: 'Check AI/ML microservice connection status', responses: { 200: { description: 'ML status' } } },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register new user or Cyber Cell officer',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['fullName', 'email', 'password'],
                properties: {
                  fullName: { type: 'string', example: 'Aarav Sharma' },
                  email: { type: 'string', example: 'aarav@example.com' },
                  phone: { type: 'string', example: '+919876543210' },
                  password: { type: 'string', example: 'StrongPass123!' },
                  role: { type: 'string', enum: ['USER', 'FAMILY_CONTACT', 'CYBER_CELL_OFFICER'], default: 'USER' },
                  city: { type: 'string', example: 'Mumbai' },
                  state: { type: 'string', example: 'Maharashtra' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Created with JWT tokens' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login and obtain JWT access + refresh tokens',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'aarav@voiceguard.demo' },
                  password: { type: 'string', example: 'Demo@12345' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Authenticated' } },
      },
    },
    '/auth/refresh': {
      post: { tags: ['Auth'], summary: 'Rotate refresh token for new access token', responses: { 200: { description: 'New token pair' } } },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke refresh token(s)', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Logged out' } } },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: 'Get authenticated user info', security: [{ BearerAuth: [] }], responses: { 200: { description: 'User profile' } } },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Issue a single 6-digit password reset OTP (invalidates previous OTP)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: {
                  email: { type: 'string', example: 'aarav@voiceguard.demo' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Single 6-digit OTP issued (devOtp returned in dev mode for toast notification)' } },
      },
    },
    '/auth/verify-reset-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Verify the single 6-digit password reset OTP (max 5 attempts)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'otp'],
                properties: {
                  email: { type: 'string', example: 'aarav@voiceguard.demo' },
                  otp: { type: 'string', example: '482913' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'OTP verified' }, 400: { description: 'Invalid OTP' }, 429: { description: 'Too many attempts' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password with single-use 6-digit OTP and revoke all existing JWT refresh sessions',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'otp', 'newPassword'],
                properties: {
                  email: { type: 'string', example: 'aarav@voiceguard.demo' },
                  otp: { type: 'string', example: '482913' },
                  newPassword: { type: 'string', example: 'NewStrong@2026' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Password reset & old sessions revoked' } },
      },
    },
    '/users/profile': {
      get: { tags: ['Users'], summary: 'Get profile + protection stats', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Profile' } } },
      patch: { tags: ['Users'], summary: 'Update profile or daily safe payment limit', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/analysis/upload': {
      post: {
        tags: ['Voice Analysis'],
        summary: 'Upload suspicious voice recording for clone + manipulation analysis',
        security: [{ BearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['audio'],
                properties: {
                  audio: { type: 'string', format: 'binary' },
                  callerPhone: { type: 'string' },
                  claimedIdentity: { type: 'string' },
                  transcript: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Analysis session result' } },
      },
    },
    '/analysis/transcript': {
      post: {
        tags: ['Voice Analysis'],
        summary: 'Analyze suspicious conversation transcript directly (English + Hinglish)',
        security: [{ BearerAuth: [] }],
        responses: { 201: { description: 'Transcript risk report' } },
      },
    },
    '/analysis/sessions/start': {
      post: { tags: ['Voice Analysis'], summary: 'Start a live call analysis session (returns WebSocket URL)', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Session started' } } },
    },
    '/analysis/sessions/{sessionId}/chunk': {
      post: { tags: ['Voice Analysis'], summary: 'Stream a live audio/transcript chunk into active session', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Chunk scored & broadcast over WS' } } },
    },
    '/analysis/sessions/{sessionId}/end': {
      post: { tags: ['Voice Analysis'], summary: 'Close a live session', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Session ended' } } },
    },
    '/analysis/sessions': {
      get: { tags: ['Voice Analysis'], summary: 'List user analysis sessions', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Session list' } } },
    },
    '/analysis/sessions/{sessionId}': {
      get: { tags: ['Voice Analysis'], summary: 'Get session details + chunks', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Session detail' } } },
    },
    '/analysis/ml-webhook': {
      post: { tags: ['Voice Analysis'], summary: 'Async callback webhook for AI/ML team (X-ML-Webhook-Secret)', responses: { 200: { description: 'Updated session with ML result' } } },
    },
    '/family': {
      get: { tags: ['Family Verification'], summary: 'List trusted family contacts', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Contacts list' } } },
      post: { tags: ['Family Verification'], summary: 'Add trusted family contact with safe word & challenge Q&A', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Contact created' } } },
    },
    '/family/{id}/verify': {
      post: { tags: ['Family Verification'], summary: 'Verify caller identity using safe word or challenge answer', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Verified' }, 403: { description: 'Mismatch alert' } } },
    },
    '/family/{id}/challenge/otp': {
      post: { tags: ['Family Verification'], summary: 'Generate out-of-band callback OTP challenge', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Challenge created' } } },
    },
    '/family/{id}/challenge/confirm': {
      post: { tags: ['Family Verification'], summary: 'Confirm callback OTP code', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Verified' } } },
    },
    '/payments/assess': {
      post: { tags: ['Pre-Payment Risk'], summary: 'Evaluate fraud risk BEFORE sending money (ALLOW/WARN/HOLD/BLOCK)', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Risk assessment decision' } } },
    },
    '/payments/watchlist-check': {
      get: { tags: ['Pre-Payment Risk'], summary: 'Check phone, UPI ID, or bank account against fraud watchlist', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Watchlist result' } } },
    },
    '/payments/assessments': {
      get: { tags: ['Pre-Payment Risk'], summary: 'List payment risk history', security: [{ BearerAuth: [] }], responses: { 200: { description: 'History' } } },
    },
    '/evidence/incident/{incidentId}': {
      get: { tags: ['Evidence Vault'], summary: 'List evidence items for incident', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Evidence items' } } },
      post: { tags: ['Evidence Vault'], summary: 'Attach new tamper-evident file or metadata evidence', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Evidence sealed' } } },
    },
    '/evidence/incident/{incidentId}/verify': {
      get: { tags: ['Evidence Vault'], summary: 'Verify cryptographic SHA-256 hash chain integrity', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Integrity report' } } },
    },
    '/incidents': {
      get: { tags: ['Incidents & 1930'], summary: 'List incidents (scope=all for officers)', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Incidents list' } } },
      post: { tags: ['Incidents & 1930'], summary: 'File fraud incident (auto-links cases & updates watchlist)', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Incident created' } } },
    },
    '/incidents/{id}/1930-dossier': {
      get: { tags: ['Incidents & 1930'], summary: 'Export 1930 / cybercrime.gov.in dossier (?format=json|text)', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Dossier generated' } } },
    },
    '/incidents/{id}/escalate-1930': {
      post: { tags: ['Incidents & 1930'], summary: 'Escalate incident to 1930 / NCRP and seal snapshot', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Escalated' } } },
    },
    '/cyber-cell/dashboard/overview': {
      get: { tags: ['Cyber Cell Dashboard'], summary: 'Dashboard KPIs, city hotspots, top tactics & watchlist (OFFICER/ADMIN)', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Overview metrics' } } },
    },
    '/cyber-cell/incidents': {
      get: { tags: ['Cyber Cell Dashboard'], summary: 'Filterable officer incident queue', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Incident queue' } } },
    },
    '/cyber-cell/incidents/{id}': {
      patch: { tags: ['Cyber Cell Dashboard'], summary: 'Update incident triage status, severity, or assignment', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Updated' } } },
    },
    '/cyber-cell/incidents/{id}/notes': {
      post: { tags: ['Cyber Cell Dashboard'], summary: 'Add investigation note', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Note added' } } },
    },
    '/cyber-cell/graph/links': {
      get: { tags: ['Cyber Cell Dashboard'], summary: 'Graph nodes + edges of linked similar cases', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Link graph' } } },
    },
    '/cyber-cell/clusters': {
      get: { tags: ['Cyber Cell Dashboard'], summary: 'Detected fraud rings / clustered incidents', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Fraud rings' } } },
    },
    '/cyber-cell/graph/rebuild': {
      post: { tags: ['Cyber Cell Dashboard'], summary: 'Re-run full case correlation engine', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Rebuild summary' } } },
    },
    '/cyber-cell/watchlist': {
      get: { tags: ['Cyber Cell Dashboard'], summary: 'View fraud watchlist', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Watchlist' } } },
      post: { tags: ['Cyber Cell Dashboard'], summary: 'Add indicator to watchlist', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Added' } } },
    },
    '/cyber-cell/audit-logs': {
      get: { tags: ['Cyber Cell Dashboard'], summary: 'View immutable audit logs', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Audit logs' } } },
    },
    '/ml/status': {
      get: { tags: ['AI/ML Evaluation'], summary: 'AI/ML integration contract & live connection status', responses: { 200: { description: 'ML status' } } },
    },
    '/ml/evaluations': {
      get: { tags: ['AI/ML Evaluation'], summary: 'List AI/ML model evaluation runs (EER, F1, ROC-AUC, latency)', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Evaluations list' } } },
      post: { tags: ['AI/ML Evaluation'], summary: 'Log new model evaluation metrics', security: [{ BearerAuth: [] }], responses: { 201: { description: 'Evaluation saved' } } },
    },
    '/ml/evaluations/{id}/activate': {
      patch: { tags: ['AI/ML Evaluation'], summary: 'Mark model version as active production model', security: [{ BearerAuth: [] }], responses: { 200: { description: 'Activated' } } },
    },
  },
};
