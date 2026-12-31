import { PulseWaveform } from '@/components/ui/PulseWaveform';

/**
 * Restrained moving acoustic pulse panel used on the Auth split left pane.
 */
export function AuthSignalVisual() {
  return (
    <div className="rounded-lg border border-et-border bg-et-secondary/95 p-4">
      <div className="mb-2 flex items-center justify-between font-mono text-[10px] tracking-[0.08em] text-et-text-muted uppercase">
        <span>Acoustic Reference Pulse</span>
        <span className="text-et-cyan">Nominal · Active</span>
      </div>

      <div className="rounded border border-et-border bg-et-bg px-2 py-1">
        <PulseWaveform variant="nominal" height={84} speed={0.85} />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-et-border pt-2.5 font-mono text-[10px]">
        <div>
          <p className="text-et-text-muted">Band</p>
          <p className="mt-0.5 text-et-text tabular">0.3–8.0 kHz</p>
        </div>
        <div>
          <p className="text-et-text-muted">Coherence</p>
          <p className="mt-0.5 text-et-success tabular">97.4%</p>
        </div>
        <div>
          <p className="text-et-text-muted">Frame</p>
          <p className="mt-0.5 text-et-text tabular">20 ms</p>
        </div>
      </div>
    </div>
  );
}
