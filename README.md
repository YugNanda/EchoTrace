# EchoTrace

Enterprise voice fraud intelligence and prevention platform — **full-stack monorepo** combining:
- **React 19 + TypeScript + Tailwind CSS v4 Frontend (`src/`)**
- **FastAPI + NLP + NetworkX + MongoDB Risk Intelligence Backend (`backend/app/`)** — Conversation Risk Engine, Pre-Payment Risk Scoring, SHA-256 Evidence Vault, Incident Dossiers & Cyber Cell Correlation Graph
- **Node.js 22 + Express + WebSocket + SQLite/PostgreSQL Backend (`backend/src/`)** — Auth, OTP Password Reset, WebSockets & Core API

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
│   ├── lib/
│   │   ├── api.ts        # Node.js / Express backend client (:5000/api/v1)
│   │   └── riskApi.ts    # FastAPI Risk Intelligence client (:8000/api via Vite proxy)
│   ├── pages/            # Landing, Auth, Overview, Voice Analysis, Conversation Risk (NLP),
│   │                     # Identity Verification, Risk Assessment, Evidence Vault,
│   │                     # Incident Reports, Cyber Cell Ops, Emergency (1930), Settings
│   └── types/            # TypeScript interfaces
├── backend/
│   ├── app/              # Python FastAPI Risk Intelligence Engine (NLP, NetworkX, MongoDB)
│   │   ├── config.py
│   │   ├── db.py         # PyMongo (MongoDB) with zero-setup persistent JSON fallback
│   │   ├── nlp_engine.py # English + Hinglish fraud pattern & entity extraction
│   │   ├── risk_engine.py# Pre-payment risk scoring & watchlist cross-check
│   │   ├── graph_engine.py # NetworkX correlation, centrality & fraud ring detection
│   │   ├── evidence_service.py # SHA-256 file vault & HTML/JSON dossier generator
│   │   ├── schemas.py
│   │   └── main.py
│   ├── tests/test_api.py # Automated FastAPI unit/integration tests (9 tests)
│   ├── requirements.txt
│   └── src/              # Node.js 22 + Express + WebSocket + SQLite/Postgres backend
├── start-dev.ps1         # One-command launcher for FastAPI (:8000) + Vite (:5173)
├── vercel.json           # SPA rewrites (excludes /api/* and /assets/*)
└── .env.example          # Frontend API base URL configuration template
```

## Risk Intelligence Modules (FastAPI + NLP + NetworkX + MongoDB)

1. **Suspicious Conversation Risk Engine** (`/app/live-protection` · `POST /api/conversation/analyze`): Detects English & Hinglish cues across 8 categories (urgent money requests, digital arrest/threats, emotional manipulation, secrecy/isolation, OTP/PIN theft, impersonation, mule accounts) with inline phrase highlighting and entity extraction (`₹`, UPI IDs, phones, bank accounts, IFSC, URLs).
2. **Pre-Payment Risk Assessment** (`/app/risk-assessment` · `POST /api/risk/assess`): Computes `0–100` score with `ALLOW` / `WARN` / `HOLD` / `BLOCK` decisions, factor breakdown, and live **Cyber Cell Watchlist** matching (callback verification never overrides a confirmed watchlist hit).
3. **Evidence Vault & Incident Dossiers** (`/app/evidence-vault`, `/app/incident-reports`): Genuine **SHA-256** file uploads (`POST /api/evidence/upload`), 3-step guided dossier wizard, auto-linking via NetworkX, and downloadable **HTML/PDF** (XSS-escaped) and **JSON** (SHA-256 sealed) incident dossiers.
4. **Cyber Cell Ops Dashboard** (`/app/cyber-cell` · `GET /api/cyber-cell/network`): Live **NetworkX** correlation graph connecting cases via shared phones, UPI IDs, bank accounts, evidence, and MO tags; detects connected-component **fraud rings**, ranks **hub indicators** by centrality, and manages the live watchlist.

## Quick Start

### Option A: One-command Risk Intelligence launch (Windows PowerShell)
```powershell
.\start-dev.ps1
```

### Option B: Manual launch

**1. FastAPI Risk Intelligence Backend (`http://127.0.0.1:8000`)**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Swagger Docs: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`
- **Optional MongoDB:** Set `MONGODB_URI` (and optionally `MONGODB_DB`) in your environment. If omitted or unreachable, the backend persists automatically to `backend/app/data/echotrace_store.json` with zero setup errors.

**2. Node.js Auth & WebSocket Backend (optional, `http://localhost:5000`)**
```bash
cd backend
npm install
npm run seed
npm run dev
```

**3. React Frontend (`http://localhost:5173`)**
```bash
npm install
npm run dev
```

## Verification & Tests

```bash
# Risk Intelligence FastAPI tests (9 tests)
backend/.venv/Scripts/python.exe -m unittest backend/tests/test_api.py -v

# Node.js backend verification tests (9 tests)
npm run backend:verify

# Frontend TypeScript check & production build
npm run build
```

## Environment Variables

- `VITE_API_BASE_URL`: Node.js Express API URL (defaults to `http://localhost:5000/api/v1` locally).
- `VITE_RISK_API_BASE_URL`: FastAPI Risk Intelligence API URL (defaults to `/api`, proxied to `http://127.0.0.1:8000` by Vite in dev).
- `MONGODB_URI` / `MONGODB_DB`: Optional MongoDB connection for FastAPI backend.

## Deployment

- **Frontend (Vercel)**: Build `npm run build`, output `dist`, configured via `vercel.json`.
- **Node.js Backend**: Deploy `backend/` (`backend/Dockerfile` / `backend/docker-compose.yml`) and configure `VITE_API_BASE_URL` on Vercel.
- **FastAPI Risk Intelligence Backend**: Deploy `backend/app/` (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) and configure `VITE_RISK_API_BASE_URL` on Vercel.
