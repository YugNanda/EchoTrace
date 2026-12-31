import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  Download,
  FileAudio,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
import { ROUTES } from '@/constants';
import { INITIAL_EVIDENCE_ITEMS } from '@/data/mockPhase3';
import { useToast } from '@/hooks/useToast';
import { riskApi } from '@/lib/riskApi';
import type { ApiEvidenceItem } from '@/types/riskIntel';

type SortField = 'date' | 'size';
type IntegrityStatus = 'Verified' | 'Warning' | 'Flagged';

function fallbackEvidence(): ApiEvidenceItem[] {
  return INITIAL_EVIDENCE_ITEMS.map((item) => ({
    ...item,
    sha256: item.sha256Mock.replace(/·/g, ''),
    hasFile: false,
  }));
}

export function EvidenceVaultPage() {
  const { pushToast } = useToast();
  const [records, setRecords] = useState<ApiEvidenceItem[]>([]);
  const [online, setOnline] = useState(true);
  const [storageMode, setStorageMode] = useState('local_persistent');
  const [apiError, setApiError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | IntegrityStatus>('All');
  const [sortBy, setSortBy] = useState<SortField>('date');
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 5;
  const [activeItem, setActiveItem] = useState<ApiEvidenceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiEvidenceItem | null>(null);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upTitle, setUpTitle] = useState('');
  const [upIncidentId, setUpIncidentId] = useState('INC-2026-309');
  const [upChannel, setUpChannel] = useState('Direct File Upload');
  const [upStatus, setUpStatus] = useState<IntegrityStatus>('Flagged');
  const [upNotes, setUpNotes] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadEvidence = useCallback(async () => {
    try {
      const [health, res] = await Promise.all([riskApi.health(), riskApi.listEvidence()]);
      setStorageMode(health.storageMode);
      setRecords(res.items);
      setOnline(true);
      setApiError(null);
    } catch (err) {
      setOnline(false);
      setApiError(err instanceof Error ? err.message : 'Backend unavailable');
      setRecords((prev) => (prev.length ? prev : fallbackEvidence()));
    }
  }, []);

  useEffect(() => {
    void loadEvidence();
  }, [loadEvidence]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = records.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.integrityStatus === statusFilter;
      const matchesQuery =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.relatedIncidentId.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });

    return [...filtered].sort((a, b) => {
      const diff =
        sortBy === 'date' ? a.uploadedSortKey - b.uploadedSortKey : a.sizeMB - b.sizeMB;
      return sortDesc ? -diff : diff;
    });
  }, [records, query, statusFilter, sortBy, sortDesc]);

  const pagedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page]);

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortDesc(true);
    }
  };

  const handleDownload = (item: ApiEvidenceItem) => {
    if (!online) {
      pushToast({
        variant: 'warning',
        title: 'API offline',
        description: 'Start FastAPI backend to download SHA-256 sealed artifacts.',
      });
      return;
    }
    const url = riskApi.evidenceDownloadUrl(item.id);
    window.open(url, '_blank', 'noopener,noreferrer');
    pushToast({
      variant: 'success',
      title: 'Export initiated',
      description: `${item.fileName} (${item.id})`,
    });
  };

  const handleUploadSubmit = async () => {
    if (!upFile) {
      pushToast({
        variant: 'warning',
        title: 'Select a file first',
        description: 'Choose an audio recording, screenshot, PDF, or transcript file.',
      });
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', upFile);
      formData.append('title', upTitle.trim() || upFile.name);
      formData.append('relatedIncidentId', upIncidentId.trim() || 'UNASSIGNED');
      formData.append('sourceChannel', upChannel.trim() || 'Direct File Upload');
      formData.append('integrityStatus', upStatus);
      formData.append('notes', upNotes.trim());

      const created = await riskApi.uploadEvidence(formData);
      setRecords((prev) => [created, ...prev]);
      setUploadOpen(false);
      setUpFile(null);
      setUpTitle('');
      setUpNotes('');
      if (fileRef.current) fileRef.current.value = '';
      pushToast({
        variant: 'success',
        title: 'Evidence sealed & stored',
        description: `${created.id} · SHA-256: ${created.sha256.slice(0, 12)}…`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Unable to upload file.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await riskApi.deleteEvidence(deleteTarget.id);
      setRecords((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      if (activeItem?.id === deleteTarget.id) setActiveItem(null);
      pushToast({
        variant: 'info',
        title: 'Evidence removed',
        description: `${deleteTarget.id} deleted from repository.`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Backend error.',
      });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <AppLayout title="Evidence Vault" breadcrumb="Preserved Recordings & Digests">
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={storageMode}
          error={apiError}
          onRetry={() => void loadEvidence()}
          engineNote="Real SHA-256 Hashing & File Vault"
        />

        {/* Search, Filter & Upload Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-et-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, file name, or incident..."
              className="h-9 w-full rounded-md border border-et-border bg-et-secondary pr-3 pl-9 text-[13px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['All', 'Flagged', 'Warning', 'Verified'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`cursor-pointer rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  statusFilter === status
                    ? 'border-et-cyan/45 bg-et-elevated text-et-text'
                    : 'border-et-border bg-et-secondary text-et-text-secondary hover:text-et-text'
                }`}
              >
                {status}
              </button>
            ))}

            <Button
              variant="primary"
              size="sm"
              onClick={() => setUploadOpen(true)}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Upload Evidence
            </Button>
          </div>
        </div>

        {/* Evidence Table */}
        <Card>
          <CardHeader className="px-4 py-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[13.5px] font-semibold text-et-text">Archived Evidence Items</h2>
              <InfoTip
                title="Integrity Status & SHA-256"
                text="Every uploaded file is hashed with SHA-256 on the FastAPI backend and stored inside the vault with path-traversal protection."
                align="left"
              />
            </div>
            <Badge tone="neutral" className="tabular">
              {items.length} items
            </Badge>
          </CardHeader>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12.5px]">
              <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Reference / File</th>
                  <th className="px-3 py-2.5 font-medium">Metadata</th>
                  <th className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('size')}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-et-text"
                    >
                      Size <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-medium">Integrity</th>
                  <th className="px-3 py-2.5 font-medium">Incident</th>
                  <th className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('date')}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-et-text"
                    >
                      Uploaded <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-et-border">
                {pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        title="No matching evidence items"
                        description="Adjust filters or upload a new audio/transcript artifact."
                        action={
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setQuery('');
                              setStatusFilter('All');
                              setPage(1);
                            }}
                          >
                            Reset Filters
                          </Button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setActiveItem(item)}
                      className="cursor-pointer transition-colors hover:bg-et-elevated/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-start gap-2.5">
                          <FileAudio className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" />
                          <div>
                            <p className="font-medium text-et-text">{item.title}</p>
                            <p className="font-mono text-[10.5px] text-et-text-muted tabular">
                              {item.id} · {item.fileName}
                              {item.hasFile ? ' · binary' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-text-secondary tabular">
                        {item.format} · {item.duration} · {item.sampleRate}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-text tabular">
                        {item.sizeMB.toFixed(2)} MB
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            item.integrityStatus === 'Verified'
                              ? 'success'
                              : item.integrityStatus === 'Warning'
                                ? 'warning'
                                : 'critical'
                          }
                          dot
                        >
                          {item.integrityStatus}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-cyan tabular">
                        {item.relatedIncidentId}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-text-muted tabular">
                        {item.uploadedAt}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownload(item);
                          }}
                          leftIcon={<Download className="h-3.5 w-3.5" />}
                        >
                          Export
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
            totalItems={items.length}
            onPageChange={setPage}
          />
        </Card>
      </div>

      {/* Upload Modal */}
      <AnimatePresence>
        {uploadOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setUploadOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Upload evidence file"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow w-full max-w-lg rounded-lg border border-et-border bg-et-surface p-5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-et-text">
                    Upload &amp; Seal Evidence Artifact
                  </h3>
                  <p className="font-mono text-[10.5px] text-et-text-muted">
                    Backend computes genuine SHA-256 digest (max 25 MB)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Evidence file (audio, screenshot, PDF, TXT)
                  </label>
                  <input
                    ref={fileRef}
                    type="file"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setUpFile(f);
                      if (f && !upTitle) setUpTitle(f.name);
                    }}
                    className="block w-full rounded-md border border-et-border bg-et-secondary px-3 py-2 text-[12.5px] text-et-text file:mr-3 file:rounded file:border-0 file:bg-et-elevated file:px-2.5 file:py-1 file:text-[12px] file:text-et-cyan"
                  />
                </div>
                <Input
                  label="Evidence title"
                  value={upTitle}
                  onChange={(e) => setUpTitle(e.target.value)}
                  placeholder="e.g., Digital arrest WhatsApp audio"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Linked incident ID"
                    value={upIncidentId}
                    onChange={(e) => setUpIncidentId(e.target.value)}
                  />
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                      Integrity classification
                    </label>
                    <select
                      value={upStatus}
                      onChange={(e) => setUpStatus(e.target.value as IntegrityStatus)}
                      className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none"
                    >
                      <option value="Flagged">Flagged</option>
                      <option value="Warning">Warning</option>
                      <option value="Verified">Verified</option>
                    </select>
                  </div>
                </div>
                <Input
                  label="Source channel"
                  value={upChannel}
                  onChange={(e) => setUpChannel(e.target.value)}
                />
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Preservation notes
                  </label>
                  <textarea
                    rows={3}
                    value={upNotes}
                    onChange={(e) => setUpNotes(e.target.value)}
                    placeholder="Record how this artifact was obtained..."
                    className="w-full rounded-md border border-et-border bg-et-secondary p-2.5 text-[12.5px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t border-et-border pt-3.5">
                <Button variant="secondary" size="sm" onClick={() => setUploadOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleUploadSubmit()}
                  isLoading={uploading}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                >
                  Seal &amp; Upload
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Details Slide-Over Drawer */}
      <AnimatePresence>
        {activeItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
            onClick={() => setActiveItem(null)}
          >
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Evidence details"
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow flex h-full w-full max-w-md flex-col border-l border-et-border bg-et-secondary"
            >
              <div className="flex items-start justify-between gap-3 border-b border-et-border bg-et-surface px-5 py-4">
                <div>
                  <p className="font-mono text-[10.5px] text-et-cyan uppercase">{activeItem.id}</p>
                  <h3 className="mt-0.5 text-[15px] font-semibold text-et-text">
                    {activeItem.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  aria-label="Close drawer"
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <div className="flex items-center justify-between rounded-md border border-et-border bg-et-surface px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-et-text">
                    <ShieldCheck className="h-4 w-4 text-et-cyan" />
                    Integrity Status
                  </span>
                  <Badge
                    tone={
                      activeItem.integrityStatus === 'Verified'
                        ? 'success'
                        : activeItem.integrityStatus === 'Warning'
                          ? 'warning'
                          : 'critical'
                    }
                    dot
                  >
                    {activeItem.integrityStatus}
                  </Badge>
                </div>

                <dl className="grid grid-cols-2 gap-2.5 text-[12px]">
                  {[
                    ['File Name', activeItem.fileName],
                    ['Source Channel', activeItem.sourceChannel],
                    ['Format / Rate', `${activeItem.format} · ${activeItem.sampleRate}`],
                    ['Duration / Size', `${activeItem.duration} · ${activeItem.sizeMB} MB`],
                    ['Uploaded At', activeItem.uploadedAt],
                    ['Linked Incident', activeItem.relatedIncidentId],
                  ].map(([label, val]) => (
                    <div
                      key={label}
                      className="rounded-md border border-et-border bg-et-bg px-3 py-2"
                    >
                      <dt className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                        {label}
                      </dt>
                      <dd className="mt-0.5 truncate font-medium text-et-text tabular">{val}</dd>
                    </div>
                  ))}
                </dl>

                <div className="rounded-md border border-et-border bg-et-bg p-3">
                  <p className="font-mono text-[9.5px] tracking-[0.05em] text-et-text-muted uppercase">
                    SHA-256 Digest (Backend Sealed)
                  </p>
                  <p className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-et-text-secondary tabular">
                    {activeItem.sha256}
                  </p>
                </div>

                <div className="rounded-md border border-et-border bg-et-surface p-3.5">
                  <p className="font-mono text-[9.5px] tracking-[0.05em] text-et-text-muted uppercase">
                    Preservation Notes
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-et-text-secondary">
                    {activeItem.notes}
                  </p>
                </div>

                {activeItem.transcriptExcerpt && (
                  <div className="rounded-md border border-et-border bg-et-bg p-3.5">
                    <p className="font-mono text-[9.5px] tracking-[0.05em] text-et-text-muted uppercase">
                      Transcript Excerpt
                    </p>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-et-text-secondary">
                      {activeItem.transcriptExcerpt}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-et-border bg-et-surface px-5 py-3.5">
                <div className="flex gap-2">
                  <Link to={ROUTES.incidentReports}>
                    <Button variant="secondary" size="sm">
                      Incidents
                    </Button>
                  </Link>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDeleteTarget(activeItem)}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Delete
                  </Button>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleDownload(activeItem)}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download
                </Button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete evidence artifact?"
        description={
          deleteTarget
            ? `Permanently removes ${deleteTarget.id} (${deleteTarget.fileName}) from the Evidence Vault.`
            : ''
        }
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </AppLayout>
  );
}
