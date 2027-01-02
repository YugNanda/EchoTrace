export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  storageMode: 'mongodb' | 'local_persistent' | string;
  database: string;
  capabilities: string[];
  counts: {
    incidents: number;
    evidence: number;
    watchlist: number;
    conversations: number;
    assessments: number;
  };
  timestamp: string;
}

export interface OverviewKpi {
  id: 'total-analyses' | 'threats-detected' | 'high-risk' | 'protected-tx';
  label: string;
  value: string;
  change: string;
  trend: 'up' | 'down';
  period: string;
  info: string;
}

export interface OverviewResponse {
  storageMode: string;
  kpis: OverviewKpi[];
  threatDistribution: {
    category: string;
    count: number;
    severity: 'critical' | 'warning' | 'cyan' | 'neutral';
  }[];
  recentAlerts: {
    id: string;
    title: string;
    detail: string;
    time: string;
    severity: 'critical' | 'warning' | 'info';
    module: string;
  }[];
  graphStats: GraphStats;
}

export interface DetectedPattern {
  code: string;
  label: string;
  category: string;
  severity: 'High' | 'Medium' | 'Low';
  scoreContribution: number;
  matchedPhrases: string[];
  matchCount: number;
  description: string;
}

export interface HighlightedSpan {
  start: number;
  end: number;
  text: string;
  code: string;
  label: string;
  category: string;
  weight: number;
}

export interface ExtractedEntities {
  amounts: string[];
  upiIds: string[];
  phones: string[];
  ifscCodes: string[];
  bankAccounts: string[];
  urls: string[];
}

export interface SuspiciousSentence {
  sentence: string;
  reason: string;
  severity: 'High' | 'Medium';
}

export interface SemanticAnalysis {
  engine: 'gemini-2.5-flash' | 'heuristic-sentence-nlp' | string;
  legitimacy: 'FRAUDULENT' | 'SUSPICIOUS' | 'LEGITIMATE';
  semanticScore: number;
  intent: string;
  reasoning: string;
  suspiciousSentences: SuspiciousSentence[];
  redFlags: string[];
  recommendedAction?: string;
}

export interface ConversationAnalysis {
  riskScore: number;
  riskLevel: 'Low' | 'Elevated' | 'High' | 'Critical';
  verdict: string;
  categoryScores: Record<string, number>;
  detectedPatterns: DetectedPattern[];
  highlightedSpans: HighlightedSpan[];
  modusOperandiTags: string[];
  extractedEntities: ExtractedEntities;
  explanations: string[];
  recommendedActions: string[];
  semanticAnalysis?: SemanticAnalysis;
}

export interface ConversationRecord {
  id: string;
  callerLabel: string;
  channel: string;
  transcript: string;
  createdAt: string;
  displayTime: string;
  analysis: ConversationAnalysis;
}

export interface ConversationPreset {
  id: string;
  title: string;
  channel: string;
  transcript: string;
}

export interface WatchlistHit {
  indicatorType: string;
  indicatorValue: string;
  riskWeight: number;
  reportCount: number;
  source: string;
  notes: string;
}

export interface RiskAssessResponse {
  assessmentId: string;
  displayTime: string;
  score: number;
  level: 'Low' | 'Elevated' | 'High' | 'Critical';
  decision: 'ALLOW' | 'WARN' | 'HOLD' | 'BLOCK';
  actionHeading: string;
  actionTone: 'success' | 'warning' | 'critical';
  recipient: string;
  amountInr: number;
  breakdown: {
    amountExposure: number;
    relationshipRisk: number;
    urgencyPressure: number;
    coercionIndicators: number;
    conversationNlp: number;
    watchlistMatch: number;
    verificationAdjustment: number;
  };
  watchlistHits: WatchlistHit[];
  warningSignals: string[];
  recommendedSteps: string[];
}

export interface RiskHistoryItem {
  id: string;
  createdAt: string;
  displayTime: string;
  recipient: string;
  amountInr: number;
  payeeUpiId?: string | null;
  payeePhone?: string | null;
  score: number;
  level: string;
  decision: 'ALLOW' | 'WARN' | 'HOLD' | 'BLOCK';
  watchlistHitCount: number;
}

export interface ApiEvidenceItem {
  id: string;
  fileName: string;
  title: string;
  format: string;
  duration: string;
  sizeMB: number;
  sampleRate: string;
  uploadedAt: string;
  uploadedSortKey: number;
  integrityStatus: 'Verified' | 'Warning' | 'Flagged';
  relatedIncidentId: string;
  sha256: string;
  sourceChannel: string;
  notes: string;
  transcriptExcerpt?: string;
  hasFile?: boolean;
}

export interface ApiIncidentRecord {
  id: string;
  victimName: string;
  phoneReported: string;
  suspectUpiId?: string | null;
  suspectBankAccount?: string | null;
  impersonatedIdentity: string;
  amountINR: number;
  incidentDate: string;
  category:
    | 'Executive Voice Cloning'
    | 'Family Emergency Impersonation'
    | 'Bank / KYC Impersonation'
    | 'Vendor Payment Reroute';
  maskedRegion?: string;
  description: string;
  transcriptSnapshot?: string;
  evidenceIds: string[];
  attachedAudio?: {
    fileName: string;
    sizeMB: number;
    format: string;
    sha256: string;
    mimeType?: string;
  } | null;
  modusOperandiTags?: string[];
  status: 'Draft' | 'Submitted' | 'Under Review' | 'Resolved';
  priority: 'Critical' | 'High' | 'Medium';
  clusterId?: string | null;
  timeline?: { time: string; note: string }[];
  createdAt?: string;
  watchlistIndicatorsUpdated?: number;
  relatedLinksCount?: number;
  nlpRiskScore?: number;
}

export interface GraphStats {
  totalCases: number;
  sharedIndicatorNodes: number;
  graphEdges: number;
  fraudRingsDetected: number;
  strongLinks: number;
  engine: string;
}

export interface GraphNode {
  id: string;
  label: string;
  sublabel: string;
  kind: 'case' | 'pattern' | 'number' | 'upi' | 'bank' | 'evidence';
  clusterId?: string | null;
  x: number;
  y: number;
  degree: number;
  centrality: number;
  detail: string;
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
}

export interface FraudRingCluster {
  clusterId: string;
  caseIds: string[];
  caseCount: number;
  totalExposureINR: number;
  categories: string[];
  riskLevel: 'Critical' | 'High';
}

export interface SimilarPairLink {
  incidentA: string;
  incidentB: string;
  similarityScore: number;
  scriptSimilarityPct: number;
  strength: 'CONFIRMED' | 'STRONG' | 'MODERATE' | 'WEAK';
  reasons: string[];
  sharedIndicators: { type: string; value: string }[];
}

export interface HubIndicator {
  id: string;
  kind: string;
  label: string;
  sublabel: string;
  linkedCaseCount: number;
  degreeCentrality: number;
  betweennessCentrality: number;
}

export interface NetworkGraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: FraudRingCluster[];
  caseToCluster: Record<string, string>;
  similarPairs: SimilarPairLink[];
  hubIndicators: HubIndicator[];
  stats: GraphStats;
}

export interface ApiCyberCellCase {
  id: string;
  clusterId: string;
  priority: 'Critical' | 'High' | 'Medium';
  status: 'Active Investigation' | 'Correlating' | 'Triage' | 'Closed';
  pattern: string;
  maskedRegion: string;
  reportedLossINR: number;
  evidenceRefs: string[];
  suspectUpiId?: string | null;
  phoneReported?: string | null;
  modusOperandiTags?: string[];
  timeline: { time: string; note: string }[];
}

export interface WatchlistEntry {
  id: string;
  indicatorType: 'PHONE' | 'UPI_ID' | 'BANK_ACCOUNT' | 'AUDIO_SHA256';
  indicatorValue: string;
  riskWeight: number;
  reportCount: number;
  source: string;
  status: string;
  notes: string;
  lastSeenAt: string;
}
