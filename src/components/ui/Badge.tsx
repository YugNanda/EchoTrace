import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type BadgeTone = 'neutral' | 'cyan' | 'success' | 'warning' | 'critical';

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

const TONE_MAP: Record<BadgeTone, { wrapper: string; dot: string }> = {
  neutral: {
    wrapper: 'bg-[#17212D] text-[#94A3B8] border-[#253244]',
    dot: 'bg-[#64748B]',
  },
  cyan: {
    wrapper: 'bg-[#22D3EE]/10 text-[#22D3EE] border-[#22D3EE]/30',
    dot: 'bg-[#22D3EE]',
  },
  success: {
    wrapper: 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30',
    dot: 'bg-[#34D399]',
  },
  warning: {
    wrapper: 'bg-[#FBBF24]/10 text-[#FBBF24] border-[#FBBF24]/30',
    dot: 'bg-[#FBBF24]',
  },
  critical: {
    wrapper: 'bg-[#F87171]/10 text-[#F87171] border-[#F87171]/30',
    dot: 'bg-[#F87171]',
  },
};

export function Badge({ tone = 'neutral', dot = false, children, className }: BadgeProps) {
  const styles = TONE_MAP[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-medium tracking-[0.02em] whitespace-nowrap',
        styles.wrapper,
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', styles.dot)} aria-hidden="true" />}
      {children}
    </span>
  );
}

