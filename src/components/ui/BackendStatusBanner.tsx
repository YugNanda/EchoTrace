import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-et-warning/45 bg-et-warning/10 px-4 py-2.5 text-[12px]">
        <span className="flex items-start gap-2 text-et-text">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-et-warning" aria-hidden="true" />
          <span>
            <strong>Offline Fallback Mode:</strong> {error} Showing local preview until the API
            comes online.
          </span>
        </span>
        {onRetry && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry API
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
