import { CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface BackendStatusBannerProps {
  online: boolean;
  storageMode?: string;
  error?: string | null;
  onRetry?: () => void;
  engineNote?: string;
}

export function BackendStatusBanner({
  online,
  storageMode,
  error,
  onRetry,
  engineNote,
}: BackendStatusBannerProps) {
  if (!online && error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-et-border bg-et-surface px-4 py-2 text-[11.5px] text-et-text-secondary">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Info className="h-3.5 w-3.5 shrink-0 text-et-cyan" aria-hidden="true" />
          <span className="truncate sm:whitespace-normal">
            <strong className="text-et-text">Local Preview Mode</strong> · Running built-in
            client-side demo &amp; rule engine. Connect the FastAPI backend via{' '}
            <code className="font-mono text-[10.5px] text-et-cyan">VITE_RISK_API_BASE_URL</code>{' '}
            for live persistence.
          </span>
        </span>
        {onRetry && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onRetry}
            leftIcon={<RefreshCw className="h-3 w-3" />}
            className="h-7 shrink-0 px-2.5 text-[11.5px]"
          >
            Reconnect
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-et-border bg-et-surface px-4 py-2 text-[11.5px] text-et-text-secondary">
      <span className="inline-flex items-center gap-2">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-et-success" aria-hidden="true" />
        <span>
          <strong className="text-et-text">FastAPI Engine Live</strong> · Storage:{' '}
          <code className="font-mono text-et-cyan">
            {storageMode === 'mongodb' ? 'MongoDB' : 'Local Persistent JSON'}
          </code>
          {engineNote ? ` · ${engineNote}` : ''}
        </span>
      </span>
      <span className="font-mono text-[10px] text-et-text-muted uppercase">
        NLP · Risk Score · NetworkX
      </span>
    </div>
  );
}
