/**
 * EchoTrace unified API client.
 * Connects to the Node.js / Express backend when `VITE_API_BASE_URL` is configured
 * or when running locally alongside `backend` on http://localhost:5000.
 * Gracefully reports unreachable state so the frontend stays functional in Demo Mode.
 */

const TOKEN_KEY = 'echotrace.tokens.v1';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn?: string;
}

export interface BackendUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: 'USER' | 'FAMILY_CONTACT' | 'CYBER_CELL_OFFICER' | 'ADMIN';
  city?: string | null;
  state?: string | null;
  dailySafeLimitInr?: number;
  badgeNumber?: string | null;
  unitName?: string | null;
  createdAt?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  error?: { code?: string; message?: string };
}

export class ApiClientError extends Error {
  status: number;
  code?: string;
  isNetworkError: boolean;

  constructor(message: string, status = 0, code?: string, isNetworkError = false) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.isNetworkError = isNetworkError;
  }
}

export function getApiBaseUrl(): string | null {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, '');

  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:5000/api/v1';
    }
    // Same-origin Vercel Services deployment path
    return '/api/v1';
  }
  return null;
}

export function getStoredTokens(): AuthTokens | null {
  try {
    const raw = window.localStorage.getItem(TOKEN_KEY) ?? window.sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthTokens;
  } catch {
    return null;
  }
}

export function storeTokens(tokens: AuthTokens | null, remember = true): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.sessionStorage.removeItem(TOKEN_KEY);
    if (tokens) {
      const target = remember ? window.localStorage : window.sessionStorage;
      target.setItem(TOKEN_KEY, JSON.stringify(tokens));
    }
  } catch {
    // ignore storage restriction
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean; timeoutMs?: number } = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiClientError('Backend API URL is not configured.', 0, 'NO_API_URL', true);
  }

  const { auth = true, timeoutMs = 12000, headers, ...rest } = options;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && !(rest.body instanceof FormData)) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (auth) {
    const tokens = getStoredTokens();
    if (tokens?.accessToken) {
      mergedHeaders.set('Authorization', `Bearer ${tokens.accessToken}`);
    }
  }

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const payload = (await res.json().catch(() => null)) as ApiResponse<T> | null;

    if (!res.ok) {
      const msg = payload?.error?.message || payload?.message || `Request failed (${res.status})`;
      throw new ApiClientError(msg, res.status, payload?.error?.code, false);
    }

    if (payload && 'data' in payload) {
      return payload.data;
    }
    return payload as unknown as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    throw new ApiClientError(
      err instanceof Error ? err.message : 'Unable to reach backend server.',
      0,
      'NETWORK_ERROR',
      true
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export const authApi = {
  login: (email: string, password: string) =>
    request<{ user: BackendUser; tokens: AuthTokens }>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: { fullName: string; email: string; password: string }) =>
    request<{ user: BackendUser; tokens: AuthTokens }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    }),

  me: () => request<BackendUser>('/auth/me', { method: 'GET' }),

  refresh: (refreshToken: string) =>
    request<{ tokens: AuthTokens }>('/auth/refresh', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ refreshToken }),
    }),

  logout: (refreshToken?: string) =>
    request<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    }),

  forgotPassword: (email: string) =>
    request<{
      message: string;
      maskedEmail?: string;
      expiresInSeconds: number;
      sent: boolean;
      devOtp?: string;
    }>('/auth/forgot-password', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email }),
    }),

  verifyResetOtp: (email: string, otp: string) =>
    request<{ verified: boolean; message: string }>('/auth/verify-reset-otp', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, otp }),
    }),

  resetPassword: (email: string, otp: string, newPassword: string) =>
    request<{ reset: boolean; message: string }>('/auth/reset-password', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, otp, newPassword }),
    }),
};

export const healthApi = {
  check: () =>
    request<{ status: string; service?: string }>('/health', {
      method: 'GET',
      auth: false,
      timeoutMs: 2200,
    }),
};

export const usersApi = {
  getProfile: () => request<BackendUser & { stats?: Record<string, number> }>('/users/profile'),
  updateProfile: (payload: { fullName?: string; city?: string; state?: string }) =>
    request<BackendUser>('/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const paymentsApi = {
  assess: (payload: {
    payeeName?: string;
    amountInr: number;
    isNewPayee?: boolean;
    callerClaimedUrgency?: boolean;
    purpose?: string;
  }) =>
    request<{
      id: string;
      riskScore: number;
      riskLevel: string;
      decision: string;
      reasons: string[];
      recommendedSteps: string[];
    }>('/payments/assess', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const incidentsApi = {
  list: () => request<unknown[]>('/incidents'),
};

export const familyApi = {
  list: () => request<unknown[]>('/family'),
};

export const cyberCellApi = {
  overview: () => request<Record<string, unknown>>('/cyber-cell/dashboard/overview'),
  graph: () => request<Record<string, unknown>>('/cyber-cell/graph/links'),
};

