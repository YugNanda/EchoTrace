import type {
  LivePhraseFlag,
  RiskTimelinePoint,
  SecurityAlert,
  ThreatDistributionPoint,
  TrustedContact,
  VerificationHistoryEntry,
  VoiceAnalysisRecord,
} from '@/types/phase2';

export const OVERVIEW_KPIS = [
  {
    id: 'total-analyses',
    label: 'Total Voice Analyses',
    value: '1,284',
    change: '+14.2%',
    trend: 'up' as const,
    period: 'vs prior 30 days',
    info: 'Total audio recordings evaluated through EchoTrace acoustic inspection pipelines in the selected mock reporting window.',
  },
  {
    id: 'threats-detected',
    label: 'Threats Detected',
    value: '47',
    change: '-6.0%',
    trend: 'down' as const,
    period: 'synthetic / spoof signals',
    info: 'Recordings crossing the elevated synthetic-probability threshold (>65%) requiring independent verification before action.',
  },
  {
    id: 'high-risk',
    label: 'High-Risk Conversations',
    value: '19',
    change: '+2',
    trend: 'up' as const,
    period: 'pending manual review',
    info: 'Calls combining acoustic anomalies with urgency, secrecy, or financial transfer intent indicators.',
  },
  {
    id: 'protected-tx',
    label: 'Protected Transactions',
    value: '₹42.8L',
    change: '+18.5%',
    trend: 'up' as const,
    period: 'paused for callback check',
    info: 'Estimated transaction value routed through pre-payment risk checks before authorization (synthetic demo figure).',
  },
] as const;

export const RISK_TIMELINE_DATA: RiskTimelinePoint[] = [
  { day: 'Dec 18', analyses: 142, flagged: 4, highRisk: 1 },
  { day: 'Dec 20', analyses: 168, flagged: 6, highRisk: 2 },
  { day: 'Dec 22', analyses: 154, flagged: 5, highRisk: 2 },
  { day: 'Dec 24', analyses: 189, flagged: 8, highRisk: 3 },
  { day: 'Dec 26', analyses: 204, flagged: 9, highRisk: 4 },
  { day: 'Dec 28', analyses: 196, flagged: 6, highRisk: 3 },
  { day: 'Dec 30', analyses: 231, flagged: 9, highRisk: 4 },
];

export const THREAT_DISTRIBUTION_DATA: ThreatDistributionPoint[] = [
  { category: 'Executive Clone', count: 18, severity: 'critical' },
  { category: 'Family Emergency', count: 12, severity: 'critical' },
  { category: 'Bank / KYC Impers.', count: 11, severity: 'warning' },
  { category: 'Vendor Reroute', count: 6, severity: 'cyan' },
];

export const RECENT_VOICE_ANALYSES: VoiceAnalysisRecord[] = [
  {
    id: 'ET-VA-4912',
    title: 'Urgent Wire Approval — CFO Line',
    fileName: 'cfo_wire_request_dec30.wav',
    source: 'Treasury Inbound',
    date: 'Today, 10:18 IST',
    duration: '01:42',
    format: 'WAV',
    sampleRate: '48 kHz',
    size: '4.8 MB',
    syntheticProbability: 91.6,
    confidenceScore: 94.8,
    classification: 'Potentially Synthetic',
    integrityStatus: 'Flagged',
    anomalies: [
      'High-frequency spectral cutoff observed near 7.8 kHz',
      'Flattened micro-prosody variance across urgent numerical clauses',
      'Periodic neural vocoder phase discontinuity around consonants',
    ],
    summary:
      'Strong acoustic markers consistent with real-time voice conversion or neural TTS synthesis. Do not approve financial transfers solely on this call. Initiate callback on a pre-verified number.',
    integrityChecks: [
      { label: 'Spectral Continuity', status: 'fail', detail: 'Upper harmonic band truncated' },
      { label: 'Phase Coherence', status: 'warn', detail: 'Vocoder seams detected (14 segments)' },
      { label: 'Background Floor', status: 'pass', detail: 'Consistent noise bed' },
      { label: 'Container Metadata', status: 'warn', detail: 'Re-encoded header detected' },
    ],
  },
  {
    id: 'ET-VA-4908',
    title: 'Quarterly Vendor Account Confirmation',
    fileName: 'apex_logistics_callback.mp3',
    source: 'AP Verification Desk',
    date: 'Today, 08:54 IST',
    duration: '02:18',
    format: 'MP3',
    sampleRate: '44.1 kHz',
    size: '2.1 MB',
    syntheticProbability: 8.4,
    confidenceScore: 96.2,
    classification: 'Likely Authentic',
    integrityStatus: 'Verified',
    anomalies: [],
    summary:
      'Acoustic profile aligns with natural human speech production. Breath cadence, formant drift, and harmonic continuity remain within baseline expectations.',
    integrityChecks: [
      { label: 'Spectral Continuity', status: 'pass', detail: 'Natural harmonic roll-off' },
      { label: 'Phase Coherence', status: 'pass', detail: 'No synthetic seams flagged' },
      { label: 'Background Floor', status: 'pass', detail: 'Organic room ambience' },
      { label: 'Container Metadata', status: 'pass', detail: 'Single-pass recording' },
    ],
  },
  {
    id: 'ET-VA-4903',
    title: 'Late-Night Medical Transfer Request',
    fileName: 'unknown_mobile_emergency.m4a',
    source: 'Personal Protection',
    date: 'Yesterday, 22:41 IST',
    duration: '00:58',
    format: 'M4A',
    sampleRate: '16 kHz',
    size: '0.9 MB',
    syntheticProbability: 54.2,
    confidenceScore: 68.5,
    classification: 'Inconclusive',
    integrityStatus: 'Warning',
    anomalies: [
      'Low cellular bitrate limits high-band vocoder inspection',
      'Elevated speech rate and clipped vowel transitions',
    ],
    summary:
      'Narrowband compression restricts definitive classification. Treat as unverified and confirm identity directly through a trusted family contact safe-phrase.',
    integrityChecks: [
      { label: 'Spectral Continuity', status: 'warn', detail: 'Bandwidth capped at 4 kHz' },
      { label: 'Phase Coherence', status: 'warn', detail: 'Codec artifacts obscure phase' },
      { label: 'Background Floor', status: 'pass', detail: 'Moderate street noise' },
      { label: 'Container Metadata', status: 'pass', detail: 'Mobile AAC stream' },
    ],
  },
  {
    id: 'ET-VA-4896',
    title: 'Compliance Desk OTP Demand',
    fileName: 'bank_fraud_desk_claim.ogg',
    source: 'Manual Upload',
    date: 'Dec 28, 2026',
    duration: '03:06',
    format: 'OGG',
    sampleRate: '24 kHz',
    size: '1.7 MB',
    syntheticProbability: 78.9,
    confidenceScore: 90.4,
    classification: 'Potentially Synthetic',
    integrityStatus: 'Flagged',
    anomalies: [
      'Unnatural silence padding between script sentences',
      'Repeated pitch reset signatures at phrase openings',
    ],
    summary:
      'Acoustic regularity paired with high-pressure OTP solicitation suggests scripted impersonation. Escalate via official bank contact channels only.',
    integrityChecks: [
      { label: 'Spectral Continuity', status: 'fail', detail: 'Synthetic formant smoothing' },
      { label: 'Phase Coherence', status: 'fail', detail: 'Frame boundary artifacts' },
      { label: 'Background Floor', status: 'warn', detail: 'Abrupt zero-noise gaps' },
      { label: 'Container Metadata', status: 'pass', detail: 'Opus container intact' },
    ],
  },
];

export const RECENT_ALERTS: SecurityAlert[] = [
  {
    id: 'al-01',
    title: 'Potentially Synthetic executive voice flagged',
    detail: 'ET-VA-4912 crossed 91.6% synthetic probability during wire approval.',
    time: '12m ago',
    severity: 'critical',
    module: 'Voice Analysis',
  },
  {
    id: 'al-02',
    title: 'Urgent transfer check recommended',
    detail: 'Pending vendor bank-change request has not completed callback check.',
    time: '48m ago',
    severity: 'warning',
    module: 'Risk Assessment',
  },
  {
    id: 'al-03',
    title: 'Trusted contact safe-phrase confirmed',
    detail: 'Priya Nair completed scheduled out-of-band identity verification.',
    time: '3h ago',
    severity: 'info',
    module: 'Identity Verification',
  },
];

export const LIVE_SIMULATION_FLAGS: LivePhraseFlag[] = [
  {
    id: 'lf-1',
    timestamp: '00:11',
    excerpt: '“Please keep this confidential, do not loop in finance yet.”',
    signal: 'Authority Impersonation',
    riskWeight: 'High',
  },
  {
    id: 'lf-2',
    timestamp: '00:24',
    excerpt: '“We need the RTGS released inside the next 20 minutes.”',
    signal: 'Urgency',
    riskWeight: 'High',
  },
  {
    id: 'lf-3',
    timestamp: '00:39',
    excerpt: '“Use the updated escrow account ending in 8842 for today.”',
    signal: 'Financial Request',
    riskWeight: 'High',
  },
  {
    id: 'lf-4',
    timestamp: '00:52',
    excerpt: '“If this misses cutoff, our audit escalation falls on you.”',
    signal: 'Emotional Manipulation',
    riskWeight: 'Medium',
  },
];

export const INITIAL_TRUSTED_CONTACTS: TrustedContact[] = [
  {
    id: 'tc-01',
    name: 'Rohan Kulkarni',
    relationship: 'Executive',
    phoneMasked: '+91 9820• ••419',
    email: 'rohan.k@meridianfin.example',
    status: 'Verified',
    safePhraseSet: true,
    lastVerified: 'Dec 29, 2026',
    verificationMethod: 'FIDO2 + Callback',
  },
  {
    id: 'tc-02',
    name: 'Priya Nair',
    relationship: 'Family',
    phoneMasked: '+91 9845• ••204',
    email: 'priya.nair@personal.example',
    status: 'Verified',
    safePhraseSet: true,
    lastVerified: 'Today, 07:30 IST',
    verificationMethod: 'Safe-Phrase Check',
  },
  {
    id: 'tc-03',
    name: 'Siddharth Rao',
    relationship: 'Finance',
    phoneMasked: '+91 9711• ••882',
    email: 's.rao@meridianfin.example',
    status: 'Pending',
    safePhraseSet: false,
    lastVerified: 'Not yet completed',
    verificationMethod: 'Callback Required',
  },
  {
    id: 'tc-04',
    name: 'Kaveri Supply Desk',
    relationship: 'Vendor',
    phoneMasked: '+91 8041• ••017',
    email: 'billing@kaverilogistics.example',
    status: 'Needs Review',
    safePhraseSet: false,
    lastVerified: 'Oct 14, 2026',
    verificationMethod: 'Domain + Line Check',
  },
];

export const INITIAL_VERIFICATION_HISTORY: VerificationHistoryEntry[] = [
  {
    id: 'vh-01',
    contactName: 'Priya Nair',
    method: 'Trusted Safe-Phrase Verification',
    outcome: 'Passed',
    timestamp: 'Today, 07:30 IST',
  },
  {
    id: 'vh-02',
    contactName: 'Rohan Kulkarni',
    method: 'Out-of-Band Callback Confirmation',
    outcome: 'Passed',
    timestamp: 'Dec 29, 2026 · 16:22 IST',
  },
  {
    id: 'vh-03',
    contactName: 'Kaveri Supply Desk',
    method: 'Bank Change Dual-Channel Check',
    outcome: 'Deferred',
    timestamp: 'Dec 26, 2026 · 11:05 IST',
  },
];

export const RISK_INDICATOR_OPTIONS = [
  { id: 'secrecy', label: 'Asked to keep the request confidential', weight: 18 },
  { id: 'new-bank', label: 'Requested transfer to a new/unseen account', weight: 22 },
  { id: 'otp', label: 'Requested OTP, PIN, or remote-access app', weight: 28 },
  { id: 'emotional', label: 'Used fear, distress, or threat of penalty', weight: 16 },
  { id: 'no-video', label: 'Refused callback on a known number', weight: 20 },
  { id: 'odd-voice', label: 'Unusual cadence, echo, or clipped pauses', weight: 15 },
] as const;

