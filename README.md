# EchoTrace

Enterprise voice fraud intelligence and prevention platform — **full-stack monorepo** combining a React + TypeScript frontend (`src/`) with a Node.js 22 + Express + WebSocket + SQLite/PostgreSQL backend (`backend/`).

> **Live Frontend:** https://echotrace-mu.vercel.app

## Architecture

```text
EchoTrace/
├── src/                  # React 19 + TypeScript + Tailwind CSS v4 + Vite frontend
│   ├── components/       # UI primitives, brand logo, pulse canvas, landing, auth, profile
│   ├── constants/        # Routes & workspace navigation config
│   ├── data/             # Synthetic fallback datasets for offline/demo mode
│   ├── hooks/            # Auth (Live API + Demo fallback), Theme, Toast, ReducedMotion
│   ├── layouts/          # Collapsible AppLayout shell & global search (Ctrl+K / ⌘K)
│   ├── lib/              # Typed API client (api.ts) & utility helpers
│   ├── pages/            # Landing, Auth, Overview, Voice Analysis, Live Protection,
│   │                     # Identity Verification, Risk Assessment, Evidence Vault,
│   │                     # Incident Reports, Cyber Cell Ops, Emergency (1930), Settings
│   └── types/            # TypeScript interfaces
├── backend/              # Node.js 22 + Express + WebSocket + SQLite (Postgres-ready) API
│   ├── database/         # PostgreSQL production schema (postgres_schema.sql)
│   ├── scripts/          # seed.js, verify-backend.js (9 E2E tests), test-realtime.js
│   ├── src/config/       # Environment config & built-in node:sqlite database setup
│   ├── src/docs/         # OpenAPI 3 / Swagger UI specification (/api-docs)
│   ├── src/middleware/   # Auth JWT guard, RBAC, rate limiter, upload, error handler
│   ├── src/routes/       # Auth + OTP reset, Users, Analysis, Family, Payments,
│   │                     # Evidence, Incidents, Cyber Cell, ML, Health
│   └── src/services/     # Risk engine, NLP flags, case linker, evidence integrity, WS hub
├── vercel.json           # SPA rewrites (excludes /api/* and /assets/*)
└── .env.example          # Frontend API base URL configuration template
```

## Key Features

### Frontend
- **Theme System**: Defaults to **Obsidian Dark** with a plain borderless toggle to a soft, low-glare **Catppuccin Latte** light theme.
- **Public Landing Page (`/`)**: Moving HTML5 Canvas acoustic pulse oscilloscope, platform architecture, threat coverage, verification pipeline, and security posture.
- **Authentication (`/login`, `/signup`)**: Split-layout forms, password strength meter, inline hex-scramble sign-in transition, and an **embedded inline 6-digit Forgot Password OTP recovery flow** wired to the backend API (no native browser `alert()`).
- **Security Workspace**:
  - **Overview Dashboard (`/app/overview`)**: Essential KPIs, Recharts Risk Activity Timeline & Threat Distribution, Recent Voice Analyses, Security Alerts, and `(i)` InfoTips.
  - **Voice Analysis (`/app/voice-analysis`)**: Upload zone, sample recordings, moving pulse playback scrubber, simulated multi-stage inspection, probabilistic results, and integrity checks.
  - **Live Protection (`/app/live-protection`)**: Real-time monitoring simulation toggle, timer, pulse waveform, persuasion meters, and phrase detection feed.
  - **Identity Verification (`/app/identity-verification`)**: Trusted contacts directory, add contact modal, 3-step out-of-band verification workflow, and history log.
  - **Risk Assessment (`/app/risk-assessment`)**: Pre-payment risk scoring calculator with warning signals and recommended verification steps.
  - **Evidence Vault (`/app/evidence-vault`)**: Search, integrity filter, sorting, pagination, empty state, and slide-over details drawer.
  - **Incident Reports (`/app/incident-reports`)**: Status-tabbed register, pagination, details drawer, removal confirmation, and guided 3-step dossier wizard.
  - **Cyber Cell Ops (`/app/cyber-cell`)**: Role-based investigation view with interactive SVG case relationship network diagram and investigation timeline.
  - **Emergency Support (`/app/emergency-support`)**: Prominent **1930** helpline, `https://cybercrime.gov.in` link, interactive preparation checklist, and evidence preservation guidance.
- **Responsive Design**: Full desktop, tablet, and mobile support (collapsible sidebar/drawer, safe-margin popovers, bottom-docked mobile InfoTips, touch-friendly controls).

### Backend (`backend/`)
- **REST API** (`/api/v1`) with **Swagger / OpenAPI UI** at `/api-docs`
- **JWT Auth + Refresh Token Rotation** + **Single 6-digit OTP Forgot Password Reset**
- **WebSockets**: `/ws/live` (live session updates) and `/ws/cyber-cell` (officer alerts)
- **Built-in SQLite (`node:sqlite`)** for zero-setup local dev + `database/postgres_schema.sql` for PostgreSQL production
- **SHA-256 Evidence Integrity Chain**, **Pre-Payment Risk Engine**, **Case Link Graph**, **1930 Dossier Generator**, and **ML Evaluation Registry** with heuristic fallback
- **Seamless Frontend Fallback**: The frontend automatically detects whether the backend is reachable (`Live API` vs `Demo Mode` indicator in the topbar), so static Vercel deployments stay 100% functional until `VITE_API_BASE_URL` is configured.

## Running Locally (Full Stack)

### 1. Start the Backend (Terminal 1)
```bash
cd backend
npm install
npm run seed       # Inserts demo users, family contacts, scans & fraud clusters
npm run dev        # Runs on http://localhost:5000
```

Or run backend end-to-end verification tests (all 9 pass):
```bash
npm run backend:verify
```

### 2. Start the Frontend (Terminal 2)
```bash
npm install
npm run dev        # Runs on http://localhost:5173
```

When both run locally, the frontend automatically connects to `http://localhost:5000/api/v1` (or set `VITE_API_BASE_URL` in `.env.local`).

### Backend Demo Accounts (after `npm run seed`)
| Role | Email | Password |
| --- | --- | --- |
| Citizen | `aarav@voiceguard.demo` | `Demo@12345` |
| Citizen 2 | `priya@voiceguard.demo` | `Demo@12345` |
| Cyber Cell Officer | `officer@voiceguard.demo` | `Officer@12345` |
| Admin | `admin@voiceguard.demo` | `Officer@12345` |

### Key Backend Endpoints
| Area | URL / Endpoint |
| --- | --- |
| Health Check | `GET /api/v1/health` |
| Swagger Docs | `GET /api-docs` |
| Auth & OTP Reset | `POST /api/v1/auth/register`, `/login`, `/refresh`, `/logout`, `/forgot-password`, `/verify-reset-otp`, `/reset-password` |
| Profile | `GET / PATCH /api/v1/users/profile` |
| Voice Analysis | `POST /api/v1/analysis/upload`, `/sessions/start`, `/sessions/:id/chunk`, `/sessions/:id/end` |
| Family Verification | `GET / POST /api/v1/family`, `POST /api/v1/family/:id/verify`, `/challenge/otp` |
| Pre-Payment Risk | `POST /api/v1/payments/assess`, `GET /api/v1/payments/watchlist-check` |
| Evidence & Incidents | `GET / POST /api/v1/incidents`, `GET /api/v1/incidents/:id/1930-dossier`, `GET /api/v1/evidence/incident/:id/verify` |
| Cyber Cell Ops | `GET /api/v1/cyber-cell/dashboard/overview`, `/graph/links`, `/clusters`, `/incidents` |
| WebSockets | `ws://localhost:5000/ws/live`, `ws://localhost:5000/ws/cyber-cell` |

## Deployment

### Frontend (Vercel)
- Connected to `https://github.com/YugNanda/EchoTrace` (`main` → **https://echotrace-mu.vercel.app**)
- Build command: `npm run build` · Output directory: `dist`
- Configured with `vercel.json` SPA rewrites (excludes `/api/*` and `/assets/*`).

### Backend (Node.js 22 Host)
Because the backend uses persistent **WebSockets** and **SQLite / PostgreSQL**, deploy the `backend/` folder to a Node.js 22 host (Render, Railway, Fly.io, or Docker using `backend/Dockerfile` / `backend/docker-compose.yml`):
1. Set environment variables from `backend/.env.example` (rotate `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`).
2. Ensure `CORS_ORIGINS` includes `https://echotrace-mu.vercel.app`.
3. In **Vercel Project Settings → Environment Variables**, set:
   ```text
   VITE_API_BASE_URL=https://<your-backend-host>/api/v1
   ```
4. Trigger a redeploy on Vercel — the topbar switches automatically from **Demo Mode** to **Live API**.
