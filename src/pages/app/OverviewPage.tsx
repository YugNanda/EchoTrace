import { useCallback, useEffect, useState } from 'react';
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
import { BackendStatusBanner } from '@/components/ui/BackendStatusBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoTip } from '@/components/ui/InfoTip';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { useTheme } from '@/hooks/useTheme';
import { riskApi } from '@/lib/riskApi';
import { loadUserAnalyses } from '@/lib/userStore';
import { loadVoiceprints } from '@/lib/voiceprint';
import type { OverviewResponse } from '@/types/riskIntel';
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
  const { t } = useLanguage();
  const { theme } = useTheme();

  const [live, setLive] = useState<OverviewResponse | null>(null);
  const [online, setOnline] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await riskApi.overview();
      setLive(data);
      setOnline(true);
      setApiError(null);
    } catch (err) {
      setOnline(false);
      setApiError(err instanceof Error ? err.message : 'Backend unavailable');
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const userEmail = user?.email ?? '';
  const userAnalyses = loadUserAnalyses(userEmail);
  const userVoiceprints = loadVoiceprints(userEmail);
  const highRiskLocal = userAnalyses.filter((r) => r.syntheticProbability >= 55);

  const kpis = [
    {
      id: 'total-analyses' as const,
      label: t.overview.kpiVoiceAnalyses,
      value: String(userAnalyses.length),
      change: 'Live',
      trend: 'up' as const,
      period: t.overview.kpiVoiceAnalysesPeriod,
      info: 'Actual count of call recordings you uploaded and analyzed in Voice Analysis.',
    },
    {
      id: 'threats-detected' as const,
      label: t.overview.kpiHighRisk,
      value: String(highRiskLocal.length),
      change: highRiskLocal.length > 0 ? t.common.flagged : t.common.clean,
      trend: highRiskLocal.length > 0 ? ('up' as const) : ('down' as const),
      period: t.overview.kpiHighRiskPeriod,
      info: 'Uploaded calls crossing the elevated fraud probability threshold.',
    },
    {
      id: 'high-risk' as const,
      label: t.overview.kpiVoiceprints,
      value: `${userVoiceprints.length} / 5`,
      change: userVoiceprints.length > 0 ? t.common.enrolled : t.common.empty,
      trend: 'up' as const,
      period: t.overview.kpiVoiceprintsPeriod,
      info: 'Enrolled acoustic frequency profiles used for real-time voice mismatch checks.',
    },
    {
      id: 'protected-tx' as const,
      label: t.overview.kpiSttEngine,
      value: online ? t.common.active : t.common.local,
      change: online ? 'Gemini' : 'Fallback',
      trend: 'up' as const,
      period: t.overview.kpiSttEnginePeriod,
      info: 'Indicates live connection to EchoTrace FastAPI NLP & Gemini Speech-to-Text across English, Hindi, Bengali, Tamil, and Punjabi.',
    },
  ];

  const threatData = live?.threatDistribution ?? [];
  const alerts =
    live?.recentAlerts && live.recentAlerts.length > 0
      ? live.recentAlerts
      : highRiskLocal.slice(0, 4).map((rec) => ({
          id: rec.id,
          title: rec.title,
          detail: `Risk score ${rec.syntheticProbability.toFixed(0)}/100 (${rec.classification})`,
          time: rec.date,
          severity: 'critical' as const,
          module: 'Voice Analysis',
        }));

  const timelineData = userAnalyses
    .slice(0, 7)
    .reverse()
    .map((rec, idx) => ({
      day: `#${idx + 1}`,
      analyses: 1,
      flagged: rec.syntheticProbability >= 55 ? 1 : 0,
    }));

  const chartColors =
    theme === 'catppuccin-latte'
      ? {
          grid: '#abb3c4',
          axis: '#3e435a',
          cyan: '#1e6b75',
          critical: '#9e374c',
          warning: '#8f5e14',
          tooltipBg: '#d5dae4',
          tooltipBorder: '#969fb3',
          tooltipText: '#262a3b',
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
    <AppLayout title={t.overview.title} breadcrumb={t.overview.breadcrumb}>
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={live?.storageMode}
          error={apiError}
          onRetry={() => void loadOverview()}
          engineNote={
            live
              ? `${live.graphStats.engine} · ${live.graphStats.fraudRingsDetected} active fraud ring(s)`
              : undefined
          }
        />

        {/* Top KPI Row */}
        <section
          aria-label="Key security metrics"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
        >
          {kpis.map((kpi) => {
            const Icon = KPI_ICONS[kpi.id];
            const isPositive =
              kpi.id === 'threats-detected' ? kpi.trend === 'down' : kpi.trend === 'up';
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
                      isPositive || live ? 'text-et-success' : 'text-et-warning'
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

        {/* Primary Analytics Row */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  {t.overview.timelineTitle}
                </h2>
                <InfoTip
                  title={t.overview.timelineTitle}
                  text="Tracks daily evaluated audio sessions alongside flagged anomalies so teams can spot impersonation surges."
                  align="left"
                />
              </div>
              <span className="font-mono text-[10.5px] text-et-text-muted">Live</span>
            </CardHeader>
            <CardBody className="h-[250px] p-4">
              {timelineData.length === 0 ? (
                <EmptyState
                  title={t.overview.noTimelineTitle}
                  description={t.overview.noTimelineDesc}
                  action={
                    <Link to={ROUTES.voiceAnalysis}>
                      <Button variant="primary" size="sm">{t.overview.analyzeRecording}</Button>
                    </Link>
                  }
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={timelineData}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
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
              )}
            </CardBody>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">{t.overview.threatDistTitle}</h2>
                <InfoTip
                  title={t.overview.threatDistTitle}
                  text="Live breakdown of reported incidents by fraud category directly from the FastAPI database."
                  align="left"
                />
              </div>
              <span className="font-mono text-[10.5px] text-et-text-muted">
                {threatData.reduce((s, x) => s + x.count, 0)} {t.overview.incidentsSuffix}
              </span>
            </CardHeader>
            <CardBody className="h-[250px] p-4">
              {threatData.length === 0 ? (
                <EmptyState
                  title={t.overview.noThreatsTitle}
                  description={t.overview.noThreatsDesc}
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={threatData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                >
                  <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    stroke={chartColors.axis}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={116}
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
                    {threatData.map((entry) => (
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
              )}
            </CardBody>
          </Card>
        </section>

        {/* Bottom Operational Row */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  {t.overview.recentTitle}
                </h2>
                <InfoTip
                  title={t.overview.recentTitle}
                  text="Open Voice Analysis to inspect acoustic profiles, or jump into Conversation Risk Engine for live NLP scoring."
                  align="left"
                />
              </div>
              <div className="flex gap-2">
                <Link to={ROUTES.liveProtection}>
                  <Button variant="outline" size="sm">
                    {t.overview.nlpEngine}
                  </Button>
                </Link>
                <Link to={ROUTES.voiceAnalysis}>
                  <Button
                    variant="ghost"
                    size="sm"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  >
                    {t.nav.voiceAnalysis}
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-[12.5px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t.overview.colRecording}</th>
                    <th className="px-3 py-2.5 font-medium">{t.overview.colProb}</th>
                    <th className="px-3 py-2.5 font-medium">{t.overview.colClass}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{t.overview.colDate}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {userAnalyses.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState
                          title={t.overview.cleanHistoryTitle}
                          description={t.overview.cleanHistoryDesc}
                          action={
                            <div className="flex flex-wrap justify-center gap-2">
                              <Link to={ROUTES.voiceprintVault}>
                                <Button variant="secondary" size="sm">{t.nav.voiceprintVault}</Button>
                              </Link>
                              <Link to={ROUTES.voiceAnalysis}>
                                <Button variant="primary" size="sm">{t.overview.uploadRecording}</Button>
                              </Link>
                            </div>
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    userAnalyses.slice(0, 6).map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() =>
                        navigate(ROUTES.voiceAnalysis, { state: { selectedId: rec.id } })
                      }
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
                  ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="flex flex-col justify-between lg:col-span-4">
            <div>
              <CardHeader className="px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[13.5px] font-semibold text-et-text">{t.overview.alertsTitle}</h2>
                  <InfoTip
                    title={t.overview.alertsTitle}
                    text="Live operational alerts pulled from the latest reported incidents in the Risk Intelligence backend."
                  />
                </div>
              </CardHeader>
              <div className="divide-y divide-et-border">
                {alerts.map((alert) => (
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

            <div className="flex items-center justify-between border-t border-et-border bg-et-secondary px-4 py-2.5 text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 text-et-text-secondary">
                <ShieldCheck className="h-3.5 w-3.5 text-et-success" aria-hidden="true" />
                <span>{user?.securityLevel ?? 'Enhanced Tier 2'}</span>
              </span>
              <Link to={ROUTES.profile} className="font-medium text-et-cyan hover:text-et-sky">
                {t.common.settings}
              </Link>
            </div>
          </Card>
        </section>
      </div>
    </AppLayout>
  );
}
