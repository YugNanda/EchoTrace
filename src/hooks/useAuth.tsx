import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_DEMO_USER } from '@/data/mockPhase1';
import {
  ApiClientError,
  authApi,
  getStoredTokens,
  healthApi,
  storeTokens,
  type BackendUser,
} from '@/lib/api';
import { generateMockAccountId, generateMockFingerprint, getInitials } from '@/lib/utils';
import type { UserProfile } from '@/types';

const STORAGE_KEY = 'echotrace.phase1.session';
const ACCOUNTS_KEY = 'echotrace.accounts.v1';

interface LocalAccountRecord {
  email: string;
  fullName: string;
  passwordHash: string;
  updatedAt: string;
}

async function hashCredential(email: string, password: string): Promise<string> {
  const input = `echotrace.v1:${email.trim().toLowerCase()}:${password}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const buf = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback non-empty hash for restricted HTTP contexts
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = ((h << 5) - h + input.charCodeAt(i)) | 0;
  }
  return `fb-${Math.abs(h).toString(16)}`;
}

function loadLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalAccountRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAccount(record: LocalAccountRecord): void {
  try {
    const list = loadLocalAccounts().filter(
      (a) => a.email.toLowerCase() !== record.email.toLowerCase()
    );
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([record, ...list]));
  } catch {
    // ignore storage quota errors
  }
}

function findLocalAccount(email: string): LocalAccountRecord | undefined {
  const norm = email.trim().toLowerCase();
  return loadLocalAccounts().find((a) => a.email.toLowerCase() === norm);
}

type BackendStatus = 'checking' | 'connected' | 'demo';

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  backendStatus: BackendStatus;
  signIn: (email: string, remember?: boolean, backendUser?: BackendUser) => UserProfile;
  signInWithApi: (
    email: string,
    password: string,
    remember?: boolean
  ) => Promise<{ ok: boolean; mode: 'live' | 'demo'; error?: string }>;
  signUp: (payload: { fullName: string; email: string; backendUser?: BackendUser }) => UserProfile;
  signUpWithApi: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; mode: 'live' | 'demo'; error?: string }>;
  signOut: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  recordLocalCredential: (email: string, password: string, fullName?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredUser(): UserProfile | null {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ?? window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

function mapBackendUser(bu: BackendUser): UserProfile {
  const now = new Date();
  const timeLabel = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const roleLabel =
    bu.role === 'CYBER_CELL_OFFICER'
      ? 'Cyber Cell Officer'
      : bu.role === 'ADMIN'
        ? 'Platform Administrator'
        : bu.role === 'FAMILY_CONTACT'
          ? 'Trusted Family Contact'
          : 'Protected Member';

  return {
    id: bu.id,
    fullName: bu.fullName,
    email: bu.email,
    role: roleLabel,
    organization: bu.unitName || 'EchoTrace Live Workspace',
    avatarInitials: getInitials(bu.fullName),
    verificationStatus: 'Verified',
    securityLevel:
      bu.role === 'CYBER_CELL_OFFICER' || bu.role === 'ADMIN'
        ? 'Enterprise Tier 3'
        : 'Enhanced Tier 2',
    memberSince: bu.createdAt
      ? new Date(bu.createdAt).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      : DEFAULT_DEMO_USER.memberSince,
    lastLogin: `Today, ${timeLabel} IST`,
    lastLoginLocation: [bu.city, bu.state].filter(Boolean).join(', ') || 'Verified Session',
    twoFactorEnabled: true,
    twoFactorMethod: 'JWT + 6-Digit OTP Recovery',
    activeSessions: 1,
    passkeyCount: 1,
    sessionFingerprint: generateMockFingerprint(),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(() => loadStoredUser());
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');

  const persistUser = useCallback((profile: UserProfile | null, remember = true) => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
      if (profile) {
        const target = remember ? window.localStorage : window.sessionStorage;
        target.setItem(STORAGE_KEY, JSON.stringify(profile));
      }
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  // Probe live backend health once on startup and drop stale JWT tokens on 401
  useEffect(() => {
    let active = true;
    healthApi
      .check()
      .then(async () => {
        if (!active) return;
        setBackendStatus('connected');
        const tokens = getStoredTokens();
        if (tokens?.accessToken) {
          try {
            const me = await authApi.me();
            if (active) {
              const remembered = Boolean(window.localStorage.getItem(STORAGE_KEY));
              const mapped = mapBackendUser(me);
              setUser(mapped);
              persistUser(mapped, remembered);
            }
          } catch (err) {
            if (err instanceof ApiClientError && err.status === 401 && tokens.refreshToken) {
              try {
                const refreshed = await authApi.refresh(tokens.refreshToken);
                const remembered = Boolean(window.localStorage.getItem(STORAGE_KEY));
                storeTokens(refreshed.tokens, remembered);
              } catch {
                storeTokens(null);
              }
            } else if (err instanceof ApiClientError && err.status === 401) {
              storeTokens(null);
            }
          }
        }
      })
      .catch(() => {
        if (active) setBackendStatus('demo');
      });
    return () => {
      active = false;
    };
  }, [persistUser]);

  const signIn = useCallback(
    (email: string, remember = true, backendUser?: BackendUser): UserProfile => {
      if (backendUser) {
        const mapped = mapBackendUser(backendUser);
        setUser(mapped);
        persistUser(mapped, remember);
        return mapped;
      }

      const normalized = email.trim().toLowerCase();
      const isDefault = normalized === DEFAULT_DEMO_USER.email.toLowerCase();
      const displayName = isDefault
        ? DEFAULT_DEMO_USER.fullName
        : normalized
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());

      const now = new Date();
      const timeLabel = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const profile: UserProfile = {
        ...DEFAULT_DEMO_USER,
        id: isDefault ? DEFAULT_DEMO_USER.id : generateMockAccountId(),
        fullName: displayName || DEFAULT_DEMO_USER.fullName,
        email: normalized || DEFAULT_DEMO_USER.email,
        avatarInitials: getInitials(displayName || DEFAULT_DEMO_USER.fullName),
        lastLogin: `Today, ${timeLabel} IST`,
        sessionFingerprint: generateMockFingerprint(),
      };

      setUser(profile);
      persistUser(profile, remember);
      return profile;
    },
    [persistUser]
  );

  const recordLocalCredential = useCallback(
    async (email: string, password: string, fullName?: string) => {
      const normalized = email.trim().toLowerCase();
      const existing = findLocalAccount(normalized);
      const displayName =
        fullName?.trim() ||
        existing?.fullName ||
        normalized
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
      const passwordHash = await hashCredential(normalized, password);
      saveLocalAccount({
        email: normalized,
        fullName: displayName,
        passwordHash,
        updatedAt: new Date().toISOString(),
      });
    },
    []
  );

  const signInWithApi = useCallback(
    async (
      email: string,
      password: string,
      remember = true
    ): Promise<{ ok: boolean; mode: 'live' | 'demo'; error?: string }> => {
      const normalized = email.trim().toLowerCase();
      const localAcct = findLocalAccount(normalized);
      const candidateHash = await hashCredential(normalized, password);

      try {
        const result = await authApi.login(normalized, password);
        storeTokens(result.tokens, remember);
        setBackendStatus('connected');
        // Keep local credential hash synced so serverless cold starts never lock out valid users
        saveLocalAccount({
          email: normalized,
          fullName: result.user.fullName,
          passwordHash: candidateHash,
          updatedAt: new Date().toISOString(),
        });
        signIn(result.user.email, remember, result.user);
        return { ok: true, mode: 'live' };
      } catch (err) {
        const isNetErr = err instanceof ApiClientError ? err.isNetworkError : true;
        const status = err instanceof ApiClientError ? err.status : 0;

        // If user has a verified local account and password matches, NEVER lock them out
        // due to a Vercel serverless /tmp SQLite cold-start wipe or brief timeout!
        if (localAcct && localAcct.passwordHash === candidateHash) {
          // Best-effort silent re-register on the fresh serverless instance
          void authApi
            .register({
              fullName: localAcct.fullName,
              email: normalized,
              password,
            })
            .then((re) => {
              storeTokens(re.tokens, remember);
              setBackendStatus('connected');
            })
            .catch(() => {
              // Stay signed in cleanly even if backend is temporarily unreachable
            });

          signIn(normalized, remember, {
            id: `ET-${normalized.slice(0, 4).toUpperCase()}`,
            fullName: localAcct.fullName,
            email: normalized,
            role: 'USER',
          });
          return { ok: true, mode: isNetErr ? 'demo' : 'live' };
        }

        // If local account exists and password hash does NOT match -> genuinely wrong password
        if (localAcct && localAcct.passwordHash !== candidateHash) {
          return { ok: false, mode: 'live', error: 'Incorrect password. Please try again.' };
        }

        // Backend rejected with 401 (wrong password or account lost across serverless redeploy)
        if (!isNetErr && status === 401) {
          return {
            ok: false,
            mode: 'live',
            error:
              'Invalid email or password. If you created your account before a server update, please sign up again or reset your password.',
          };
        }

        if (!isNetErr) {
          return {
            ok: false,
            mode: 'live',
            error: err instanceof ApiClientError ? err.message : 'Authentication failed.',
          };
        }

        // Network/timeout with no local account -> clear honest error (no sudden silent login!)
        setBackendStatus('demo');
        return {
          ok: false,
          mode: 'demo',
          error: 'Unable to reach authentication server right now. Please try again in a moment.',
        };
      }
    },
    [signIn]
  );

  const signUp = useCallback(
    ({
      fullName,
      email,
      backendUser,
    }: {
      fullName: string;
      email: string;
      backendUser?: BackendUser;
    }): UserProfile => {
      if (backendUser) {
        const mapped = mapBackendUser(backendUser);
        setUser(mapped);
        persistUser(mapped, true);
        return mapped;
      }

      const now = new Date();
      const memberDate = now.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const timeLabel = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const profile: UserProfile = {
        id: generateMockAccountId(),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        role: 'Account Owner',
        organization: 'Personal Protection Workspace (Demo)',
        avatarInitials: getInitials(fullName),
        verificationStatus: 'Pending Review',
        securityLevel: 'Enhanced Tier 2',
        memberSince: memberDate,
        lastLogin: `Today, ${timeLabel} IST`,
        lastLoginLocation: 'Mumbai, IN',
        twoFactorEnabled: false,
        twoFactorMethod: 'Not configured',
        activeSessions: 1,
        passkeyCount: 0,
        sessionFingerprint: generateMockFingerprint(),
      };

      setUser(profile);
      persistUser(profile, true);
      return profile;
    },
    [persistUser]
  );

  const signUpWithApi = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
    }): Promise<{ ok: boolean; mode: 'live' | 'demo'; error?: string }> => {
      const normalized = payload.email.trim().toLowerCase();
      const passwordHash = await hashCredential(normalized, payload.password);

      try {
        const result = await authApi.register({ ...payload, email: normalized });
        storeTokens(result.tokens, true);
        setBackendStatus('connected');
        saveLocalAccount({
          email: normalized,
          fullName: result.user.fullName,
          passwordHash,
          updatedAt: new Date().toISOString(),
        });
        signUp({ fullName: result.user.fullName, email: result.user.email, backendUser: result.user });
        return { ok: true, mode: 'live' };
      } catch (err) {
        if (err instanceof ApiClientError && !err.isNetworkError) {
          return { ok: false, mode: 'live', error: err.message };
        }
        // Save local credential so the user can always sign back in seamlessly
        saveLocalAccount({
          email: normalized,
          fullName: payload.fullName.trim(),
          passwordHash,
          updatedAt: new Date().toISOString(),
        });
        setBackendStatus('demo');
        signUp({ fullName: payload.fullName, email: normalized });
        return { ok: true, mode: 'demo' };
      }
    },
    [signUp]
  );

  const signOut = useCallback(() => {
    const tokens = getStoredTokens();
    if (tokens?.accessToken) {
      authApi.logout(tokens.refreshToken).catch(() => {
        // Ignore network errors on logout
      });
    }
    storeTokens(null);
    setUser(null);
    persistUser(null);
  }, [persistUser]);

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const next: UserProfile = {
          ...prev,
          ...patch,
          avatarInitials: patch.fullName ? getInitials(patch.fullName) : prev.avatarInitials,
        };
        const remembered = Boolean(window.localStorage.getItem(STORAGE_KEY));
        persistUser(next, remembered);
        return next;
      });
    },
    [persistUser]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      backendStatus,
      signIn,
      signInWithApi,
      signUp,
      signUpWithApi,
      signOut,
      updateProfile,
      recordLocalCredential,
    }),
    [user, backendStatus, signIn, signInWithApi, signUp, signUpWithApi, signOut, updateProfile, recordLocalCredential]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
