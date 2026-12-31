import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Download, FileText, Plus, X } from 'lucide-react';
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
import { INITIAL_EVIDENCE_ITEMS, INITIAL_INCIDENTS } from '@/data/mockPhase3';
import { useToast } from '@/hooks/useToast';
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
  const { pushToast } = useToast();
  const [incidents, setIncidents] = useState<ApiIncidentRecord[]>([]);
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
  const [maskedRegion, setMaskedRegion] = useState('West Zone · MH');
  const [category, setCategory] = useState<FraudCategory>('Executive Voice Cloning');
  const [amountINR, setAmountINR] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [transcriptSnapshot, setTranscriptSnapshot] = useState('');
  const [attachedIds, setAttachedIds] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [health, incRes, evRes] = await Promise.all([
        riskApi.health(),
        riskApi.listIncidents(),
        riskApi.listEvidence(),
      ]);
      setStorageMode(health.storageMode);
      setIncidents(incRes.items);
      setEvidenceList(evRes.items);
      setOnline(true);
      setApiError(null);
      if (evRes.items.length > 0 && attachedIds.length === 0) {
        setAttachedIds([evRes.items[0].id]);
      }
    } catch (err) {
      setOnline(false);
      setApiError(err instanceof Error ? err.message : 'Backend unavailable');
      setIncidents((prev) => (prev.length ? prev : (INITIAL_INCIDENTS as ApiIncidentRecord[])));
      setEvidenceList((prev) =>
        prev.length
          ? prev
          : INITIAL_EVIDENCE_ITEMS.map((e) => ({ ...e, sha256: e.sha256Mock.replace(/·/g, '') }))
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    setAmountINR('');
    setDescription('');
    setTranscriptSnapshot('');
    setAttachedIds(evidenceList[0] ? [evidenceList[0].id] : []);
    setWizardOpen(false);
  };

  const createIncident = async (status: IncidentStatus) => {
    setSubmitting(true);
    try {
      const created = await riskApi.createIncident({
        victimName: victimName.trim() || 'Account Holder',
        phoneReported: phoneReported.trim() || '+91 9800000000',
        suspectUpiId: suspectUpiId.trim() || undefined,
        suspectBankAccount: suspectBankAccount.trim() || undefined,
        impersonatedIdentity: impersonatedIdentity.trim() || 'Unspecified',
        amountINR: Number(amountINR) || 0,
        incidentDate,
        category,
        maskedRegion,
        description: description.trim() || 'Incident dossier recorded via EchoTrace platform.',
        transcriptSnapshot: transcriptSnapshot.trim(),
        evidenceIds: attachedIds,
        status,
      });
      setIncidents((prev) => [created, ...prev]);
      resetWizard();
      pushToast({
        variant: 'success',
        title: `Incident ${created.id} saved`,
        description: created.clusterId
          ? `NetworkX linked to fraud ring ${created.clusterId} (${created.relatedLinksCount ?? 0} match(es)).`
          : `Watchlist updated with ${created.watchlistIndicatorsUpdated ?? 0} indicator(s).`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Failed to create incident',
        description: err instanceof Error ? err.message : 'Backend error.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (inc: ApiIncidentRecord, nextStatus: IncidentStatus) => {
    try {
      const updated = await riskApi.updateIncident(inc.id, { status: nextStatus });
      const merged = { ...inc, ...updated };
      setIncidents((prev) => prev.map((i) => (i.id === inc.id ? merged : i)));
      setSelected(merged);
      pushToast({
        variant: 'success',
        title: `Status updated to ${nextStatus}`,
        description: inc.id,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Backend error.',
      });
    }
  };

  const handleDownloadReport = (inc: ApiIncidentRecord, format: 'html' | 'json') => {
    if (!online) {
      pushToast({
        variant: 'warning',
        title: 'API offline',
        description: 'Start FastAPI backend to generate signed dossier reports.',
      });
      return;
    }
    window.open(riskApi.incidentReportUrl(inc.id, format), '_blank', 'noopener,noreferrer');
    pushToast({
      variant: 'success',
      title: `Dossier generated (${format.toUpperCase()})`,
      description: `${inc.id} ready for printing / filing.`,
    });
  };

  const handleDelete = async () => {
    if (!incidentToDelete) return;
    try {
      await riskApi.deleteIncident(incidentToDelete.id);
      setIncidents((prev) => prev.filter((item) => item.id !== incidentToDelete.id));
      setSelected(null);
      pushToast({
        variant: 'info',
        title: 'Incident removed',
        description: `${incidentToDelete.id} deleted from database.`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Backend error.',
      });
    } finally {
      setIncidentToDelete(null);
    }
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
    <AppLayout title="Incident Reports" breadcrumb="Dossier Generation & Tracking">
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={storageMode}
          error={apiError}
          onRetry={() => void loadData()}
          engineNote="Auto-links via NetworkX · SHA-256 Sealed Dossiers"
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
                title="Automated Correlation & Reports"
                text="Creating a report extracts modus-operandi tags via NLP, indexes suspect phone/UPI/bank into the watchlist, assigns a NetworkX fraud ring cluster, and enables downloadable HTML/PDF & JSON dossiers."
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
                    Evidence Attachments ({selected.evidenceIds.length})
                  </p>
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
                    Step {step} of 3 · Auto-indexes watchlist &amp; NetworkX graph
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
                    <Input
                      label="Victim / affected desk"
                      value={victimName}
                      onChange={(e) => setVictimName(e.target.value)}
                      placeholder="e.g., Finance Desk"
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Reported phone number"
                        value={phoneReported}
                        onChange={(e) => setPhoneReported(e.target.value)}
                        placeholder="+91 9820411811"
                      />
                      <Input
                        label="Suspected impersonated identity"
                        value={impersonatedIdentity}
                        onChange={(e) => setImpersonatedIdentity(e.target.value)}
                        placeholder="e.g., CFO / Family Member"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Suspect UPI ID (optional)"
                        value={suspectUpiId}
                        onChange={(e) => setSuspectUpiId(e.target.value)}
                        placeholder="escrow.desk88@okaxis"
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
                          Fraud category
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
                        label="Zone / region"
                        value={maskedRegion}
                        onChange={(e) => setMaskedRegion(e.target.value)}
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
                        Transcript excerpt (used for NLP tags &amp; NetworkX similarity)
                      </label>
                      <textarea
                        rows={3}
                        value={transcriptSnapshot}
                        onChange={(e) => setTranscriptSnapshot(e.target.value)}
                        placeholder="Optional call or message text..."
                        className="w-full rounded-md border border-et-border bg-et-secondary p-2.5 text-[13px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {step === 3 && (
                  <div className="space-y-3">
                    <p className="text-[12.5px] font-medium text-et-text">
                      Attach Evidence Vault references:
                    </p>
                    <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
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
                    <p className="rounded-md border border-et-border bg-et-bg p-2.5 text-[11px] text-et-text-muted">
                      Saving submits to your FastAPI repository and updates fraud-ring correlations.
                      For real fraud in India, call <strong className="text-et-text">1930</strong> or
                      visit <strong className="text-et-text">cybercrime.gov.in</strong>.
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
                      onClick={() => setStep((s) => (s + 1) as 2 | 3)}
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
                      Submit &amp; Link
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
