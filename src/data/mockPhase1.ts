import type {
  SecurityAuditEntry,
  SessionDevice,
  SignalIndicator,
  UserProfile,
  VerificationStage,
} from '@/types';

export const DEFAULT_DEMO_USER: UserProfile = {
  id: 'ET-ACC-8841-92C7',
  fullName: 'Arjun Mehta',
  email: 'arjun.mehta@meridianfin.example',
  role: 'VP, Treasury Security',
  organization: 'Meridian Financial Group (Demo)',
  avatarInitials: 'AM',
  verificationStatus: 'Verified',
  securityLevel: 'Enterprise Tier 3',
  memberSince: 'March 14, 2024',
  lastLogin: 'Today, 10:42 IST',
  lastLoginLocation: 'Mumbai, IN',
  twoFactorEnabled: true,
  twoFactorMethod: 'Hardware Security Key (FIDO2)',
  activeSessions: 2,
  passkeyCount: 2,
  sessionFingerprint: 'e3b0c442·98fc1c14·9afbf4c8·996fb924',
};

export const MOCK_SESSION_DEVICES: SessionDevice[] = [
  {
    id: 'dev-01',
    device: 'Workstation · Windows 11 Pro',
    browser: 'Chrome 131',
    location: 'Mumbai, Maharashtra, IN',
    ipMasked: '103.21.•••.142',
    lastActive: 'Active now',
    current: true,
    status: 'Trusted',
  },
  {
    id: 'dev-02',
    device: 'Corporate MacBook Pro 16"',
    browser: 'Safari 18.2',
    location: 'Bengaluru, Karnataka, IN',
    ipMasked: '49.36.•••.88',
    lastActive: 'Yesterday, 19:15 IST',
    current: false,
    status: 'Verified',
  },
];

export const MOCK_AUDIT_ENTRIES: SecurityAuditEntry[] = [
  {
    id: 'aud-104',
    timestamp: 'Today, 10:42 IST',
    event: 'Session initialized via simulated identity verification sequence',
    category: 'Authentication',
    location: 'Mumbai, IN',
    status: 'Verified',
  },
  {
    id: 'aud-103',
    timestamp: 'Yesterday, 19:15 IST',
    event: 'Hardware key authentication check passed (secondary device)',
    category: 'Identity',
    location: 'Bengaluru, IN',
    status: 'Verified',
  },
  {
    id: 'aud-102',
    timestamp: 'Dec 28, 2026 · 14:08 IST',
    event: 'Account notification policy updated for high-risk transfer alerts',
    category: 'Policy',
    location: 'Mumbai, IN',
    status: 'Completed',
  },
  {
    id: 'aud-101',
    timestamp: 'Dec 24, 2026 · 09:31 IST',
    event: 'Idle session revoked after 4-hour inactivity window',
    category: 'Session',
    location: 'System Policy',
    status: 'Recorded',
  },
];

export const INITIALIZATION_STAGES: VerificationStage[] = [
  {
    id: 'init',
    index: '01',
    label: 'Initializing identity',
    detail: 'Preparing local workspace session envelope and device telemetry profile.',
    durationMs: 750,
    checksumSegment: '4f8c2a19d30b7e61',
  },
  {
    id: 'fingerprint',
    index: '02',
    label: 'Generating cryptographic fingerprint',
    detail: 'Visualizing deterministic SHA-256 style digest sequence (simulation only).',
    durationMs: 1150,
    checksumSegment: '9a2e64b8f17c035d',
  },
  {
    id: 'verify',
    index: '03',
    label: 'Verifying credentials',
    detail: 'Matching workspace identity claims against local demonstration directory.',
    durationMs: 850,
    checksumSegment: 'c71d803e52a4f96b',
  },
  {
    id: 'session',
    index: '04',
    label: 'Establishing secure session',
    detail: 'Activating protected UI state and loading account security controls.',
    durationMs: 750,
    checksumSegment: '2b5f9e0481c6a372',
  },
];

export const HERO_SIGNAL_PROFILES = [
  {
    id: 'authentic',
    label: 'Sample A · CFO Authorization',
    classification: 'Likely Authentic',
    syntheticProbability: 8.4,
    confidence: 96.2,
    latencyMs: 184,
    verdictTone: 'success' as const,
    indicators: [
      { id: 'spec', label: 'Spectral Continuity', value: '98.1%', status: 'nominal', delta: 'Natural harmonics' },
      { id: 'pros', label: 'Micro-Prosody Drift', value: '0.04', status: 'nominal', delta: 'Within baseline' },
      { id: 'phase', label: 'Phase Coherence', value: '94.7%', status: 'nominal', delta: 'No vocoder seam' },
      { id: 'codec', label: 'Acoustic Integrity', value: 'Verified', status: 'nominal', delta: 'No splice artifacts' },
    ] satisfies SignalIndicator[],
    waveProfile: [
      0.18, 0.34, 0.27, 0.58, 0.42, 0.71, 0.49, 0.85, 0.62, 0.44, 0.78, 0.53,
      0.39, 0.66, 0.91, 0.57, 0.36, 0.48, 0.73, 0.64, 0.41, 0.29, 0.52, 0.68,
      0.45, 0.32, 0.59, 0.77, 0.54, 0.38, 0.25, 0.46, 0.61, 0.33, 0.22, 0.41,
      0.56, 0.43, 0.28, 0.19,
    ],
  },
  {
    id: 'synthetic',
    label: 'Sample B · Urgent Wire Request',
    classification: 'Potentially Synthetic',
    syntheticProbability: 91.6,
    confidence: 94.8,
    latencyMs: 212,
    verdictTone: 'critical' as const,
    indicators: [
      { id: 'spec', label: 'Spectral Continuity', value: '31.4%', status: 'critical', delta: 'High-band cutoff @ 7.8kHz' },
      { id: 'pros', label: 'Micro-Prosody Drift', value: '0.82', status: 'critical', delta: 'Flat pitch contour' },
      { id: 'phase', label: 'Phase Coherence', value: '42.9%', status: 'caution', delta: 'Neural vocoder signature' },
      { id: 'codec', label: 'Acoustic Integrity', value: 'Flagged', status: 'critical', delta: 'Re-synthesis artifact' },
    ] satisfies SignalIndicator[],
    waveProfile: [
      0.28, 0.62, 0.61, 0.63, 0.29, 0.74, 0.75, 0.73, 0.31, 0.68, 0.69, 0.67,
      0.24, 0.81, 0.82, 0.79, 0.33, 0.64, 0.66, 0.63, 0.26, 0.77, 0.76, 0.74,
      0.22, 0.71, 0.72, 0.70, 0.30, 0.85, 0.84, 0.81, 0.27, 0.65, 0.66, 0.64,
      0.25, 0.69, 0.68, 0.23,
    ],
  },
];

export const PLATFORM_CAPABILITIES = [
  {
    index: '01',
    title: 'Acoustic Authenticity Analysis',
    description:
      'Inspect harmonic distribution, phase coherence, spectral cutoff boundaries, and temporal micro-artifacts associated with neural voice synthesis.',
    meta: 'Sub-250ms mock evaluation pipeline',
    icon: 'AudioWaveform',
  },
  {
    index: '02',
    title: 'Real-Time Risk Signals',
    description:
      'Surface structured urgency cues, unverified payment requests, authority impersonation patterns, and emotional coercion indicators during high-stakes calls.',
    meta: 'Probabilistic decision-support telemetry',
    icon: 'Activity',
  },
  {
    index: '03',
    title: 'Trusted Identity Registry',
    description:
      'Maintain verified family, executive, and vendor contact profiles with out-of-band confirmation workflows before authorizing sensitive transfers.',
    meta: 'Zero-trust verification policy',
    icon: 'UserCheck',
  },
  {
    index: '04',
    title: 'Pre-Payment Risk Assessment',
    description:
      'Combine transaction context, recipient relationship, urgency pressure, and voice analysis signals into an actionable pause-and-verify checkpoint.',
    meta: 'Built for finance & personal protection',
    icon: 'ShieldAlert',
  },
  {
    index: '05',
    title: 'Immutable Evidence Vault',
    description:
      'Organize suspicious call recordings with reference identifiers, integrity check metadata, timestamps, and structured case references.',
    meta: 'Chain-of-custody presentation',
    icon: 'Archive',
  },
  {
    index: '06',
    title: 'Incident & Investigation Ops',
    description:
      'Prepare guided fraud dossiers, correlate recurring scam patterns, and reference official reporting resources including Helpline 1930.',
    meta: 'Enterprise & cyber-cell ready UI',
    icon: 'FileSearch',
  },
] as const;

export const PROTECTION_LAYERS = [
  {
    vector: 'Executive & CFO Voice Cloning',
    threatLevel: 'Critical',
    summary:
      'Short public audio clips are used to synthesize plausible leadership directives requesting expedited vendor settlements or confidential transfers.',
    controls: [
      'Harmonic consistency scoring',
      'Dual-channel callback enforcement',
      'Out-of-band approval checkpoint',
    ],
  },
  {
    vector: 'Family Emergency Impersonation',
    threatLevel: 'High',
    summary:
      'Attackers mimic distressed relatives using cloned voice snippets paired with acute time pressure to bypass rational verification habits.',
    controls: [
      'Urgency & coercion signal tagging',
      'Trusted contact safe-phrase workflow',
      'Pause-and-verify friction prompts',
    ],
  },
  {
    vector: 'Bank & Authority Social Engineering',
    threatLevel: 'High',
    summary:
      'Callers pose as compliance officers, telecom investigators, or law enforcement citing frozen accounts, OTPs, or immediate settlement demands.',
    controls: [
      'Financial request intent flags',
      'Evidence reference preservation',
      'Official 1930 reporting checklist',
    ],
  },
] as const;

export const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Ingest & Normalize',
    description:
      'Accept call recordings or simulated live audio streams. Strip silence padding, normalize sampling bands, and verify container metadata.',
    spec: 'WAV · MP3 · M4A · OGG',
  },
  {
    step: '02',
    title: 'Signal Decomposition',
    description:
      'Evaluate frequency spectrograms, formant stability, vocoder phase discontinuities, and prosodic cadence against expected human variance.',
    spec: 'Multi-band spectral check',
  },
  {
    step: '03',
    title: 'Contextual Risk Scoring',
    description:
      'Correlate acoustic probabilities with request urgency, recipient familiarity, and financial exposure to surface explainable warning indicators.',
    spec: 'Decision-support index',
  },
  {
    step: '04',
    title: 'Verify & Preserve',
    description:
      'Trigger independent identity confirmation before funds move. Archive flagged recordings and structured metadata inside the Evidence Vault.',
    spec: 'Guided incident response',
  },
] as const;

export const SECURITY_POSTURE_ITEMS = [
  {
    label: 'Zero-Trust Frontend Architecture',
    detail: 'Role-segmented workspaces designed for least-privilege access across personal, enterprise treasury, and authorized investigation teams.',
  },
  {
    label: 'Probabilistic Transparency',
    detail: 'EchoTrace explicitly presents confidence bounds and anomalies as decision-support indicators—never as standalone proof of authenticity or fraud.',
  },
  {
    label: 'Evidence Integrity Framing',
    detail: 'Structured reference IDs, metadata snapshots, and timestamped audit records support disciplined post-incident review and escalation.',
  },
  {
    label: 'Privacy-First Operational Model',
    detail: 'Designed to minimize exposure of personal contact details while keeping trusted verification records clearly auditable to account owners.',
  },
] as const;

export const AUTH_TRUST_INDICATORS = [
  { label: 'Architecture', value: 'Zero-Trust UI' },
  { label: 'Verification', value: 'Multi-Signal' },
  { label: 'Mode', value: 'Frontend Demo' },
] as const;

