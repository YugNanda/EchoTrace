import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { PasswordStrengthResult } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ET';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    length: password.length >= 10,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  const passed = Object.values(checks).filter(Boolean).length;

  if (!password) {
    return { score: 0, label: 'Insufficient', color: '#64748B', checks };
  }
  if (password.length < 8 || passed <= 2) {
    return { score: 1, label: 'Weak', color: '#F87171', checks };
  }
  if (passed === 3) {
    return { score: 2, label: 'Fair', color: '#FBBF24', checks };
  }
  if (passed === 4) {
    return { score: 3, label: 'Strong', color: '#38BDF8', checks };
  }
  return { score: 4, label: 'Enterprise Grade', color: '#34D399', checks };
}

export function generateMockAccountId(): string {
  const hex = () =>
    Math.floor(Math.random() * 0xffff)
      .toString(16)
      .toUpperCase()
      .padStart(4, '0');
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `ET-ACC-${digits}-${hex()}`;
}

export function generateMockFingerprint(): string {
  const seg = () =>
    Array.from({ length: 8 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
  return `${seg()}·${seg()}·${seg()}·${seg()}`;
}

export function generateHexStream(length: number): string {
  const chars = '0123456789abcdef';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

