export const BRAND = {
  name: 'EchoTrace',
  tagline: 'Voice Fraud Intelligence & Prevention',
  domain: 'echotrace.security',
  helpline: '1930',
} as const;

export const ROUTES = {
  home: '/',
  login: '/login',
  signup: '/signup',
  overview: '/app/overview',
  voiceprintVault: '/app/voiceprint-vault',
  voiceAnalysis: '/app/voice-analysis',
  liveProtection: '/app/live-protection',
  identityVerification: '/app/identity-verification',
  riskAssessment: '/app/risk-assessment',
  incidentReports: '/app/incident-reports',
  cyberCell: '/app/cyber-cell',
  emergencySupport: '/app/emergency-support',
  profile: '/account/profile',
  profileAlias: '/profile',
} as const;

export const LANDING_NAV_ITEMS = [
  { label: 'Platform', href: '#platform' },
  { label: 'Protection', href: '#protection' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Security', href: '#security' },
] as const;

export const APP_NAV_ITEMS = [
  { id: 'overview', label: 'Overview', path: ROUTES.overview, icon: 'LayoutDashboard' },
  { id: 'voiceprint-vault', label: 'Voiceprint Vault', path: ROUTES.voiceprintVault, icon: 'Fingerprint' },
  { id: 'voice-analysis', label: 'Voice Analysis', path: ROUTES.voiceAnalysis, icon: 'AudioWaveform' },
  { id: 'live-protection', label: 'Conversation Risk', path: ROUTES.liveProtection, icon: 'Radio' },
  {
    id: 'identity-verification',
    label: 'Identity Verification',
    path: ROUTES.identityVerification,
    icon: 'UserCheck',
  },
  { id: 'risk-assessment', label: 'Risk Assessment', path: ROUTES.riskAssessment, icon: 'ShieldAlert' },
  { id: 'incident-reports', label: 'Incident Reports', path: ROUTES.incidentReports, icon: 'FileWarning' },
  { id: 'cyber-cell', label: 'Cyber Cell Ops', path: ROUTES.cyberCell, icon: 'Network' },
  { id: 'emergency-support', label: 'Emergency (1930)', path: ROUTES.emergencySupport, icon: 'PhoneCall' },
  { id: 'security-settings', label: 'Security Settings', path: ROUTES.profile, icon: 'Settings' },
] as const;

export const PHASE_2_MODULES = [
  { id: 'overview', label: 'Overview', phase: 'Active' },
  { id: 'voiceprint-vault', label: 'Voiceprint Vault', phase: 'Active' },
  { id: 'voice-analysis', label: 'Voice Analysis', phase: 'Active' },
  { id: 'live-protection', label: 'Conversation Risk', phase: 'Active' },
  { id: 'identity-verification', label: 'Identity Verification', phase: 'Active' },
  { id: 'risk-assessment', label: 'Risk Assessment', phase: 'Active' },
  { id: 'incident-reports', label: 'Incident Reports', phase: 'Active' },
  { id: 'cyber-cell', label: 'Cyber Cell Ops', phase: 'Active' },
  { id: 'emergency-support', label: 'Emergency (1930)', phase: 'Active' },
] as const;
