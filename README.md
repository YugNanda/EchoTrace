# EchoTrace

Enterprise voice fraud intelligence and prevention platform — **frontend prototype** built with React, TypeScript, Tailwind CSS v4, React Router, Recharts, Anime.js, and Framer Motion.

> **Disclaimer:** This repository contains a **frontend-only demonstration** using synthetic mock data. It does not implement backend services, live microphone streaming, AI voice inference, real authentication, database storage, or government portal submission.

## Features Implemented

### Phase 1 — Brand Experience & Authentication
- **Landing Page (`/`)**: Hero with moving acoustic pulse canvas oscilloscope, platform architecture, threat coverage, verification pipeline, and security posture sections.
- **Theme System**: Defaults to **Obsidian Dark** with plain borderless toggle to an eye-soothing **Catppuccin Latte** light theme (persisted in `localStorage`).
- **Authentication (`/login`, `/signup`)**: Split-layout forms, validation, password strength meter, inline hex-scramble sign-in transition straight into the dashboard, and an **embedded inline 6-digit Forgot Password recovery flow** (with copyable demo code).
- **Profile & Security Settings (`/account/profile`)**: Reusable profile card, dropdown menu, editable local session info, simulated 2FA toggle, session management with confirmation dialogs, and security audit log.

### Phase 2 — Core Security Workspace
- **App Shell**: Collapsible desktop sidebar, mobile drawer, breadcrumbs, global search (`Ctrl+K` / `⌘K`), notifications dropdown, theme toggle, help/1930 modal, and profile menu.
- **Overview Dashboard (`/app/overview`)**: Essential KPIs, Recharts Risk Activity Timeline and Threat Distribution charts, Recent Voice Analyses table, Security Alerts, and `(i)` InfoTip explanations.
- **Voice Analysis (`/app/voice-analysis`)**: Drag-and-drop mock upload, sample recording library, moving pulse playback scrubber, simulated 4-stage analysis progress, probabilistic classification, and anomalies summary.
- **Live Protection (`/app/live-protection`)**: Simulated call monitoring toggle, timer, moving pulse canvas, persuasion/risk meters, and flagged phrase feed.
- **Identity Verification (`/app/identity-verification`)**: Searchable trusted contacts directory, add contact modal, 3-step out-of-band verification workflow, and verification history.
- **Risk Assessment (`/app/risk-assessment`)**: Real-time client-side pre-payment risk scoring calculator with warning signals and recommended verification steps.

### Phase 3 — Evidence, Incidents, Cyber Cell Ops & Support
- **Evidence Vault (`/app/evidence-vault`)**: Search, integrity filtering, sorting, pagination, mock export, empty state, and slide-over details drawer.
- **Incident Reports (`/app/incident-reports`)**: Status-tabbed register, pagination, details drawer, removal confirmation, and guided 3-step reporting wizard.
- **Cyber Cell Ops (`/app/cyber-cell`)**: Simulated role-based investigation workspace with interactive SVG case relationship diagram, incoming queue, and investigation timeline.
- **Emergency Support (`/app/emergency-support`)**: Prominent **1930** helpline, `https://cybercrime.gov.in` link, interactive preparation checklist, and evidence preservation guidance.

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Project Structure

```
src/
├── components/
│   ├── auth/         # Auth layout, signal visual, password strength meter
│   ├── brand/        # EchoTrace circular logo mark
│   ├── landing/      # Landing page sections & moving pulse hero panel
│   ├── profile/      # Reusable profile card & dropdown
│   └── ui/           # Button, Input, Badge, Card, InfoTip, PulseWaveform,
│                     # ConfirmDialog, EmptyState, ErrorBoundary, Pagination, Skeleton
├── constants/        # Routes & navigation configuration
├── data/             # Synthetic mock datasets (Phases 1–3)
├── hooks/            # Auth, Theme (Obsidian Dark default), Toast, ReducedMotion
├── layouts/          # Persistent AppLayout shell
├── lib/              # Utility helpers & password evaluator
├── pages/            # Public & authenticated workspace pages
└── types/            # TypeScript interfaces
```

