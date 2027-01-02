import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Radio, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { DecryptedText } from '@/components/ui/DecryptedText';
import { InfoTip } from '@/components/ui/InfoTip';
import { PulseWaveform } from '@/components/ui/PulseWaveform';
import { HERO_SIGNAL_PROFILES } from '@/data/mockPhase1';
import { cn } from '@/lib/utils';

const PIPELINE_STAGES = [
  { code: '01', label: 'Spectral' },
  { code: '02', label: 'Vocoder' },
  { code: '03', label: 'Identity' },
  { code: '04', label: 'Advisory' },
];

export function HeroSignalPanel() {
  const [activeId, setActiveId] = useState<'authentic' | 'synthetic'>('synthetic');

  const profile =
    HERO_SIGNAL_PROFILES.find((item) => item.id === activeId) ?? HERO_SIGNAL_PROFILES[0];

  const isCritical = profile.verdictTone === 'critical';

  return (
    <div className="overflow-hidden rounded-lg border border-et-border bg-et-secondary">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-et-border bg-et-surface px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Radio className="h-3.5 w-3.5 text-et-cyan" aria-hidden="true" />
          <span className="font-mono text-[10.5px] font-medium tracking-[0.06em] text-et-text uppercase">
            Signal Pulse Monitor
          </span>
          <InfoTip
            title="Live Pulse Frame"
            text="A moving simulated oscilloscope representing harmonic rhythm and phase continuity. Toggle Sample A or B to compare an authentic baseline against a flagged synthetic pulse."
            align="left"
          />
        </div>

        <div
          role="tablist"
          aria-label="Select sample acoustic profile"
          className="inline-flex rounded border border-et-border bg-et-bg p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeId === 'authentic'}
            onClick={() => setActiveId('authentic')}
            className={cn(
              'cursor-pointer rounded-sm px-2.5 py-1 font-mono text-[10.5px] transition-colors',
              activeId === 'authentic'
                ? 'bg-et-elevated text-et-success'
                : 'text-et-text-muted hover:text-et-text-secondary'
            )}
          >
            Sample A
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeId === 'synthetic'}
            onClick={() => setActiveId('synthetic')}
            className={cn(
              'cursor-pointer rounded-sm px-2.5 py-1 font-mono text-[10.5px] transition-colors',
              activeId === 'synthetic'
                ? 'bg-et-elevated text-et-critical'
                : 'text-et-text-muted hover:text-et-text-secondary'
            )}
          >
            Sample B
          </button>
        </div>
      </div>

      <div className="p-4">
        {/* Verdict */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11.5px] font-medium text-et-text-secondary">{profile.label}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              {isCritical ? (
                <AlertTriangle className="h-3.5 w-3.5 text-et-critical" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-et-success" aria-hidden="true" />
              )}
              <span
                className={cn(
                  'text-[15px] font-semibold tracking-[-0.015em]',
                  isCritical ? 'text-et-critical' : 'text-et-success'
                )}
              >
                {profile.classification}
              </span>
            </div>
          </div>
          <Badge tone={isCritical ? 'critical' : 'success'} dot>
            {isCritical ? 'Verify Out-of-Band' : 'Baseline Match'}
          </Badge>
        </div>

        {/* Continuous moving pulse trace */}
        <div className="mt-3 rounded-md border border-et-border bg-et-bg px-3 py-2.5">
          <div className="mb-1 flex items-center justify-between font-mono text-[9.5px] tracking-[0.05em] text-et-text-muted uppercase">
            <span>Acoustic Pulse Trace</span>
            <span className="tabular">48 kHz · Live Sweep</span>
          </div>
          <PulseWaveform
            variant={isCritical ? 'alert' : 'nominal'}
            height={104}
            speed={isCritical ? 1.25 : 0.92}
          />
          <div className="mt-1 flex items-center justify-between font-mono text-[9.5px] text-et-text-muted tabular">
            <span>-04.0s</span>
            <span>-02.0s</span>
            <span>00.0s</span>
          </div>
        </div>

        {/* Compact metrics */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="rounded-md border border-et-border bg-et-surface px-2 py-2 sm:px-3">
            <p className="truncate font-mono text-[9px] tracking-[0.03em] text-et-text-muted uppercase sm:text-[9.5px]">
              Synthetic Prob.
            </p>
            <p
              className={cn(
                'mt-0.5 font-mono text-[14px] font-semibold tabular sm:text-[16px]',
                isCritical ? 'text-et-critical' : 'text-et-success'
              )}
            >
              {profile.syntheticProbability.toFixed(1)}%
            </p>
          </div>
          <div className="rounded-md border border-et-border bg-et-surface px-2 py-2 sm:px-3">
            <p className="truncate font-mono text-[9px] tracking-[0.03em] text-et-text-muted uppercase sm:text-[9.5px]">
              Confidence
            </p>
            <p className="mt-0.5 font-mono text-[14px] font-semibold text-et-text tabular sm:text-[16px]">
              {profile.confidence.toFixed(1)}%
            </p>
          </div>
          <div className="rounded-md border border-et-border bg-et-surface px-2 py-2 sm:px-3">
            <p className="truncate font-mono text-[9px] tracking-[0.03em] text-et-text-muted uppercase sm:text-[9.5px]">
              Eval Window
            </p>
            <p className="mt-0.5 font-mono text-[14px] font-semibold text-et-cyan tabular sm:text-[16px]">
              {profile.latencyMs}ms
            </p>
          </div>
        </div>

        {/* Signal rows (top 3 for cleaner height) */}
        <div className="mt-3 divide-y divide-et-border rounded-md border border-et-border bg-et-surface">
          {profile.indicators.slice(0, 3).map((ind) => (
            <div
              key={ind.id}
              className="flex items-center justify-between gap-2 px-3 py-2 text-[11.5px]"
            >
              <span className="truncate font-medium text-et-text">{ind.label}</span>
              <span
                className={cn(
                  'shrink-0 font-mono text-[11.5px] font-medium tabular',
                  ind.status === 'critical'
                    ? 'text-et-critical'
                    : ind.status === 'caution'
                      ? 'text-et-warning'
                      : 'text-et-success'
                )}
              >
                {ind.value}
              </span>
            </div>
          ))}
        </div>

        {/* Verification stages */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {PIPELINE_STAGES.map((stage) => (
            <div
              key={stage.code}
              className="rounded border border-et-cyan/30 bg-et-elevated px-2 py-1.5"
            >
              <p className="font-mono text-[9px] text-et-cyan tabular">{stage.code}</p>
              <p className="truncate text-[10.5px] font-medium text-et-text">{stage.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-et-border pt-2.5 text-[10.5px] text-et-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-et-cyan" aria-hidden="true" />
            <span>Probabilistic indicator · visual reference</span>
          </span>
          <DecryptedText
            text={isCritical ? 'SIG:ANOM-91F' : 'SIG:BASE-08A'}
            active
            className="text-[10px] text-et-text-secondary"
          />
        </div>
      </div>
    </div>
  );
}
