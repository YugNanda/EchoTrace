import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  AudioWaveform,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { ROUTES } from '@/constants';
import {
  OVERVIEW_KPIS,
  RECENT_ALERTS,
  RECENT_VOICE_ANALYSES,
  RISK_TIMELINE_DATA,
  THREAT_DISTRIBUTION_DATA,
} from '@/data/mockPhase2';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

const KPI_ICONS = {
  'total-analyses': AudioWaveform,
  'threats-detected': AlertTriangle,
  'high-risk': ShieldCheck,
  'protected-tx': ShieldCheck,
} as const;

export function OverviewPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { theme } = useTheme();

  const chartColors =
    theme === 'rose-pine-dawn'
      ? {
          grid: '#dfdad9',
          axis: '#797593',
          cyan: '#286983',
          critical: '#b4637a',
          warning: '#c27803',
          tooltipBg: '#fffaf3',
          tooltipBorder: '#dfdad9',
          tooltipText: '#575279',
        }
      : theme === 'catppuccin-latte'
        ? {
            grid: '#ccd0da',
            axis: '#6c6f85',
            cyan: '#179299',
            critical: '#d20f39',
            warning: '#df8e1d',
            tooltipBg: '#f7f8fb',
            tooltipBorder: '#ccd0da',
            tooltipText: '#4c4f69',
          }
        : {
            grid: '#253244',
            axis: '#64748b',
            cyan: '#22d3ee',
            critical: '#f87171',
            warning: '#fbbf24',
            tooltipBg: '#121923',
            tooltipBorder: '#253244',
            tooltipText: '#f8fafc',
          };

  return (
    <AppLayout title="Security Overview" breadcrumb="Dashboard">
      <div className="space-y-5">
        {/* Top KPI Row (4 essential metrics with (i) explanations) */}
        <section aria-label="Key security metrics" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {OVERVIEW_KPIS.map((kpi) => {
            const Icon = KPI_ICONS[kpi.id];
            const isPositive = kpi.id === 'threats-detected' ? kpi.trend === 'down' : kpi.trend === 'up';
            return (
              <Card key={kpi.id} className="flex flex-col justify-between p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-medium text-et-text-secondary">
                      {kpi.label}
                    </span>
                    <InfoTip title={kpi.label} text={kpi.info} align="left" />
                  </div>
                  <Icon className="h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <p className="font-mono text-[24px] font-semibold tracking-[-0.02em] text-et-text tabular">
                    {kpi.value}
                  </p>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 font-mono text-[11px] font-medium tabular',
                      isPositive ? 'text-et-success' : 'text-et-warning'
                    )}
                  >
                    {kpi.trend === 'up' ? (
                      <TrendingUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="h-3 w-3" aria-hidden="true" />
                    )}
                    {kpi.change}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-et-text-muted">{kpi.period}</p>
              </Card>
            );
          })}
        </section>

        {/* Primary Analytics Row (only 2 core charts, cleanly proportioned) */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Risk Activity Timeline
                </h2>
                <InfoTip
                  title="Risk Activity Timeline"
                  text="Tracks daily evaluated audio sessions alongside flagged anomalies over the last 14 days so you can spot sudden impersonation spikes."
                  align="left"
                />
              </div>
              <span className="font-mono text-[10.5px] text-et-text-muted">Last 14 days</span>
            </CardHeader>
            <CardBody className="h-[250px] p-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={RISK_TIMELINE_DATA} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="etAnalysesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartColors.cyan} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={chartColors.cyan} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="day"
                    stroke={chartColors.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke={chartColors.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartColors.tooltipBg,
                      borderColor: chartColors.tooltipBorder,
                      borderRadius: 6,
                      fontSize: 12,
                      color: chartColors.tooltipText,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="analyses"
                    name="Analyses"
                    stroke={chartColors.cyan}
                    strokeWidth={1.8}
                    fill="url(#etAnalysesFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="flagged"
                    name="Flagged"
                    stroke={chartColors.critical}
                    strokeWidth={1.6}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Threat Distribution
                </h2>
                <InfoTip
                  title="Threat Distribution"
                  text="Groups flagged recordings by suspected fraud category so security teams can prioritize callback and verification controls."
                  align="left"
                />
              </div>
              <span className="font-mono text-[10.5px] text-et-text-muted">47 flagged</span>
            </CardHeader>
            <CardBody className="h-[250px] p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={THREAT_DISTRIBUTION_DATA}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke={chartColors.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={110}
                    stroke={chartColors.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartColors.tooltipBg,
                      borderColor: chartColors.tooltipBorder,
                      borderRadius: 6,
                      fontSize: 12,
                      color: chartColors.tooltipText,
                    }}
                  />
                  <Bar dataKey="count" name="Cases" radius={[0, 4, 4, 0]} barSize={20}>
                    {THREAT_DISTRIBUTION_DATA.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={
                          entry.severity === 'critical'
                            ? chartColors.critical
                            : entry.severity === 'warning'
                              ? chartColors.warning
                              : chartColors.cyan
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>
        </section>

        {/* Bottom Operational Row: Recent Analyses + Alerts */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Recent Voice Analyses
                </h2>
                <InfoTip
                  title="Recent Voice Analyses"
                  text="Latest mock recordings evaluated for synthetic markers. Click any entry to open it inside the Voice Analysis workspace."
                  align="left"
                />
              </div>
              <Link to={ROUTES.voiceAnalysis}>
                <Button variant="ghost" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                  Open Workspace
                </Button>
              </Link>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-[12.5px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Recording</th>
                    <th className="px-3 py-2.5 font-medium">Synthetic Prob.</th>
                    <th className="px-3 py-2.5 font-medium">Classification</th>
                    <th className="px-4 py-2.5 text-right font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {RECENT_VOICE_ANALYSES.map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => navigate(ROUTES.voiceAnalysis, { state: { selectedId: rec.id } })}
                      className="cursor-pointer transition-colors hover:bg-et-elevated/70"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-et-text">{rec.title}</p>
                        <p className="font-mono text-[10.5px] text-et-text-muted tabular">
                          {rec.id} · {rec.duration}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono font-medium text-et-text tabular">
                        {rec.syntheticProbability.toFixed(1)}%
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            rec.classification === 'Potentially Synthetic'
                              ? 'critical'
                              : rec.classification === 'Inconclusive'
                                ? 'warning'
                                : 'success'
                          }
                          dot
                        >
                          {rec.classification}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-et-text-muted tabular">
                        {rec.date}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="flex flex-col justify-between lg:col-span-4">
            <div>
              <CardHeader className="px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[13.5px] font-semibold text-et-text">Security Alerts</h2>
                  <InfoTip
                    title="Security Alerts"
                    text="Priority notifications raised when high synthetic probability, missing callbacks, or verification changes occur."
                  />
                </div>
              </CardHeader>
              <div className="divide-y divide-et-border">
                {RECENT_ALERTS.map((alert) => (
                  <div key={alert.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'font-mono text-[10px] font-medium uppercase',
                          alert.severity === 'critical'
                            ? 'text-et-critical'
                            : alert.severity === 'warning'
                              ? 'text-et-warning'
                              : 'text-et-cyan'
                        )}
                      >
                        {alert.module}
                      </span>
                      <span className="font-mono text-[10px] text-et-text-muted tabular">
                        {alert.time}
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] font-medium text-et-text">{alert.title}</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-et-text-secondary">
                      {alert.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Compact Account Status Strip */}
            <div className="flex items-center justify-between border-t border-et-border bg-et-secondary px-4 py-2.5 text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 text-et-text-secondary">
                <ShieldCheck className="h-3.5 w-3.5 text-et-success" aria-hidden="true" />
                <span>{user?.securityLevel ?? 'Enhanced Tier 2'}</span>
              </span>
              <Link to={ROUTES.profile} className="font-medium text-et-cyan hover:text-et-sky">
                Settings
              </Link>
            </div>
          </Card>
        </section>

        <p className="text-[11px] text-et-text-muted">
          Demonstration environment using synthetic mock metrics. Probabilistic detection indicators
          do not independently establish fraud.
        </p>
      </div>
    </AppLayout>
  );
}

