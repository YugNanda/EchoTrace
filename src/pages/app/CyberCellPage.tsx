import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  GitBranch,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { BackendStatusBanner } from '@/components/ui/BackendStatusBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { useToast } from '@/hooks/useToast';
import { riskApi } from '@/lib/riskApi';
import type {
  ApiCyberCellCase,
  GraphNode,
  NetworkGraphResponse,
  WatchlistEntry,
} from '@/types/riskIntel';
import { cn } from '@/lib/utils';

export function CyberCellPage() {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const { pushToast } = useToast();

  const [online, setOnline] = useState(true);
  const [storageMode, setStorageMode] = useState('local_persistent');
  const [apiError, setApiError] = useState<string | null>(null);
  const [reindexing, setReindexing] = useState(false);

  const [cases, setCases] = useState<ApiCyberCellCase[]>([]);
  const [network, setNetwork] = useState<NetworkGraphResponse | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [selectedCase, setSelectedCase] = useState<ApiCyberCellCase | null>(null);
  const [activeNode, setActiveNode] = useState<GraphNode | null>(null);

  // Add watchlist indicator state
  const [wlType, setWlType] = useState<WatchlistEntry['indicatorType']>('UPI_ID');
  const [wlValue, setWlValue] = useState('');
  const [wlNotes, setWlNotes] = useState('');
  const [addingWl, setAddingWl] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [health, casesRes, netRes, wlRes] = await Promise.all([
        riskApi.health(),
        riskApi.getCyberCellCases(),
        riskApi.getCyberCellNetwork(),
        riskApi.listWatchlist(),
      ]);
      setStorageMode(health.storageMode);
      setCases(casesRes.cases);
      setNetwork(netRes);
      setWatchlist(wlRes.items);
      setSelectedCase((prev) => prev ?? casesRes.cases[0] ?? null);
      setActiveNode((prev) => prev ?? netRes.nodes[0] ?? null);
      setOnline(true);
      setApiError(null);
    } catch (err) {
      setOnline(false);
      setApiError(err instanceof Error ? err.message : 'Unable to reach Cyber Cell API');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleReindex = async () => {
    setReindexing(true);
    try {
      const res = await riskApi.reindexNetwork();
      setNetwork(res);
      const casesRes = await riskApi.getCyberCellCases();
      setCases(casesRes.cases);
      pushToast({
        variant: 'success',
        title: 'NetworkX correlation rebuilt',
        description: `${res.stats.fraudRingsDetected} fraud ring(s) and ${res.stats.strongLinks} strong link(s) detected.`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Re-index failed',
        description: err instanceof Error ? err.message : 'Backend error.',
      });
    } finally {
      setReindexing(false);
    }
  };

  const handleAddWatchlist = async () => {
    if (!wlValue.trim()) {
      pushToast({ variant: 'warning', title: 'Enter an indicator value' });
      return;
    }
    setAddingWl(true);
    try {
      const entry = await riskApi.addWatchlist({
        indicatorType: wlType,
        indicatorValue: wlValue.trim(),
        riskWeight: 88,
        notes: wlNotes.trim() || 'Added from Cyber Cell dashboard',
      });
      setWatchlist((prev) => [entry, ...prev]);
      setWlValue('');
      setWlNotes('');
      pushToast({
        variant: 'success',
        title: 'Watchlist indicator added',
        description: `${entry.indicatorType}: ${entry.indicatorValue}`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Failed to add indicator',
        description: err instanceof Error ? err.message : 'Validation failed.',
      });
    } finally {
      setAddingWl(false);
    }
  };

  const svgPalette =
    theme === 'catppuccin-latte'
      ? {
          pattern: '#1e6b75',
          number: '#8f5e14',
          upi: '#b45309',
          bank: '#7c2d12',
          evidence: '#1d4ed8',
          case: '#9e374c',
          edge: '#969fb3',
          nodeFill: '#d5dae4',
          nodeStroke: '#969fb3',
          title: '#262a3b',
          sub: '#3e435a',
        }
      : {
          pattern: '#22d3ee',
          number: '#fbbf24',
          upi: '#f59e0b',
          bank: '#fb923c',
          evidence: '#38bdf8',
          case: '#f87171',
          edge: '#2b3a4f',
          nodeFill: '#121923',
          nodeStroke: '#253244',
          title: '#f8fafc',
          sub: '#94a3b8',
        };

  const nodeColor = (kind: GraphNode['kind']) => {
    switch (kind) {
      case 'pattern':
        return svgPalette.pattern;
      case 'number':
        return svgPalette.number;
      case 'upi':
        return svgPalette.upi;
      case 'bank':
        return svgPalette.bank;
      case 'evidence':
        return svgPalette.evidence;
      default:
        return svgPalette.case;
    }
  };

  const criticalCount = cases.filter((c) => c.priority === 'Critical').length;

  return (
    <AppLayout title={t.moduleTitles.cyberCellTitle} breadcrumb={t.moduleTitles.cyberCellBreadcrumb}>
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={storageMode}
          error={apiError}
          onRetry={() => void loadAll()}
          engineNote={
            network
              ? `${network.stats.engine} · ${network.stats.graphEdges} correlation edges`
              : undefined
          }
        />

        {/* KPI Row */}
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {[
            { label: 'Reported Cases', val: String(cases.length), note: 'Live repository' },
            { label: 'Critical Priority', val: String(criticalCount), note: 'Immediate review' },
            {
              label: 'Fraud Rings Detected',
              val: String(network?.stats.fraudRingsDetected ?? 0),
              note: 'Connected components',
            },
            {
              label: 'Watchlist Indicators',
              val: String(watchlist.length),
              note: 'Active UPI / Phone / A/C',
            },
          ].map((kpi) => (
            <Card key={kpi.label} className="p-4">
              <p className="text-[11.5px] font-medium text-et-text-secondary">{kpi.label}</p>
              <p className="mt-2 font-mono text-[22px] font-semibold text-et-text tabular">
                {kpi.val}
              </p>
              <p className="mt-0.5 text-[11px] text-et-text-muted">{kpi.note}</p>
            </Card>
          ))}
        </section>

        {/* Interactive NetworkX Graph */}
        <Card>
          <CardHeader className="px-4 py-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[13.5px] font-semibold text-et-text">
                Incident Similarity &amp; Shared Indicator Graph
              </h2>
              <InfoTip
                title="NetworkX Correlation"
                text="Built dynamically on the Python backend using NetworkX. Nodes link reported incidents through shared phone numbers, mule UPI IDs, bank accounts, evidence files, and modus-operandi tags."
                align="left"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="hidden items-center gap-3 font-mono text-[10px] text-et-text-muted md:flex">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-et-critical" /> Case
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-et-warning" /> UPI / Phone / A/C
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-et-cyan" /> MO Pattern
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-et-sky" /> Evidence
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                isLoading={reindexing}
                onClick={() => void handleReindex()}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Re-index Graph
              </Button>
            </div>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
            <div className="overflow-x-auto rounded-md border border-et-border bg-et-bg p-2 lg:col-span-8">
              <svg
                viewBox="0 0 760 360"
                className="h-[310px] w-full min-w-[600px]"
                role="img"
                aria-label="NetworkX incident correlation graph"
              >
                {network?.edges.map((edge) => {
                  const from = network.nodes.find((n) => n.id === edge.from);
                  const to = network.nodes.find((n) => n.id === edge.to);
                  if (!from || !to) return null;
                  const highlighted =
                    activeNode?.id === from.id || activeNode?.id === to.id;
                  return (
                    <line
                      key={`${edge.from}-${edge.to}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={highlighted ? svgPalette.pattern : svgPalette.edge}
                      strokeWidth={highlighted ? 2.2 : 1.15}
                      strokeOpacity={highlighted ? 1 : 0.72}
                      strokeDasharray={highlighted ? undefined : '4 3'}
                    />
                  );
                })}

                {network?.nodes.map((node) => {
                  const selected = node.id === activeNode?.id;
                  const accent = nodeColor(node.kind);
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setActiveNode(node)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={-72}
                        y={-22}
                        width={144}
                        height={44}
                        rx={6}
                        fill={svgPalette.nodeFill}
                        stroke={selected ? accent : svgPalette.nodeStroke}
                        strokeWidth={selected ? 2.1 : 1.1}
                      />
                      <circle cx={-56} cy={0} r={4.2} fill={accent} />
                      <text
                        x={-45}
                        y={-3}
                        fill={svgPalette.title}
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.label.length > 15 ? `${node.label.slice(0, 14)}…` : node.label}
                      </text>
                      <text
                        x={-45}
                        y={11}
                        fill={svgPalette.sub}
                        fontSize="9.2"
                        fontFamily="Inter, sans-serif"
                      >
                        {node.sublabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-col justify-between rounded-md border border-et-border bg-et-secondary p-4 lg:col-span-4">
              {activeNode ? (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        tone={
                          activeNode.kind === 'case'
                            ? 'critical'
                            : activeNode.kind === 'pattern' || activeNode.kind === 'evidence'
                              ? 'cyan'
                              : 'warning'
                        }
                      >
                        {activeNode.kind.toUpperCase()}
                      </Badge>
                      <span className="font-mono text-[10px] text-et-text-muted">
                        deg {activeNode.degree} · cent {activeNode.centrality}
                      </span>
                    </div>
                    <h3 className="mt-3 break-all font-mono text-[14.5px] font-semibold text-et-text">
                      {activeNode.label}
                    </h3>
                    <p className="mt-0.5 text-[12px] text-et-text-muted">{activeNode.sublabel}</p>
                    <p className="mt-3 text-[12.5px] leading-relaxed text-et-text-secondary">
                      {activeNode.detail}
                    </p>
                  </div>
                  <div className="mt-4 border-t border-et-border pt-2.5 font-mono text-[10px] text-et-text-muted">
                    {activeNode.clusterId
                      ? `Fraud Ring: ${activeNode.clusterId}`
                      : 'Click any node to inspect neighbor links'}
                  </div>
                </>
              ) : (
                <p className="text-[12.5px] text-et-text-muted">
                  Loading NetworkX correlation graph…
                </p>
              )}
            </div>
          </CardBody>
        </Card>

        {/* Detected Fraud Rings + Shared Indicator Similarity Pairs */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <GitBranch className="h-4 w-4 text-et-cyan" />
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Detected Fraud Rings
                </h2>
              </div>
              <Badge tone="critical">{network?.clusters.length ?? 0} rings</Badge>
            </CardHeader>
            <CardBody className="space-y-3 p-4">
              {!network?.clusters.length ? (
                <p className="text-[12px] text-et-text-muted">No multi-case rings detected yet.</p>
              ) : (
                network.clusters.map((ring) => (
                  <div
                    key={ring.clusterId}
                    className="rounded-md border border-et-border bg-et-bg p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12.5px] font-semibold text-et-cyan">
                        {ring.clusterId}
                      </span>
                      <Badge tone={ring.riskLevel === 'Critical' ? 'critical' : 'warning'}>
                        {ring.caseCount} cases · ₹{ring.totalExposureINR.toLocaleString('en-IN')}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-et-text-secondary">
                      {ring.categories.join(' · ')}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {ring.caseIds.map((cid) => (
                        <Badge key={cid} tone="neutral">
                          {cid}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))
              )}

              {/* Hub Indicators */}
              {network && network.hubIndicators.length > 0 && (
                <div className="border-t border-et-border pt-3">
                  <p className="mb-2 font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                    Top Centrality Hub Indicators
                  </p>
                  <div className="space-y-1.5">
                    {network.hubIndicators.slice(0, 5).map((hub) => (
                      <div
                        key={hub.id}
                        className="flex items-center justify-between rounded bg-et-secondary px-2.5 py-1.5 text-[11.5px]"
                      >
                        <span className="truncate font-mono text-et-text">{hub.label}</span>
                        <span className="shrink-0 font-mono text-[10.5px] text-et-cyan">
                          {hub.linkedCaseCount} cases · c={hub.degreeCentrality}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardBody>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-et-text">
                Incident Similarity Matches
              </h2>
              <span className="font-mono text-[10px] text-et-text-muted">
                Shared indicators + script overlap
              </span>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-[12px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Case Pair</th>
                    <th className="px-3 py-2.5 font-medium">Similarity</th>
                    <th className="px-4 py-2.5 font-medium">Matched Reasons</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {(network?.similarPairs ?? []).slice(0, 6).map((pair) => (
                    <tr key={`${pair.incidentA}-${pair.incidentB}`}>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-et-text whitespace-nowrap">
                        {pair.incidentA} ↔ {pair.incidentB}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <Badge
                          tone={
                            pair.strength === 'CONFIRMED'
                              ? 'critical'
                              : pair.strength === 'STRONG'
                                ? 'warning'
                                : 'cyan'
                          }
                        >
                          {pair.similarityScore}% · {pair.strength}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-[11.5px] text-et-text-secondary">
                        {pair.reasons.join('; ')}
                      </td>
                    </tr>
                  ))}
                  {(!network || network.similarPairs.length === 0) && (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-et-text-muted">
                        No correlated incident pairs found yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Cases Queue + Investigation Timeline */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-et-text">Incoming Case Queue</h2>
              <span className="font-mono text-[10px] text-et-text-muted">Click to inspect</span>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] text-left text-[12.5px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Case ID / Pattern</th>
                    <th className="px-3 py-2.5 font-medium">Cluster</th>
                    <th className="px-3 py-2.5 font-medium">Priority</th>
                    <th className="px-4 py-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {cases.map((c) => {
                    const active = c.id === selectedCase?.id;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCase(c)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          active ? 'bg-et-elevated' : 'hover:bg-et-surface'
                        )}
                      >
                        <td className="px-4 py-3">
                          <p className="font-mono font-medium text-et-text tabular">{c.id}</p>
                          <p className="text-[11.5px] text-et-text-secondary">{c.pattern}</p>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-et-cyan">
                          {c.clusterId}
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            tone={
                              c.priority === 'Critical'
                                ? 'critical'
                                : c.priority === 'High'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {c.priority}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right text-[11.5px] text-et-text-secondary">
                          {c.status}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div>
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Investigation Timeline
                </h2>
                <p className="font-mono text-[10.5px] text-et-text-muted">
                  {selectedCase
                    ? `${selectedCase.id} · ${selectedCase.maskedRegion}`
                    : 'Select a case'}
                </p>
              </div>
              {selectedCase && (
                <span className="font-mono text-[11.5px] font-semibold text-et-text tabular">
                  ₹{selectedCase.reportedLossINR.toLocaleString('en-IN')}
                </span>
              )}
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              {selectedCase ? (
                <>
                  <ol className="space-y-3">
                    {selectedCase.timeline.map((step, i) => (
                      <li key={`${step.time}-${i}`} className="flex items-start gap-2.5 text-[12px]">
                        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-cyan" />
                        <div>
                          <p className="font-mono text-[10.5px] text-et-text-muted tabular">
                            {step.time}
                          </p>
                          <p className="mt-0.5 text-et-text">{step.note}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className="border-t border-et-border pt-3">
                    <p className="mb-2 font-mono text-[10px] tracking-[0.05em] text-et-text-muted uppercase">
                      Evidence References
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedCase.evidenceRefs.map((ref) => (
                        <Badge key={ref} tone="cyan">
                          {ref}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-start gap-2 rounded-md border border-et-border bg-et-bg p-2.5 text-[11px] text-et-text-muted">
                    {selectedCase.priority === 'Critical' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-warning" />
                    ) : (
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-success" />
                    )}
                    <span>
                      Suspect indicators are automatically fed into the Pre-Payment Risk Engine
                      watchlist.
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-[12.5px] text-et-text-muted">No case selected.</p>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Active Fraud Watchlist Management */}
        <Card>
          <CardHeader className="px-4 py-3">
            <h2 className="text-[13.5px] font-semibold text-et-text">
              Active Pre-Payment Watchlist Indicators
            </h2>
            <Badge tone="warning">{watchlist.length} active</Badge>
          </CardHeader>
          <CardBody className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <select
                value={wlType}
                onChange={(e) => setWlType(e.target.value as WatchlistEntry['indicatorType'])}
                className="h-10 rounded-md border border-et-border bg-et-secondary px-3 text-[12.5px] text-et-text focus:border-et-cyan focus:outline-none sm:col-span-2"
              >
                <option value="UPI_ID">UPI ID</option>
                <option value="PHONE">Phone</option>
                <option value="BANK_ACCOUNT">Bank A/C</option>
              </select>
              <div className="sm:col-span-4">
                <Input
                  value={wlValue}
                  onChange={(e) => setWlValue(e.target.value)}
                  placeholder="e.g., fraud.desk@okaxis"
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  value={wlNotes}
                  onChange={(e) => setWlNotes(e.target.value)}
                  placeholder="Analyst reason / case note"
                />
              </div>
              <div className="flex items-center sm:col-span-2">
                <Button
                  variant="primary"
                  size="sm"
                  className="h-10 w-full"
                  isLoading={addingWl}
                  onClick={() => void handleAddWatchlist()}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {watchlist.map((w) => (
                <div
                  key={w.id}
                  className="rounded-md border border-et-border bg-et-bg px-3 py-2.5 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="critical">{w.indicatorType}</Badge>
                    <span className="font-mono text-[10px] text-et-text-muted">
                      w={w.riskWeight} · {w.reportCount}x
                    </span>
                  </div>
                  <p className="mt-1.5 truncate font-mono font-medium text-et-text">
                    {w.indicatorValue}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-et-text-muted">{w.notes}</p>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
    </AppLayout>
  );
}
