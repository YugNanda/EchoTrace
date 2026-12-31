import { useEffect, useState } from 'react';
import { AlertTriangle, Play, Radio, ShieldCheck, Square } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { PulseWaveform } from '@/components/ui/PulseWaveform';
import { LIVE_SIMULATION_FLAGS } from '@/data/mockPhase2';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';

function formatTimer(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function LiveProtectionPage() {
  const { pushToast } = useToast();
  const [monitoring, setMonitoring] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!monitoring) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [monitoring]);

  const toggleMonitoring = () => {
    if (monitoring) {
      setMonitoring(false);
      pushToast({
        variant: 'info',
        title: 'Simulated monitoring paused',
        description: 'No microphone or backend stream was accessed.',
      });
    } else {
      setElapsed(0);
      setMonitoring(true);
      pushToast({
        variant: 'success',
        title: 'Live simulation active',
        description: 'Displaying synthetic real-time risk indicators.',
      });
    }
  };

  const visibleFlagCount = monitoring
    ? Math.min(LIVE_SIMULATION_FLAGS.length, Math.max(1, Math.floor(elapsed / 3) + 1))
    : 0;
  const urgencyScore = monitoring ? Math.min(86, 28 + elapsed * 4) : 0;
  const financeScore = monitoring ? Math.min(91, 20 + elapsed * 5) : 0;
  const manipulationScore = monitoring ? Math.min(72, 16 + elapsed * 3) : 0;
  const overallRisk = monitoring ? Math.round((urgencyScore + financeScore + manipulationScore) / 3) : 0;

  return (
    <AppLayout title="Live Protection" breadcrumb="Call Monitoring (Simulated)">
      <div className="space-y-5">
        {/* Session Status & Control Bar */}
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-md border',
                  monitoring
                    ? 'border-et-critical/40 bg-et-critical/10 text-et-critical'
                    : 'border-et-border bg-et-secondary text-et-text-muted'
                )}
              >
                <Radio className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[15px] font-semibold text-et-text">
                    {monitoring ? 'Monitoring Active (Simulation)' : 'Monitoring Stopped'}
                  </h2>
                  <Badge tone={monitoring ? 'critical' : 'neutral'} dot>
                    {monitoring ? 'Live Demo' : 'Standby'}
                  </Badge>
                </div>
                <p className="mt-0.5 font-mono text-[11.5px] text-et-text-muted tabular">
                  Session duration: {formatTimer(elapsed)} · No microphone stream accessed
                </p>
              </div>
            </div>

            <Button
              variant={monitoring ? 'danger' : 'primary'}
              size="md"
              onClick={toggleMonitoring}
              leftIcon={
                monitoring ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />
              }
            >
              {monitoring ? 'Stop Simulation' : 'Start Live Simulation'}
            </Button>
          </div>

          <div className="mt-4 rounded-md border border-et-border bg-et-bg px-3 py-2">
            <PulseWaveform
              variant={monitoring ? (overallRisk > 65 ? 'alert' : 'caution') : 'idle'}
              height={110}
              active={monitoring}
              speed={1.25}
            />
          </div>
        </Card>

        {/* Risk Signals Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[13.5px] font-semibold text-et-text">
                  Conversation Risk Indicators
                </h3>
                <InfoTip
                  title="Risk Indicators"
                  text="Displays mock behavioral pressure scores: urgency tactics, payment demands, and emotional coercion detected during a call."
                  align="left"
                />
              </div>
              <span className="font-mono text-[11px] font-semibold text-et-text tabular">
                {overallRisk}/100
              </span>
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              {[
                { label: 'Urgency Indicators', value: urgencyScore, tone: 'warning' },
                { label: 'Financial Request Detection', value: financeScore, tone: 'critical' },
                { label: 'Emotional Manipulation', value: manipulationScore, tone: 'cyan' },
              ].map((meter) => (
                <div key={meter.label}>
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
                    <span className="font-medium text-et-text">{meter.label}</span>
                    <span className="font-mono text-[11.5px] text-et-text-secondary tabular">
                      {meter.value}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-et-elevated">
                    <div
                      className={cn(
                        'h-full transition-all duration-300',
                        meter.tone === 'critical'
                          ? 'bg-et-critical'
                          : meter.tone === 'warning'
                            ? 'bg-et-warning'
                            : 'bg-et-cyan'
                      )}
                      style={{ width: `${meter.value}%` }}
                    />
                  </div>
                </div>
              ))}

              <div className="rounded-md border border-et-border bg-et-secondary p-3 text-[12px] text-et-text-secondary">
                {monitoring ? (
                  <span className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-warning" />
                    <span>
                      Elevated persuasion pattern detected in simulation. Pause and verify the
                      caller using a pre-registered number.
                    </span>
                  </span>
                ) : (
                  <span className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-cyan" />
                    <span>Click Start Live Simulation to preview real-time risk signaling.</span>
                  </span>
                )}
              </div>
            </CardBody>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[13.5px] font-semibold text-et-text">
                  Suspicious Phrase Detection
                </h3>
                <InfoTip
                  title="Phrase Detection"
                  text="Simulated keyword & intent feed flagging secrecy demands, time pressure, and account-change requests as they appear."
                  align="left"
                />
              </div>
              <Badge tone={monitoring ? 'warning' : 'neutral'}>
                {visibleFlagCount} flagged
              </Badge>
            </CardHeader>
            <div className="divide-y divide-et-border">
              {visibleFlagCount === 0 ? (
                <div className="px-4 py-10 text-center text-[13px] text-et-text-muted">
                  No active call phrases yet. Start the live simulation to observe flagged cues.
                </div>
              ) : (
                LIVE_SIMULATION_FLAGS.slice(0, visibleFlagCount).map((flag) => (
                  <div key={flag.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={flag.riskWeight === 'High' ? 'critical' : 'warning'} dot>
                          {flag.signal}
                        </Badge>
                        <span className="font-mono text-[10.5px] text-et-text-muted tabular">
                          {flag.timestamp}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-et-text-muted uppercase">
                        {flag.riskWeight} weight
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13px] text-et-text">{flag.excerpt}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}

