import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  Download,
  FileAudio,
  Info,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoTip } from '@/components/ui/InfoTip';
import { Pagination } from '@/components/ui/Pagination';
import { ROUTES } from '@/constants';
import { INITIAL_EVIDENCE_ITEMS } from '@/data/mockPhase3';
import { useToast } from '@/hooks/useToast';
import type { EvidenceItem, IntegrityStatus } from '@/types/phase3';

type SortField = 'date' | 'size';

export function EvidenceVaultPage() {
  const { pushToast } = useToast();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | IntegrityStatus>('All');
  const [sortBy, setSortBy] = useState<SortField>('date');
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 4;
  const [activeItem, setActiveItem] = useState<EvidenceItem | null>(null);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = INITIAL_EVIDENCE_ITEMS.filter((item) => {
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
        sortBy === 'date'
          ? a.uploadedSortKey - b.uploadedSortKey
          : a.sizeMB - b.sizeMB;
      return sortDesc ? -diff : diff;
    });
  }, [query, statusFilter, sortBy, sortDesc]);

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

  const handleMockDownload = (item: EvidenceItem) => {
    pushToast({
      variant: 'info',
      title: 'Mock download prepared',
      description: `${item.fileName} (${item.id}) — demonstration metadata only.`,
    });
  };

  return (
    <AppLayout title="Evidence Vault" breadcrumb="Preserved Recordings">
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-md border border-et-border bg-et-surface px-4 py-2.5 text-[12px] text-et-text-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
          <p>
            Organizes call recordings with reference IDs, metadata snapshots, and integrity
            indicators for incident review. Click any row to open the details drawer. All hashes
            and downloads are simulated client-side.
          </p>
        </div>

        {/* Search & Filter Toolbar */}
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
          </div>
        </div>

        {/* Evidence Table */}
        <Card>
          <CardHeader className="px-4 py-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[13.5px] font-semibold text-et-text">Archived Evidence Items</h2>
              <InfoTip
                title="Integrity Status"
                text="Verified means clean metadata baseline. Warning marks compression or timestamp mismatches. Flagged indicates synthetic markers or tampering concerns."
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
                        description="Try adjusting your search query or switching the integrity filter back to All."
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
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-text-secondary tabular">
                        {item.format} · {item.duration} · {item.sampleRate}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-text tabular">
                        {item.sizeMB.toFixed(1)} MB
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
                            handleMockDownload(item);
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
                  <p className="font-mono text-[10.5px] text-et-cyan uppercase">
                    {activeItem.id}
                  </p>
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
                    SHA-256 Digest (Mock Reference)
                  </p>
                  <p className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-et-text-secondary tabular">
                    {activeItem.sha256Mock}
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
              </div>

              <div className="flex items-center justify-between gap-2.5 border-t border-et-border bg-et-surface px-5 py-3.5">
                <Link to={ROUTES.incidentReports}>
                  <Button variant="secondary" size="sm">
                    View Incidents
                  </Button>
                </Link>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleMockDownload(activeItem)}
                  leftIcon={<Download className="h-3.5 w-3.5" />}
                >
                  Download (Mock)
                </Button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </AppLayout>
  );
}

