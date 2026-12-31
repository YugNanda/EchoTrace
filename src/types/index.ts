export type VerificationStatus = 'Verified' | 'Pending Review' | 'Unverified';

export type SecurityLevel = 'Enterprise Tier 3' | 'Enhanced Tier 2' | 'Standard Tier 1';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: string;
  organization: string;
  avatarInitials: string;
  verificationStatus: VerificationStatus;
  securityLevel: SecurityLevel;
  memberSince: string;
  lastLogin: string;
  lastLoginLocation: string;
  twoFactorEnabled: boolean;
  twoFactorMethod: string;
  activeSessions: number;
  passkeyCount: number;
  sessionFingerprint: string;
}

export interface SessionDevice {
  id: string;
  device: string;
  browser: string;
  location: string;
  ipMasked: string;
  lastActive: string;
  current: boolean;
  status: 'Trusted' | 'Verified';
}

export interface SecurityAuditEntry {
  id: string;
  timestamp: string;
  event: string;
  category: 'Authentication' | 'Identity' | 'Policy' | 'Session';
  location: string;
  status: 'Completed' | 'Verified' | 'Recorded';
}

export interface VerificationStage {
  id: string;
  index: string;
  label: string;
  detail: string;
  durationMs: number;
  checksumSegment: string;
}

export interface SignalIndicator {
  id: string;
  label: string;
  value: string;
  status: 'nominal' | 'caution' | 'critical';
  delta: string;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Insufficient' | 'Weak' | 'Fair' | 'Strong' | 'Enterprise Grade';
  color: string;
  checks: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
    symbol: boolean;
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'critical';
}

