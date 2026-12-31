import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, Plus, X } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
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
import type { FraudCategory, IncidentRecord, IncidentStatus } from '@/types/phase3';

const STATUS_TABS: ('All' | IncidentStatus)[] = [
  'All',
  'Draft',
  'Submitted',
  'Under Review',
  'Resolved',
];

function formatINR(value: number): string {
  return `₹${value.toLocaleString('en-IN')}`;
}

export function IncidentReportsPage() {
  const { pushToast } = useToast();
  const [incidents, setIncidents] = useState<IncidentRecord[]>(INITIAL_INCIDENTS);
  const [tab, setTab] = useState<'All' | IncidentStatus>('All');
  const [page, setPage] = useState(1);
  const pageSize = 4;
  const [selected, setSelected] = useState<IncidentRecord | null>(null);
  const [incidentToDelete, setIncidentToDelete] = useState<IncidentRecord | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Wizard state
  const [victimName, setVictimName] = useState('');
  const [phoneReported, setPhoneReported] = useState('');
  const [impersonatedIdentity, setImpersonatedIdentity] = useState('');
  const [category, setCategory] = useState<FraudCategory>('Executive Voice Cloning');
  const [amountINR, setAmountINR] = useState('');
  const [incidentDate, setIncidentDate] = useState('2026-12-31');
  const [description, setDescription] = useState('');
  const [attachedIds, setAttachedIds] = useState<string[]>([INITIAL_EVIDENCE_ITEMS[0].id]);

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
    setImpersonatedIdentity('');
    setAmountINR('');
    setDescription('');
    setAttachedIds([INITIAL_EVIDENCE_ITEMS[0].id]);
    setWizardOpen(false);
  };

  const createIncident = (status: IncidentStatus) => {
    const numAmt = Number(amountINR) || 0;
    const record: IncidentRecord = {
      id: `INC-2026-${Math.floor(315 + Math.random() * 80)}`,
      victimName: victimName.trim() || 'Account Holder (Demo)',
      phoneReported: phoneReported.trim() || '+91 98••• ••000',
      impersonatedIdentity: impersonatedIdentity.trim() || 'Unspecified',
      amountINR: numAmt,
      incidentDate,
      category,
      description:
        description.trim() || 'Frontend demonstration incident dossier prepared locally.',
      evidenceIds: attachedIds,
      status,
      priority: numAmt >= 300000 ? 'Critical' : numAmt >= 50000 ? 'High' : 'Medium',
    };

    setIncidents((prev) => [record, ...prev]);
    resetWizard();
    pushToast({
      variant: 'success',
      title: `Incident saved as ${status}`,
      description: `${record.id} stored locally only — not submitted to any authority.`,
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
    <AppLayout title="Incident Reports" breadcrumb="Dossier Management">
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-md border border-et-border bg-et-surface px-4 py-2.5 text-[12px] text-et-text-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
          <p>
            Prepare structured voice-fraud dossiers locally for internal review or official filing.
            <strong className="ml-1 text-et-text">
              EchoTrace does not submit reports directly to government portals.
            </strong>
          </p>
        </div>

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
                title="Incident Workflow"
                text="Move records from Draft to Submitted locally while attaching preserved Evidence Vault recordings. Use the 1930 Support page for official reporting."
                align="left"
              />
            </div>
            <Badge tone="neutral" className="tabular">
              {filtered.length} records
            </Badge>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[12.5px]">
              <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Incident</th>
                  <th className="px-3 py-2.5 font-medium">Category</th>
                  <th className="px-3 py-2.5 font-medium">Amount</th>
                  <th className="px-3 py-2.5 font-medium">Date</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Evidence</th>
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
                      </p>
                    </td>
                    <td className="px-3 py-3 text-et-text-secondary">{inc.category}</td>
                    <td className="px-3 py-3 font-mono font-medium text-et-text tabular">
                      {formatINR(inc.amountINR)}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-et-text-muted tabular">
                      {inc.incidentDate}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={statusTone(inc.status)} dot>
                        {inc.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-et-cyan tabular">
                      {inc.evidenceIds.length} attached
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
                  <p className="font-mono text-[10.5px] text-et-cyan">{selected.id}</p>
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
                <div className="flex items-center justify-between rounded-md border border-et-border bg-et-surface px-3.5 py-2.5">
                  <span className="text-et-text-secondary">Reporting Status</span>
                  <Badge tone={statusTone(selected.status)} dot>
                    {selected.status}
                  </Badge>
                </div>
                <dl className="grid grid-cols-2 gap-2.5">
                  {[
                    ['Victim / Desk', selected.victimName],
                    ['Reported Phone', selected.phoneReported],
                    ['Impersonated', selected.impersonatedIdentity],
                    ['Amount Involved', formatINR(selected.amountINR)],
                    ['Incident Date', selected.incidentDate],
                    ['Priority', selected.priority],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-md border border-et-border bg-et-bg px-3 py-2">
                      <dt className="font-mono text-[9.5px] text-et-text-muted uppercase">{k}</dt>
                      <dd className="mt-0.5 font-medium text-et-text">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="rounded-md border border-et-border bg-et-surface p-3.5">
                  <p className="font-mono text-[9.5px] text-et-text-muted uppercase">Description</p>
                  <p className="mt-1.5 leading-relaxed text-et-text-secondary">
                    {selected.description}
                  </p>
                </div>
                <div className="rounded-md border border-et-border bg-et-bg p-3.5">
                  <p className="font-mono text-[9.5px] text-et-text-muted uppercase">
                    Evidence Attachments
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selected.evidenceIds.map((id) => (
                      <Badge key={id} tone="cyan">
                        {id}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 border-t border-et-border bg-et-surface px-5 py-3">
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setIncidentToDelete(selected)}
                >
                  Remove Record
                </Button>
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
                    Step {step} of 3 · Local dossier only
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

              <div className="mt-4 space-y-3.5">
                {step === 1 && (
                  <>
                    <Input
                      label="Victim / affected desk"
                      value={victimName}
                      onChange={(e) => setVictimName(e.target.value)}
                      placeholder="e.g., Finance Desk (Demo)"
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Reported phone number"
                        value={phoneReported}
                        onChange={(e) => setPhoneReported(e.target.value)}
                        placeholder="+91 98••• ••000"
                      />
                      <Input
                        label="Suspected impersonated identity"
                        value={impersonatedIdentity}
                        onChange={(e) => setImpersonatedIdentity(e.target.value)}
                        placeholder="e.g., CFO / Family Member"
                      />
                    </div>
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
                        Description & timeline notes
                      </label>
                      <textarea
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Summarize what the caller requested and any warning cues observed..."
                        className="w-full rounded-md border border-et-border bg-et-secondary p-3 text-[13px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {step === 3 && (
                  <div className="space-y-3">
                    <p className="text-[12.5px] font-medium text-et-text">
                      Attach Evidence Vault references:
                    </p>
                    <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                      {INITIAL_EVIDENCE_ITEMS.map((ev) => {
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
                            {checked && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-et-cyan" />}
                          </label>
                        );
                      })}
                    </div>
                    <p className="rounded-md border border-et-border bg-et-bg p-2.5 text-[11px] text-et-text-muted">
                      Clicking Submit records this entry in local demo state only. To report real
                      fraud in India, call <strong className="text-et-text">1930</strong> or visit{' '}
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
                    <Button variant="outline" size="sm" onClick={() => createIncident('Draft')}>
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
                      onClick={() => createIncident('Submitted')}
                    >
                      Submit (Demo)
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
        title="Remove local incident record?"
        description={
          incidentToDelete
            ? `This removes ${incidentToDelete.id} from your local demonstration register.`
            : ''
        }
        confirmLabel="Remove"
        onCancel={() => setIncidentToDelete(null)}
        onConfirm={() => {
          if (incidentToDelete) {
            setIncidents((prev) => prev.filter((item) => item.id !== incidentToDelete.id));
            setSelected(null);
            pushToast({
              variant: 'info',
              title: 'Incident removed (local)',
              description: `${incidentToDelete.id} cleared from demo register.`,
            });
          }
          setIncidentToDelete(null);
        }}
      />
    </AppLayout>
  );
}

