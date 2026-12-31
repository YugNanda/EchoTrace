import type { ReactNode } from 'react';
import { SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      <span className="flex h-10 w-10 items-center justify-center rounded-md border border-et-border bg-et-secondary text-et-text-muted">
        {icon ?? <SearchX className="h-4 w-4" aria-hidden="true" />}
      </span>
      <p className="mt-3 text-[13.5px] font-semibold text-et-text">{title}</p>
      <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-et-text-secondary">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

