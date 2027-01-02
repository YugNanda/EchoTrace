export type VoiceClassification =
  | 'Likely Authentic'
  | 'Potentially Synthetic'
  | 'Inconclusive';

export interface VoiceAnalysisRecord {
  id: string;
  title: string;
  fileName: string;
  source: string;
  date: string;
  duration: string;
  format: string;
  sampleRate: string;
  size: string;
  syntheticProbability: number;
  confidenceScore: number;
  classification: VoiceClassification;
  integrityStatus: 'Verified' | 'Warning' | 'Flagged';
  anomalies: string[];
  summary: string;
  integrityChecks: {
    label: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }[];
  audioUrl?: string;
  transcript?: string;
  transcriptionStatus?: 'transcribed' | 'live_mic' | 'manual' | 'needs_api_key' | 'none';
  matchedPhrases?: string[];
  extractedAmounts?: string[];
  nlpRiskScore?: number;
  voiceprintMatches?: import('@/lib/voiceprint').VoiceprintMatchResult[];
  impersonationAssessment?: import('@/lib/voiceprint').ImpersonationAssessment;
  incomingF0Hz?: number;
  incomingCentroidHz?: number;
}

export interface RiskTimelinePoint {
  day: string;
  analyses: number;
  flagged: number;
  highRisk: number;
}

export interface ThreatDistributionPoint {
  category: string;
  count: number;
  severity: 'critical' | 'warning' | 'cyan' | 'neutral';
}

export interface SecurityAlert {
  id: string;
  title: string;
  detail: string;
  time: string;
  severity: 'critical' | 'warning' | 'info';
  module: string;
}

export interface LivePhraseFlag {
  id: string;
  timestamp: string;
  excerpt: string;
  signal: 'Urgency' | 'Financial Request' | 'Emotional Manipulation' | 'Authority Impersonation';
  riskWeight: 'High' | 'Medium';
}

export interface TrustedContact {
  id: string;
  name: string;
  relationship: 'Family' | 'Executive' | 'Finance' | 'Vendor';
  phoneMasked: string;
  email: string;
  status: 'Verified' | 'Pending' | 'Needs Review';
  safePhraseSet: boolean;
  lastVerified: string;
  verificationMethod: string;
}

export interface VerificationHistoryEntry {
  id: string;
  contactName: string;
  method: string;
  outcome: 'Passed' | 'Deferred' | 'Flagged';
  timestamp: string;
}

export interface RiskAssessmentResult {
  score: number;
  level: 'Low' | 'Elevated' | 'High' | 'Critical';
  actionHeading: string;
  actionTone: 'success' | 'warning' | 'critical';
  warningSignals: string[];
  recommendedSteps: string[];
}

