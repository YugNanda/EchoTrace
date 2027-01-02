import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Download, FileAudio, FileText, Plus, Trash2, Upload, X } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { BackendStatusBanner } from '@/components/ui/BackendStatusBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';
import {
  downloadIncidentHtml,
  downloadIncidentJson,
  loadLocalIncidents,
  saveLocalIncidents,
} from '@/lib/incidentReportGenerator';
import { riskApi } from '@/lib/riskApi';
import type { ApiEvidenceItem, ApiIncidentRecord } from '@/types/riskIntel';

type IncidentStatus = ApiIncidentRecord['status'];
type FraudCategory = ApiIncidentRecord['category'];

const STATUS_TABS: ('All' | IncidentStatus)[] = [
  'All',
  'Draft',
  'Submitted',
  'Under Review',
  'Resolved',
];

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function IncidentReportsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { pushToast } = useToast();
  const userEmail = user?.email ?? 'anonymous';
  const [incidents, setIncidents] = useState<ApiIncidentRecord[]>(() =>
    loadLocalIncidents(userEmail)
  );
  const [evidenceList, setEvidenceList] = useState<ApiEvidenceItem[]>([]);
  const [online, setOnline] = useState(true);
  const [storageMode, setStorageMode] = useState('local_persistent');
  const [apiError, setApiError] = useState<string | null>(null);

  const [tab, setTab] = useState<'All' | IncidentStatus>('All');
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [selected, setSelected] = useState<ApiIncidentRecord | null>(null);
  const [incidentToDelete, setIncidentToDelete] = useState<ApiIncidentRecord | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Wizard state
  const [victimName, setVictimName] = useState('');
  const [phoneReported, setPhoneReported] = useState('');
  const [suspectUpiId, setSuspectUpiId] = useState('');
  const [suspectBankAccount, setSuspectBankAccount] = useState('');
  const [impersonatedIdentity, setImpersonatedIdentity] = useState('');
  const [maskedRegion, setMaskedRegion] = useState('');
  const [category, setCategory] = useState<FraudCategory>('Executive Voice Cloning');
  const [amountINR, setAmountINR] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [transcriptSnapshot, setTranscriptSnapshot] = useState('');
  const [attachedIds, setAttachedIds] = useState<string[]>([]);
  const [step1Errors, setStep1Errors] = useState<Record<string, string>>({});

  // Direct call recording evidence upload (computed SHA-256 client-side)
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioMeta, setAudioMeta] = useState<ApiIncidentRecord['attachedAudio']>(null);
  const [hashingAudio, setHashingAudio] = useState(false);
  const sessionAudioUrlsRef = useRef<Record<string, string>>({});

  const computeFileSha256 = async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer();
    if (window.crypto?.subtle) {
      const digest = await window.crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    return `local-${file.size}-${Date.now().toString(16)}`;
  };

  const handleAudioPicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      pushToast({
        variant: 'warning',
        title: 'File too large',
        description: 'Maximum call recording size is 25 MB.',
      });
      return;
    }

    setHashingAudio(true);
    try {
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      const previewUrl = URL.createObjectURL(file);
      const sha256 = await computeFileSha256(file);
      const ext = file.name.split('.').pop()?.toUpperCase() || 'AUDIO';
      const sizeMB = Number(Math.max(0.01, file.size / (1024 * 1024)).toFixed(2));
      setAudioFile(file);
      setAudioPreviewUrl(previewUrl);
      setAudioMeta({
        fileName: file.name,
        sizeMB,
        format: ext,
        sha256,
        mimeType: file.type || 'audio/mpeg',
      });
      pushToast({
        variant: 'success',
        title: 'Call recording attached',
        description: `${file.name} (${sizeMB.toFixed(2)} MB) sealed with SHA-256.`,
      });
    } catch {
      pushToast({
        variant: 'critical',
        title: 'Could not read audio file',
        description: 'Please pick a valid WAV, MP3, M4A, OGG, or WEBM recording.',
      });
    } finally {
      setHashingAudio(false);
    }
  };

  const clearAudioEvidence = () => {
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioFile(null);
    setAudioPreviewUrl(null);
    setAudioMeta(null);
  };

  const validateStep1 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!victimName.trim()) errs.victimName = 'Victim / complainant name is required.';
    if (!phoneReported.trim()) errs.phoneReported = 'Reported phone number is required.';
    if (!impersonatedIdentity.trim())
      errs.impersonatedIdentity = 'Suspected impersonated identity is required.';
    if (!suspectUpiId.trim()) errs.suspectUpiId = 'Suspect UPI ID is required.';
    if (!category.trim()) errs.category = 'Fraud category is required.';
    if (!maskedRegion.trim()) errs.maskedRegion = 'Zone / region is required.';
    setStep1Errors(errs);
    return Object.keys(errs).length === 0;
  };

  const loadData = useCallback(async () => {
    const localItems = loadLocalIncidents(userEmail);
    setIncidents(localItems);
    try {
      const [health, incRes, evRes] = await Promise.all([
        riskApi.health(),
        riskApi.listIncidents(),
        riskApi.listEvidence(),
      ]);
      setStorageMode(health.storageMode);
      // Merge server + locally saved incidents so nothing disappears on serverless cold starts
      const byId = new Map<string, ApiIncidentRecord>();
      [...incRes.items, ...localItems].forEach((item) => byId.set(item.id, item));
      const merged = [...byId.values()].sort((a, b) =>
        (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      );
      setIncidents(merged);
      saveLocalIncidents(userEmail, merged);
      setEvidenceList(evRes.items);
      setOnline(true);
      setApiError(null);
      if (evRes.items.length > 0 && attachedIds.length === 0) {
        setAttachedIds([evRes.items[0].id]);
      }
    } catch (err) {
      setOnline(false);
      setApiError(err instanceof Error ? err.message : 'Backend unavailable');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEmail]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(
    () => (tab === 'All' ? incidents : incidents.filter((i) => i.status === tab)),
    [incidents, tab]
  );

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page]);

  const toggleEvidence = (id: string) => {
    setAttachedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetWizard = () => {
    setStep(1);
    setVictimName('');
    setPhoneReported('');
    setSuspectUpiId('');
    setSuspectBankAccount('');
    setImpersonatedIdentity('');
    setMaskedRegion('');
    setAmountINR('');
    setDescription('');
    setTranscriptSnapshot('');
    setStep1Errors({});
    setAudioFile(null);
    setAudioPreviewUrl(null);
    setAudioMeta(null);
    setAttachedIds(evidenceList[0] ? [evidenceList[0].id] : []);
    setWizardOpen(false);
  };

  const createIncident = async (status: IncidentStatus) => {
    setSubmitting(true);
    const payload = {
      victimName: victimName.trim() || user?.fullName || 'Account Holder',
      phoneReported: phoneReported.trim() || 'Not provided',
      suspectUpiId: suspectUpiId.trim() || undefined,
      suspectBankAccount: suspectBankAccount.trim() || undefined,
      impersonatedIdentity: impersonatedIdentity.trim() || 'Unknown Caller',
      amountINR: Number(amountINR) || 0,
      incidentDate,
      category,
      maskedRegion: maskedRegion.trim() || 'India',
      description:
        description.trim() || 'Fraud incident recorded by complainant via EchoTrace.',
      transcriptSnapshot: transcriptSnapshot.trim(),
      evidenceIds: attachedIds,
      status,
    };

    const amountVal = payload.amountINR;
    const priority: ApiIncidentRecord['priority'] =
      amountVal >= 300000 ? 'Critical' : amountVal >= 25000 ? 'High' : 'Medium';

    let savedRecord: ApiIncidentRecord | null = null;
    try {
      // Optionally upload audio file evidence to backend if online (non-blocking)
      if (audioFile) {
        try {
          const form = new FormData();
          form.append('file', audioFile);
          form.append('title', `Call Evidence · ${payload.impersonatedIdentity}`);
          form.append('sourceChannel', 'Incident Report Upload');
          form.append('integrityStatus', 'Verified');
          form.append('notes', `Attached to incident report by ${payload.victimName}`);
          const uploadedEv = await riskApi.uploadEvidence(form);
          payload.evidenceIds = [...new Set([...payload.evidenceIds, uploadedEv.id])];
        } catch {
          // Keep client-side SHA-256 audio evidence metadata safely
        }
      }

      // Try backend sync (works when FastAPI is reachable)
      savedRecord = await riskApi.createIncident(payload);
      savedRecord.attachedAudio = audioMeta ?? null;
      setOnline(true);
      setApiError(null);
    } catch {
      // Never block the victim from saving & downloading their bank/police report!
      const localId = `INC-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const nowLabel = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      savedRecord = {
        id: localId,
        victimName: payload.victimName,
        phoneReported: payload.phoneReported,
        suspectUpiId: payload.suspectUpiId ?? null,
        suspectBankAccount: payload.suspectBankAccount ?? null,
        impersonatedIdentity: payload.impersonatedIdentity,
        amountINR: amountVal,
        incidentDate: payload.incidentDate,
        category: payload.category,
        maskedRegion: payload.maskedRegion,
        description: payload.description,
        transcriptSnapshot: payload.transcriptSnapshot,
        evidenceIds: payload.evidenceIds,
        attachedAudio: audioMeta ?? null,
        status: payload.status,
        priority,
        clusterId: null,
        timeline: [{ time: nowLabel, note: `Incident report saved with status '${payload.status}'.` }],
        createdAt: new Date().toISOString(),
      };
    }

    if (audioPreviewUrl && savedRecord) {
      sessionAudioUrlsRef.current[savedRecord.id] = audioPreviewUrl;
    }

    const updated = [savedRecord, ...incidents.filter((i) => i.id !== savedRecord!.id)];
    setIncidents(updated);
    saveLocalIncidents(userEmail, updated);
    setSelected(savedRecord);
    resetWizard();
    setSubmitting(false);

    pushToast({
      variant: 'success',
      title: `Incident report ${savedRecord.id} saved`,
      description: 'Click HTML / PDF or Download Report anytime for your bank or local police.',
    });
  };

  const handleStatusChange = async (inc: ApiIncidentRecord, nextStatus: IncidentStatus) => {
    const nowLabel = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const localUpdated: ApiIncidentRecord = {
      ...inc,
      status: nextStatus,
      timeline: [
        ...(inc.timeline ?? []),
        { time: nowLabel, note: `Status updated to '${nextStatus}'.` },
      ],
    };
    const nextList = incidents.map((i) => (i.id === inc.id ? localUpdated : i));
    setIncidents(nextList);
    saveLocalIncidents(userEmail, nextList);
    setSelected(localUpdated);

    try {
      await riskApi.updateIncident(inc.id, { status: nextStatus });
    } catch {
      // Keep local update safely saved
    }
    pushToast({
      variant: 'success',
      title: `Status updated to ${nextStatus}`,
      description: inc.id,
    });
  };

  const handleDownloadReport = (inc: ApiIncidentRecord, format: 'html' | 'json') => {
    if (format === 'json') {
      downloadIncidentJson(inc);
    } else {
      downloadIncidentHtml(inc);
    }
    pushToast({
      variant: 'success',
      title: `Report downloaded (${format.toUpperCase()})`,
      description: `${inc.id} ready to print or submit to your bank & local police.`,
    });
  };

  const handleDelete = async () => {
    if (!incidentToDelete) return;
    const targetId = incidentToDelete.id;
    const nextList = incidents.filter((item) => item.id !== targetId);
    setIncidents(nextList);
    saveLocalIncidents(userEmail, nextList);
    setSelected(null);
    setIncidentToDelete(null);

    try {
      await riskApi.deleteIncident(targetId);
    } catch {
      // Already deleted locally
    }
    pushToast({
      variant: 'info',
      title: 'Incident removed',
      description: `${targetId} deleted from your reports.`,
    });
  };

  const statusTone = (status: IncidentStatus) =>
    status === 'Resolved'
      ? 'success'
      : status === 'Under Review'
        ? 'warning'
        : status === 'Submitted'
          ? 'cyan'
          : 'neutral';

  return (
    <AppLayout title={t.moduleTitles.incidentsTitle} breadcrumb={t.moduleTitles.incidentsBreadcrumb}>
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={storageMode}
          error={apiError}
          onRetry={() => void loadData()}
          engineNote="Bank & Local Police Ready · Printable HTML / PDF & JSON"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {STATUS_TABS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setTab(item);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  tab === item
                    ? 'border-et-cyan/45 bg-et-elevated text-et-text'
                    : 'border-et-border bg-et-secondary text-et-text-secondary hover:text-et-text'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setStep(1);
              setWizardOpen(true);
            }}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            New Incident Report
          </Button>
        </div>

        <Card>
          <CardHeader className="px-4 py-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[13.5px] font-semibold text-et-text">Incident Register</h2>
              <InfoTip
                title="Downloadable Bank & Police Report"
                text="Every report is saved immediately to your account and can be downloaded as a formal printable HTML/PDF or JSON complaint sheet ready to submit to your bank, local police station, or cybercrime.gov.in (1930)."
                align="left"
              />
            </div>
            <Badge tone="neutral" className="tabular">
              {filtered.length} records
            </Badge>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-[12.5px]">
              <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Incident</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium">Cluster</th>
                  <th className="px-3 py-2.5 font-medium">Amount</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-et-border">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        title="No incidents in this status"
                        description="Switch status tabs or create a new guided incident dossier."
                      />
                    </td>
                  </tr>
                ) : (
                  paged.map((inc) => (
                    <tr
                      key={inc.id}
                      onClick={() => setSelected(inc)}
                      className="cursor-pointer transition-colors hover:bg-et-elevated/70"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-et-text">{inc.impersonatedIdentity}</p>
                        <p className="font-mono text-[10.5px] text-et-text-muted tabular">
                          {inc.id} · {inc.phoneReported}
                          {inc.suspectUpiId ? ` · ${inc.suspectUpiId}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-et-text-secondary">{inc.category}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-cyan">
                        {inc.clusterId ?? '—'}
                      </td>
                      <td className="px-3 py-3 font-mono font-medium text-et-text tabular">
                        {formatINR(inc.amountINR)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={statusTone(inc.status)} dot>
                          {inc.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadReport(inc, 'html');
                          }}
                          leftIcon={<Download className="h-3.5 w-3.5" />}
                        >
                          Dossier
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={pageSize}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </Card>
      </div>

      {/* Incident Details Drawer */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
            onClick={() => setSelected(null)}
          >
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Incident details"
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow flex h-full w-full max-w-md flex-col border-l border-et-border bg-et-secondary"
            >
              <div className="flex items-start justify-between gap-2 border-b border-et-border bg-et-surface px-5 py-4">
                <div>
                  <p className="font-mono text-[10.5px] text-et-cyan">
                    {selected.id} {selected.clusterId ? `· ${selected.clusterId}` : ''}
                  </p>
                  <h3 className="mt-0.5 text-[15px] font-semibold text-et-text">
                    {selected.category}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-[12.5px]">
                <div className="flex items-center justify-between gap-2 rounded-md border border-et-border bg-et-surface px-3.5 py-2.5">
                  <span className="text-et-text-secondary">Workflow Status</span>
                  <select
                    value={selected.status}
                    onChange={(e) =>
                      void handleStatusChange(selected, e.target.value as IncidentStatus)
                    }
                    className="rounded border border-et-border bg-et-bg px-2 py-1 text-[12px] text-et-text focus:border-et-cyan focus:outline-none"
                  >
                    {(['Draft', 'Submitted', 'Under Review', 'Resolved'] as IncidentStatus[]).map(
                      (s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <dl className="grid grid-cols-2 gap-2.5">
                  {[
                    ['Victim / Desk', selected.victimName],
                    ['Reported Phone', selected.phoneReported],
                    ['Suspect UPI ID', selected.suspectUpiId || '—'],
                    ['Bank Account', selected.suspectBankAccount || '—'],
                    ['Impersonated', selected.impersonatedIdentity],
                    ['Amount Involved', formatINR(selected.amountINR)],
                    ['Incident Date', selected.incidentDate],
                    ['Priority', selected.priority],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-md border border-et-border bg-et-bg px-3 py-2">
                      <dt className="font-mono text-[9.5px] text-et-text-muted uppercase">{k}</dt>
                      <dd className="mt-0.5 truncate font-medium text-et-text">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="rounded-md border border-et-border bg-et-surface p-3.5">
                  <p className="font-mono text-[9.5px] text-et-text-muted uppercase">Description</p>
                  <p className="mt-1.5 leading-relaxed text-et-text-secondary">
                    {selected.description}
                  </p>
                </div>
                {selected.modusOperandiTags && selected.modusOperandiTags.length > 0 && (
                  <div className="rounded-md border border-et-border bg-et-bg p-3">
                    <p className="font-mono text-[9.5px] text-et-text-muted uppercase">
                      Detected MO Tags
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selected.modusOperandiTags.map((tag) => (
                        <Badge key={tag} tone="warning">
                          {tag.replace(/_/g, ' ')}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                <div className="rounded-md border border-et-border bg-et-bg p-3.5">
                  <p className="font-mono text-[9.5px] text-et-text-muted uppercase">
                    Evidence Attachments ({selected.evidenceIds.length + (selected.attachedAudio ? 1 : 0)})
                  </p>
                  {selected.attachedAudio && (
                    <div className="mt-2 space-y-2 rounded border border-et-cyan/35 bg-et-surface p-2.5 text-[11.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 truncate font-medium text-et-text">
                          <FileAudio className="h-3.5 w-3.5 shrink-0 text-et-cyan" />
                          <span className="truncate">{selected.attachedAudio.fileName}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-et-text-muted">
                          {selected.attachedAudio.format} · {selected.attachedAudio.sizeMB.toFixed(2)} MB
                        </span>
                      </div>
                      <p className="truncate font-mono text-[9.5px] text-et-text-muted">
                        SHA-256: {selected.attachedAudio.sha256}
                      </p>
                      {sessionAudioUrlsRef.current[selected.id] && (
                        <audio
                          controls
                          src={sessionAudioUrlsRef.current[selected.id]}
                          className="h-8 w-full"
                        />
                      )}
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selected.evidenceIds.length ? (
                      selected.evidenceIds.map((id) => (
                        <Badge key={id} tone="cyan">
                          {id}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-[11.5px] text-et-text-muted">None attached</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-et-border bg-et-surface px-5 py-3">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setIncidentToDelete(selected)}
                >
                  Remove
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDownloadReport(selected, 'json')}
                    leftIcon={<FileText className="h-3.5 w-3.5" />}
                  >
                    JSON
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleDownloadReport(selected, 'html')}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                  >
                    HTML / PDF
                  </Button>
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Guided 3-Step Incident Reporting Modal */}
      <AnimatePresence>
        {wizardOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={resetWizard}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="New incident report wizard"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow w-full max-w-lg rounded-lg border border-et-border bg-et-surface p-5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-et-text">
                    Guided Incident Report
                  </h3>
                  <p className="font-mono text-[10.5px] text-et-text-muted">
                    Step {step} of 3 · Ready for Bank &amp; Local Police submission
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetWizard}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex gap-1.5">
                {[1, 2, 3].map((s) => (
                  <div
                    key={s}
                    className={`h-1 flex-1 rounded-full ${
                      step >= s ? 'bg-et-cyan' : 'bg-et-elevated'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-4 space-y-3">
                {step === 1 && (
                  <>
                    <p className="text-[11px] text-et-text-muted">
                      All fields marked <span className="text-et-critical">*</span> are required
                      (only Bank Account Number is optional).
                    </p>
                    <Input
                      label="Victim / affected desk *"
                      value={victimName}
                      onChange={(e) => {
                        setVictimName(e.target.value);
                        if (step1Errors.victimName) setStep1Errors((p) => ({ ...p, victimName: '' }));
                      }}
                      placeholder="e.g., Finance Desk or Full Name"
                      error={step1Errors.victimName}
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Reported phone number *"
                        value={phoneReported}
                        onChange={(e) => {
                          setPhoneReported(e.target.value);
                          if (step1Errors.phoneReported)
                            setStep1Errors((p) => ({ ...p, phoneReported: '' }));
                        }}
                        placeholder="+91 9820411811"
                        error={step1Errors.phoneReported}
                      />
                      <Input
                        label="Suspected impersonated identity *"
                        value={impersonatedIdentity}
                        onChange={(e) => {
                          setImpersonatedIdentity(e.target.value);
                          if (step1Errors.impersonatedIdentity)
                            setStep1Errors((p) => ({ ...p, impersonatedIdentity: '' }));
                        }}
                        placeholder="e.g., CFO / Police / Family"
                        error={step1Errors.impersonatedIdentity}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Suspect UPI ID *"
                        value={suspectUpiId}
                        onChange={(e) => {
                          setSuspectUpiId(e.target.value);
                          if (step1Errors.suspectUpiId)
                            setStep1Errors((p) => ({ ...p, suspectUpiId: '' }));
                        }}
                        placeholder="escrow.desk88@okaxis"
                        error={step1Errors.suspectUpiId}
                      />
                      <Input
                        label="Suspect bank account (optional)"
                        value={suspectBankAccount}
                        onChange={(e) => setSuspectBankAccount(e.target.value)}
                        placeholder="440199882112"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                          Fraud category *
                        </label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value as FraudCategory)}
                          className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none"
                        >
                          <option>Executive Voice Cloning</option>
                          <option>Family Emergency Impersonation</option>
                          <option>Bank / KYC Impersonation</option>
                          <option>Vendor Payment Reroute</option>
                        </select>
                      </div>
                      <Input
                        label="Zone / region *"
                        value={maskedRegion}
                        placeholder="e.g., Mumbai, Maharashtra"
                        onChange={(e) => {
                          setMaskedRegion(e.target.value);
                          if (step1Errors.maskedRegion)
                            setStep1Errors((p) => ({ ...p, maskedRegion: '' }));
                        }}
                        error={step1Errors.maskedRegion}
                      />
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Financial amount involved (INR)"
                        type="number"
                        value={amountINR}
                        onChange={(e) => setAmountINR(e.target.value)}
                        placeholder="e.g., 150000"
                      />
                      <Input
                        label="Incident date"
                        type="date"
                        value={incidentDate}
                        onChange={(e) => setIncidentDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                        Description &amp; timeline notes
                      </label>
                      <textarea
                        rows={3}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Summarize what the caller requested and warning cues observed..."
                        className="w-full rounded-md border border-et-border bg-et-secondary p-2.5 text-[13px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                        Transcript excerpt (optional)
                      </label>
                      <textarea
                        rows={2}
                        value={transcriptSnapshot}
                        onChange={(e) => setTranscriptSnapshot(e.target.value)}
                        placeholder="Optional call or message text..."
                        className="w-full rounded-md border border-et-border bg-et-secondary p-2.5 text-[13px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                      />
                    </div>

                    {/* Upload Call Recording as Tamper-Evident Evidence */}
                    <div className="rounded-md border border-et-border bg-et-bg p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[12px] font-medium text-et-text">
                            Upload Call Recording (Evidence)
                          </p>
                          <p className="text-[11px] text-et-text-muted">
                            WAV, MP3, M4A, OGG, WEBM · Max 25 MB · Sealed with SHA-256
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          isLoading={hashingAudio}
                          onClick={() => audioInputRef.current?.click()}
                          leftIcon={<Upload className="h-3.5 w-3.5" />}
                        >
                          {audioMeta ? 'Replace Audio' : 'Attach Audio'}
                        </Button>
                        <input
                          ref={audioInputRef}
                          type="file"
                          accept="audio/*"
                          onChange={(e) => void handleAudioPicked(e)}
                          className="hidden"
                        />
                      </div>

                      {audioMeta && (
                        <div className="mt-2.5 space-y-2 rounded border border-et-cyan/35 bg-et-surface p-2.5 text-[11.5px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5 font-medium text-et-text">
                              <FileAudio className="h-3.5 w-3.5 shrink-0 text-et-cyan" />
                              <span className="truncate">{audioMeta.fileName}</span>
                            </span>
                            <button
                              type="button"
                              onClick={clearAudioEvidence}
                              className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-et-critical hover:underline"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          </div>
                          <p className="truncate font-mono text-[9.5px] text-et-text-muted">
                            {audioMeta.format} · {audioMeta.sizeMB.toFixed(2)} MB · SHA-256:{' '}
                            {audioMeta.sha256.slice(0, 22)}...
                          </p>
                          {audioPreviewUrl && (
                            <audio controls src={audioPreviewUrl} className="h-8 w-full" />
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {step === 3 && (
                  <div className="space-y-3">
                    <p className="text-[12.5px] font-medium text-et-text">
                      Review your incident report summary:
                    </p>
                    <div className="space-y-1.5 rounded-md border border-et-border bg-et-bg p-3 text-[12px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-et-text-muted">Complainant:</span>
                        <span className="font-medium text-et-text">
                          {victimName.trim() || user?.fullName || 'Account Holder'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-et-text-muted">Caller Phone:</span>
                        <span className="font-mono text-et-text">
                          {phoneReported.trim() || 'Not provided'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-et-text-muted">Impersonated / Category:</span>
                        <span className="text-right text-et-text">
                          {impersonatedIdentity.trim() || category}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-et-text-muted">Amount Involved:</span>
                        <span className="font-mono font-semibold text-et-cyan">
                          {formatINR(Number(amountINR) || 0)}
                        </span>
                      </div>
                      {(suspectUpiId.trim() || suspectBankAccount.trim()) && (
                        <div className="flex justify-between gap-2">
                          <span className="text-et-text-muted">Suspect Account / UPI:</span>
                          <span className="font-mono text-et-text">
                            {[suspectUpiId.trim(), suspectBankAccount.trim()].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                      )}
                      {audioMeta && (
                        <div className="flex justify-between gap-2 border-t border-et-border/60 pt-1.5">
                          <span className="text-et-text-muted">Call Recording:</span>
                          <span className="truncate font-mono text-et-success">
                            {audioMeta.fileName} ({audioMeta.sizeMB.toFixed(2)} MB)
                          </span>
                        </div>
                      )}
                    </div>

                    {evidenceList.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11.5px] font-medium text-et-text-secondary">
                          Optional attached references:
                        </p>
                        <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                          {evidenceList.map((ev) => {
                            const checked = attachedIds.includes(ev.id);
                            return (
                              <label
                                key={ev.id}
                                className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2 text-[12px] ${
                                  checked
                                    ? 'border-et-cyan/45 bg-et-elevated text-et-text'
                                    : 'border-et-border bg-et-bg text-et-text-secondary'
                                }`}
                              >
                                <span className="flex items-center gap-2 truncate">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleEvidence(ev.id)}
                                    className="accent-[#22D3EE]"
                                  />
                                  <span className="truncate font-mono">{ev.id}</span>
                                  <span className="truncate">{ev.title}</span>
                                </span>
                                {checked && (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-et-cyan" />
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <p className="rounded-md border border-et-border bg-et-bg p-2.5 text-[11px] text-et-text-muted">
                      Submitting saves your formal complaint report so you can immediately download
                      and print it for your <strong className="text-et-text">bank</strong> or{' '}
                      <strong className="text-et-text">local police station</strong>. For real fraud
                      in India, call <strong className="text-et-text">1930</strong> or visit{' '}
                      <strong className="text-et-text">cybercrime.gov.in</strong>.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-et-border pt-3.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => (step === 1 ? resetWizard() : setStep((s) => (s - 1) as 1 | 2))}
                >
                  {step === 1 ? 'Cancel' : 'Back'}
                </Button>
                <div className="flex gap-2">
                  {step === 3 && (
                    <Button
                      variant="outline"
                      size="sm"
                      isLoading={submitting}
                      onClick={() => void createIncident('Draft')}
                    >
                      Save Draft
                    </Button>
                  )}
                  {step < 3 ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        if (step === 1 && !validateStep1()) {
                          pushToast({
                            variant: 'warning',
                            title: 'Complete required fields',
                            description: 'Fill all compulsory fields in Step 1 (bank account is optional).',
                          });
                          return;
                        }
                        setStep((s) => (s + 1) as 2 | 3);
                      }}
                    >
                      Continue
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={submitting}
                      onClick={() => void createIncident('Submitted')}
                    >
                      Submit Report
                    </Button>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(incidentToDelete)}
        title="Delete incident record?"
        description={
          incidentToDelete
            ? `This permanently deletes ${incidentToDelete.id} from the repository.`
            : ''
        }
        confirmLabel="Delete"
        onCancel={() => setIncidentToDelete(null)}
        onConfirm={() => void handleDelete()}
      />
    </AppLayout>
  );
}
