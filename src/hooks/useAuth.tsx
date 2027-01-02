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

  const signInWithApi = useCallback(
    async (
      email: string,
      password: string,
      remember = true
    ): Promise<{ ok: boolean; mode: 'live' | 'demo'; error?: string }> => {
      try {
        const result = await authApi.login(email, password);
        storeTokens(result.tokens, remember);
        setBackendStatus('connected');
        signIn(result.user.email, remember, result.user);
        return { ok: true, mode: 'live' };
      } catch (err) {
        if (err instanceof ApiClientError && !err.isNetworkError) {
          return { ok: false, mode: 'live', error: err.message };
        }
        // Backend unreachable / unconfigured -> seamless Demo Mode fallback
        setBackendStatus('demo');
        signIn(email, remember);
        return { ok: true, mode: 'demo' };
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
      try {
        const result = await authApi.register(payload);
        storeTokens(result.tokens, true);
        setBackendStatus('connected');
        signUp({ fullName: result.user.fullName, email: result.user.email, backendUser: result.user });
        return { ok: true, mode: 'live' };
      } catch (err) {
        if (err instanceof ApiClientError && !err.isNetworkError) {
          return { ok: false, mode: 'live', error: err.message };
        }
        setBackendStatus('demo');
        signUp({ fullName: payload.fullName, email: payload.email });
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
    }),
    [user, backendStatus, signIn, signInWithApi, signUp, signUpWithApi, signOut, updateProfile]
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
