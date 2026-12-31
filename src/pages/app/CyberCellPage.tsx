import { useState } from 'react';
import { AlertTriangle, Clock, Shield, ShieldCheck } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import {
  CASE_NETWORK_EDGES,
  CASE_NETWORK_NODES,
  CYBER_CELL_CASES,
} from '@/data/mockPhase3';
import { useTheme } from '@/hooks/useTheme';
import type { CyberCellCase, NetworkNode } from '@/types/phase3';
import { cn } from '@/lib/utils';

export function CyberCellPage() {
  const { theme } = useTheme();
  const [selectedCase, setSelectedCase] = useState<CyberCellCase>(CYBER_CELL_CASES[0]);
  const [activeNode, setActiveNode] = useState<NetworkNode>(CASE_NETWORK_NODES[2]);

  const svgPalette =
    theme === 'rose-pine-dawn'
      ? {
          pattern: '#286983',
          number: '#c27803',
          case: '#b4637a',
          edge: '#cecacd',
          nodeFill: '#f2e9e1',
          nodeStroke: '#c8c1c5',
          title: '#575279',
          sub: '#6e6a86',
        }
      : theme === 'catppuccin-latte'
        ? {
            pattern: '#179299',
            number: '#df8e1d',
            case: '#d20f39',
            edge: '#bcc0cc',
            nodeFill: '#f7f8fb',
            nodeStroke: '#bcc0cc',
            title: '#4c4f69',
            sub: '#5c5f77',
          }
        : {
            pattern: '#22d3ee',
            number: '#fbbf24',
            case: '#f87171',
            edge: '#2b3a4f',
            nodeFill: '#121923',
            nodeStroke: '#253244',
            title: '#f8fafc',
            sub: '#94a3b8',
          };

  const nodeColor = (kind: NetworkNode['kind']) => {
    if (kind === 'pattern') return svgPalette.pattern;
    if (kind === 'number') return svgPalette.number;
    return svgPalette.case;
  };

  return (
    <AppLayout title="Cyber Cell Ops" breadcrumb="Investigation View (Simulated)">
      <div className="space-y-5">
        {/* Role & simulation boundary banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-et-warning/40 bg-et-warning/10 px-4 py-2.5 text-[12px]">
          <span className="flex items-center gap-2 text-et-text">
            <Shield className="h-4 w-4 shrink-0 text-et-warning" aria-hidden="true" />
            <span>
              <strong>Simulated Investigation Workspace:</strong> Synthetic demonstration data
              only. Not connected to any government cybercrime system.
            </span>
          </span>
          <Badge tone="warning">Role View · Investigator</Badge>
        </div>

        {/* Compact KPI row */}
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {[
            { label: 'Incoming Cases', val: '4', note: 'Synthetic queue' },
            { label: 'Critical Priority', val: '1', note: 'Active escalation' },
            { label: 'Pattern Clusters', val: '3', note: 'Cross-case groups' },
            { label: 'Evidence Refs', val: '5', note: 'Anonymized IDs' },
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

        {/* Clean interactive Case Relationship Network */}
        <Card>
          <CardHeader className="px-4 py-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[13.5px] font-semibold text-et-text">
                Case Relationship Diagram
              </h2>
              <InfoTip
                title="Pattern Correlation"
                text="Visualizes how anonymized cases connect via shared fraud scripts, acoustic clusters, and masked VoIP origins. Click any node to inspect details."
                align="left"
              />
            </div>
            <div className="hidden items-center gap-3 font-mono text-[10px] text-et-text-muted sm:flex">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-et-critical" /> Case
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-et-cyan" /> Pattern Cluster
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-et-warning" /> Masked Origin
              </span>
            </div>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
            <div className="overflow-x-auto rounded-md border border-et-border bg-et-bg p-2 lg:col-span-8">
              <svg
                viewBox="0 0 680 310"
                className="h-[260px] w-full min-w-[540px]"
                role="img"
                aria-label="Case relationship network diagram"
              >
                {/* Edges */}
                {CASE_NETWORK_EDGES.map((edge) => {
                  const from = CASE_NETWORK_NODES.find((n) => n.id === edge.from);
                  const to = CASE_NETWORK_NODES.find((n) => n.id === edge.to);
                  if (!from || !to) return null;
                  const highlighted =
                    activeNode.id === from.id || activeNode.id === to.id;
                  return (
                    <g key={`${edge.from}-${edge.to}`}>
                      <line
                        x1={from.x}
                        y1={from.y}
                        x2={to.x}
                        y2={to.y}
                        stroke={highlighted ? svgPalette.pattern : svgPalette.edge}
                        strokeWidth={highlighted ? 2 : 1.25}
                        strokeDasharray={highlighted ? undefined : '4 3'}
                      />
                    </g>
                  );
                })}

                {/* Nodes */}
                {CASE_NETWORK_NODES.map((node) => {
                  const selected = node.id === activeNode.id;
                  const accent = nodeColor(node.kind);
                  return (
                    <g
                      key={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => setActiveNode(node)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={-68}
                        y={-26}
                        width={136}
                        height={52}
                        rx={6}
                        fill={svgPalette.nodeFill}
                        stroke={selected ? accent : svgPalette.nodeStroke}
                        strokeWidth={selected ? 2 : 1.1}
                      />
                      <circle cx={-52} cy={0} r={4.5} fill={accent} />
                      <text
                        x={-40}
                        y={-4}
                        fill={svgPalette.title}
                        fontSize="11.5"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.label}
                      </text>
                      <text
                        x={-40}
                        y={13}
                        fill={svgPalette.sub}
                        fontSize="10"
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
              <div>
                <Badge
                  tone={
                    activeNode.kind === 'pattern'
                      ? 'cyan'
                      : activeNode.kind === 'number'
                        ? 'warning'
                        : 'critical'
                  }
                >
                  {activeNode.kind.toUpperCase()}
                </Badge>
                <h3 className="mt-3 font-mono text-[15px] font-semibold text-et-text">
                  {activeNode.label}
                </h3>
                <p className="mt-0.5 text-[12px] text-et-text-muted">{activeNode.sublabel}</p>
                <p className="mt-3 text-[12.5px] leading-relaxed text-et-text-secondary">
                  {activeNode.detail}
                </p>
              </div>
              <p className="mt-4 border-t border-et-border pt-2.5 font-mono text-[10px] text-et-text-muted">
                Privacy-safe synthetic correlation graph
              </p>
            </div>
          </CardBody>
        </Card>

        {/* Cases Queue + Timeline */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-et-text">Incoming Reports</h2>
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
                  {CYBER_CELL_CASES.map((c) => {
                    const active = c.id === selectedCase.id;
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
                  {selectedCase.id} · {selectedCase.maskedRegion}
                </p>
              </div>
              <span className="font-mono text-[11.5px] font-semibold text-et-text tabular">
                ₹{selectedCase.reportedLossINR.toLocaleString('en-IN')}
              </span>
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              <ol className="space-y-3">
                {selectedCase.timeline.map((step) => (
                  <li key={step.time} className="flex items-start gap-2.5 text-[12px]">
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
                <span>Private victim identifiers remain masked in investigator summary views.</span>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}

