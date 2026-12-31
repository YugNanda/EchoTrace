export type IntegrityStatus = 'Verified' | 'Warning' | 'Flagged';

export interface EvidenceItem {
  id: string;
  fileName: string;
  title: string;
  format: string;
  duration: string;
  sizeMB: number;
  sampleRate: string;
  uploadedAt: string;
  uploadedSortKey: number;
  integrityStatus: IntegrityStatus;
  relatedIncidentId: string;
  sha256Mock: string;
  sourceChannel: string;
  notes: string;
}

export type IncidentStatus = 'Draft' | 'Submitted' | 'Under Review' | 'Resolved';

export type FraudCategory =
  | 'Executive Voice Cloning'
  | 'Family Emergency Impersonation'
  | 'Bank / KYC Impersonation'
  | 'Vendor Payment Reroute';

export interface IncidentRecord {
  id: string;
  victimName: string;
  phoneReported: string;
  impersonatedIdentity: string;
  amountINR: number;
  incidentDate: string;
  category: FraudCategory;
  description: string;
  evidenceIds: string[];
  status: IncidentStatus;
  priority: 'Critical' | 'High' | 'Medium';
}

export interface CyberCellCase {
  id: string;
  clusterId: string;
  priority: 'Critical' | 'High' | 'Medium';
  status: 'Active Investigation' | 'Correlating' | 'Triage' | 'Closed';
  pattern: string;
  maskedRegion: string;
  reportedLossINR: number;
  evidenceRefs: string[];
  timeline: {
    time: string;
    note: string;
  }[];
}

export interface NetworkNode {
  id: string;
  label: string;
  sublabel: string;
  kind: 'case' | 'pattern' | 'number';
  x: number;
  y: number;
  detail: string;
}

export interface NetworkEdge {
  from: string;
  to: string;
  relation: string;
}

