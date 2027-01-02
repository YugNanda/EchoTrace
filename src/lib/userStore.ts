import type { TrustedContact, VerificationHistoryEntry, VoiceAnalysisRecord } from '@/types/phase2';

function userKey(prefix: string, email: string): string {
  return `${prefix}${(email || 'anonymous').trim().toLowerCase()}`;
}

export function loadUserAnalyses(email: string): VoiceAnalysisRecord[] {
  try {
    const raw = window.localStorage.getItem(userKey('echotrace.analyses.v1.', email));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VoiceAnalysisRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserAnalyses(email: string, items: VoiceAnalysisRecord[]): void {
  try {
    // Strip transient blob: URLs before serializing to localStorage
    const clean = items.slice(0, 25).map(({ audioUrl: _omit, ...rest }) => rest);
    window.localStorage.setItem(userKey('echotrace.analyses.v1.', email), JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
}

export function loadUserContacts(email: string): TrustedContact[] {
  try {
    const raw = window.localStorage.getItem(userKey('echotrace.contacts.v1.', email));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TrustedContact[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserContacts(email: string, items: TrustedContact[]): void {
  try {
    window.localStorage.setItem(userKey('echotrace.contacts.v1.', email), JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadUserVerifyHistory(email: string): VerificationHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(userKey('echotrace.verify_history.v1.', email));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VerificationHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserVerifyHistory(email: string, items: VerificationHistoryEntry[]): void {
  try {
    window.localStorage.setItem(userKey('echotrace.verify_history.v1.', email), JSON.stringify(items));
  } catch {
    // ignore
  }
}

