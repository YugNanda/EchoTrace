# EchoTrace Risk Intelligence Platform

Full-stack **Voice Fraud & Risk Intelligence Dashboard** combining a React + TypeScript frontend with a **Python FastAPI + NLP + NetworkX + MongoDB** backend.

## Core Deliverables Implemented

1. **Suspicious Conversation Risk Engine (NLP)** — `/app/live-protection` & `POST /api/conversation/analyze`
   - Detects English and **Hinglish / Roman Hindi** manipulation patterns across 8 categories: urgent money requests, threats/digital arrest/authority coercion, emotional manipulation, secrecy/isolation, OTP/PIN/remote-access theft, identity impersonation, and mule-account excuses.
   - Returns exact character offsets for **inline color-coded transcript highlighting**, extracted entities (`₹` amounts, UPI IDs, phone numbers, bank accounts, IFSC codes, URLs), composite risk score (`0–100`), and one-click forwarding to Pre-Payment Check or Evidence Vault.
2. **Pre-Payment Transaction Risk Assessment** — `/app/risk-assessment` & `POST /api/risk/assess`
   - Scores transactions (`0–100`) with decision output (`ALLOW` / `WARN` / `HOLD` / `BLOCK`), factor breakdown, and live **Cyber Cell Watchlist** cross-checks for Payee UPI ID, Phone, and Bank Account.
   - Callback verification adjusts risk only when no confirmed watchlist hit is present.
3. **Evidence Vault & Incident Report Generation** — `/app/evidence-vault`, `/app/incident-reports`
   - Direct file uploads sealed with genuine **SHA-256 digests** (`POST /api/evidence/upload`) and path-traversal protection.
   - Guided 3-step incident dossier wizard that extracts MO tags via NLP, updates the watchlist, links correlated incidents via NetworkX, and exports downloadable **HTML/PDF** (XSS-escaped) and **JSON** (SHA-256 integrity-sealed) incident dossiers.
4. **Cyber Cell Operations Dashboard (NetworkX)** — `/app/cyber-cell`
   - Builds a real **NetworkX** graph connecting reported cases through shared phone numbers, mule UPI IDs, bank accounts, evidence artifacts, and modus-operandi tags.
   - Detects **fraud rings** (connected components), ranks **hub indicators** (degree & betweenness centrality), computes pairwise similarity (`Jaccard + Cosine` n-gram script overlap + shared indicators + temporal proximity), and manages the live watchlist.

## Tech Stack

- **Backend**: Python 3.12, FastAPI, Pydantic v2, NetworkX, PyMongo (`mongodb` when `MONGODB_URI` is set, with zero-setup atomic JSON persistence fallback)
- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Recharts, Framer Motion, Lucide Icons

## Quick Start

### One-command launch (Windows PowerShell)
```powershell
.\start-dev.ps1
```

### Manual launch

**1. Start FastAPI Risk Intelligence Backend (`http://127.0.0.1:8000`)**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`

**Optional MongoDB Configuration**
```powershell
$env:MONGODB_URI = "mongodb://localhost:27017"
$env:MONGODB_DB = "echotrace_risk_intel"
```
If `MONGODB_URI` is omitted or unreachable, the API automatically persists data to `backend/app/data/echotrace_store.json` with zero setup errors.

**2. Start React Frontend (`http://localhost:5173`)**
```powershell
npm install
npm run dev
```

## Running Tests & Production Build

```powershell
# Backend automated API, NLP, watchlist, upload, XSS & NetworkX tests
.\backend\.venv\Scripts\python.exe -m unittest backend\tests\test_api.py -v

# Frontend TypeScript check & production build
npm run build
```

## Project Layout

```
backend/
├── app/
│   ├── config.py             # Environment, thresholds & paths
│   ├── db.py                 # MongoDB (PyMongo) + persistent JSON repository & seed data
│   ├── nlp_engine.py         # English + Hinglish NLP pattern, span & entity engine
│   ├── risk_engine.py        # Pre-payment transaction risk & watchlist scorer
│   ├── graph_engine.py       # NetworkX correlation, centrality & fraud ring detection
│   ├── evidence_service.py   # SHA-256 hashing, safe uploads, HTML/JSON dossier generator
│   ├── schemas.py            # Pydantic v2 API schemas
│   └── main.py               # FastAPI routes, CORS, global error handling
├── tests/test_api.py         # End-to-end automated backend test suite
├── requirements.txt
└── src/                      # Separate Node.js backend preserved untouched

src/
├── lib/api.ts                # Typed FastAPI client with timeouts & error handling
├── types/riskIntel.ts        # Shared TypeScript interfaces for API payloads
├── components/ui/
│   └── BackendStatusBanner.tsx
└── pages/app/
    ├── OverviewPage.tsx          # Live KPIs & threat distribution
    ├── LiveProtectionPage.tsx    # Conversation Risk Engine (NLP) + live monitor demo
    ├── RiskAssessmentPage.tsx    # Pre-payment risk score + watchlist check
    ├── EvidenceVaultPage.tsx     # SHA-256 upload vault + downloads
    ├── IncidentReportsPage.tsx   # Guided wizard + HTML/JSON dossier export
    └── CyberCellPage.tsx         # NetworkX correlation graph, fraud rings & watchlist
```
