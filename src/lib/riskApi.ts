import type {
  ApiCyberCellCase,
  ApiEvidenceItem,
  ApiIncidentRecord,
  ConversationPreset,
  ConversationRecord,
  GraphStats,
  HealthResponse,
  NetworkGraphResponse,
  OverviewResponse,
  RiskAssessResponse,
  RiskHistoryItem,
  WatchlistEntry,
} from '@/types/riskIntel';

const API_BASE =
  (import.meta.env.VITE_RISK_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '/api';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail) {
          detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
        }
      } catch {
        // leave default error message
      }
      throw new ApiError(detail, res.status);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Backend request timed out. Ensure FastAPI server is running.', 408);
    }
    throw new ApiError(
      'Unable to reach FastAPI Risk Intelligence server at http://127.0.0.1:8000.',
      0
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export const riskApi = {
  health: () => request<HealthResponse>('/health'),
  overview: () => request<OverviewResponse>('/overview'),

  getPresets: () => request<{ presets: ConversationPreset[] }>('/conversation/presets'),
  analyzeConversation: (payload: {
    transcript: string;
    channel?: string;
    callerLabel?: string;
    persist?: boolean;
  }) =>
    request<ConversationRecord>('/conversation/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getConversationHistory: (limit = 15) =>
    request<{ items: ConversationRecord[]; total: number }>(`/conversation/history?limit=${limit}`),

  assessRisk: (payload: {
    amountINR: number;
    recipient: string;
    relationship: string;
    urgency: string;
    verifiedOutOfBand: boolean;
    selectedFlags: string[];
    conversationRiskScore?: number | null;
    payeePhone?: string;
    payeeUpiId?: string;
    payeeBankAccount?: string;
  }) =>
    request<RiskAssessResponse>('/risk/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getRiskHistory: (limit = 10) =>
    request<{ items: RiskHistoryItem[]; total: number }>(`/risk/history?limit=${limit}`),

  listEvidence: () => request<{ items: ApiEvidenceItem[]; total: number }>('/evidence'),
  createEvidence: (payload: {
    title: string;
    fileName: string;
    format?: string;
    duration?: string;
    sizeMB?: number;
    sampleRate?: string;
    integrityStatus?: 'Verified' | 'Warning' | 'Flagged';
    relatedIncidentId?: string;
    sourceChannel?: string;
    notes?: string;
    transcriptExcerpt?: string;
  }) =>
    request<ApiEvidenceItem>('/evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  uploadEvidence: (formData: FormData) =>
    request<ApiEvidenceItem>(
      '/evidence/upload',
      {
        method: 'POST',
        body: formData,
      },
      30000
    ),
  deleteEvidence: (id: string) =>
    request<{ ok: boolean; deletedId: string }>(`/evidence/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  evidenceDownloadUrl: (id: string) => `${API_BASE}/evidence/${encodeURIComponent(id)}/download`,

  listIncidents: () => request<{ items: ApiIncidentRecord[]; total: number }>('/incidents'),
  createIncident: (payload: {
    victimName: string;
    phoneReported: string;
    suspectUpiId?: string;
    suspectBankAccount?: string;
    impersonatedIdentity: string;
    amountINR: number;
    incidentDate: string;
    category: ApiIncidentRecord['category'];
    description: string;
    transcriptSnapshot?: string;
    evidenceIds: string[];
    status: ApiIncidentRecord['status'];
    maskedRegion?: string;
  }) =>
    request<ApiIncidentRecord>('/incidents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateIncident: (
    id: string,
    payload: Partial<Pick<ApiIncidentRecord, 'status' | 'priority' | 'description' | 'evidenceIds'>>
  ) =>
    request<ApiIncidentRecord>(`/incidents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteIncident: (id: string) =>
    request<{ ok: boolean; deletedId: string }>(`/incidents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  incidentReportUrl: (id: string, format: 'html' | 'json') =>
    `${API_BASE}/incidents/${encodeURIComponent(id)}/report?format=${format}`,

  getCyberCellCases: () =>
    request<{ cases: ApiCyberCellCase[]; stats: GraphStats }>('/cyber-cell/cases'),
  getCyberCellNetwork: () => request<NetworkGraphResponse>('/cyber-cell/network'),
  reindexNetwork: () =>
    request<NetworkGraphResponse & { ok: boolean; reindexedAt: string }>('/cyber-cell/reindex', {
      method: 'POST',
    }),
  listWatchlist: () => request<{ items: WatchlistEntry[]; total: number }>('/cyber-cell/watchlist'),
  addWatchlist: (payload: {
    indicatorType: WatchlistEntry['indicatorType'];
    indicatorValue: string;
    riskWeight: number;
    notes: string;
  }) =>
    request<WatchlistEntry>('/cyber-cell/watchlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
