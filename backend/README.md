# VoiceGuard AI – Backend API

Production-grade Node.js 22 + Express + WebSocket + SQLite (PostgreSQL-ready) backend for **VoiceGuard AI: Real-Time Voice Cloning Fraud Detection & Prevention System**.

> For a simple, shareable explanation for teammates building **Frontend UI**, **AI/ML**, and **Risk Intelligence / Cyber Cell Dashboard**, see [`VOICEGUARD_BACKEND_TEAM_GUIDE.txt`](./VOICEGUARD_BACKEND_TEAM_GUIDE.txt).

## Quick Start

```bash
npm install
npm run seed      # Inserts demo users, family contacts, scans, fraud rings & ML metrics
npm run dev       # Starts server on http://localhost:5000 (auto-reloads)
```

Verify everything end-to-end:

```bash
npm run verify
```

## Key URLs

| Resource | URL |
| --- | --- |
| API Base | `http://localhost:5000/api/v1` |
| Interactive Swagger Docs | `http://localhost:5000/api-docs` |
| OpenAPI JSON Spec | `http://localhost:5000/api-docs.json` |
| Live Session WebSocket | `ws://localhost:5000/ws/live?sessionId=<id>&token=<jwt>` |
| Cyber Cell Alerts WebSocket | `ws://localhost:5000/ws/cyber-cell?token=<officer_jwt>` |

## Demo Accounts (after `npm run seed`)

- **Citizen:** `aarav@voiceguard.demo` / `Demo@12345`
- **Citizen 2:** `priya@voiceguard.demo` / `Demo@12345`
- **Cyber Cell Officer:** `officer@voiceguard.demo` / `Officer@12345`
- **Admin:** `admin@voiceguard.demo` / `Officer@12345`

## Docker Deployment

```bash
docker compose up --build                    # SQLite mode (zero setup)
docker compose --profile postgres up --build # Includes PostgreSQL 16 + auto-schema
```
