import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_DEMO_USER } from '@/data/mockPhase1';
import { generateMockAccountId, generateMockFingerprint, getInitials } from '@/lib/utils';
import type { UserProfile } from '@/types';

const STORAGE_KEY = 'echotrace.phase1.session';

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  signIn: (email: string, remember?: boolean) => UserProfile;
  signUp: (payload: { fullName: string; email: string }) => UserProfile;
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(() => loadStoredUser());

  const persistUser = useCallback((profile: UserProfile | null, remember = true) => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.sessionStorage.removeItem(STORAGE_KEY);
      if (profile) {
        const target = remember ? window.localStorage : window.sessionStorage;
        target.setItem(STORAGE_KEY, JSON.stringify(profile));
      }
    } catch {
      // Ignore storage quota issues in restricted browsing modes
    }
  }, []);

  const signIn = useCallback(
    (email: string, remember = true): UserProfile => {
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

  const signUp = useCallback(
    ({ fullName, email }: { fullName: string; email: string }): UserProfile => {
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

  const signOut = useCallback(() => {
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
      signIn,
      signUp,
      signOut,
      updateProfile,
    }),
    [user, signIn, signUp, signOut, updateProfile]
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

