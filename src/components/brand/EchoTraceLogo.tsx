import { cn } from '@/lib/utils';

interface EchoTraceLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 28, text: 'text-[15px]', gap: 'gap-2.5' },
  md: { icon: 34, text: 'text-[17px]', gap: 'gap-3' },
  lg: { icon: 42, text: 'text-[20px]', gap: 'gap-3.5' },
} as const;

/**
 * EchoTrace circular boundary brand mark:
 * Theme-aware via CSS variables across Rosé Pine Dawn, Catppuccin Latte, and Obsidian Dark.
 */
export function EchoTraceLogo({
  size = 'md',
  showWordmark = true,
  subtitle,
  className,
}: EchoTraceLogoProps) {
  const cfg = SIZE_MAP[size];

  return (
    <span className={cn('inline-flex items-center select-none', cfg.gap, className)}>
      <svg
        width={cfg.icon}
        height={cfg.icon}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle
          cx="20"
          cy="20"
          r="18.25"
          style={{ fill: 'var(--bg-secondary)', stroke: 'var(--border-subtle)' }}
          strokeWidth="1.25"
        />
        <path
          d="M20 4.5C28.56 4.5 35.5 11.44 35.5 20C35.5 24.48 33.6 28.52 30.56 31.35"
          style={{ stroke: 'var(--accent-primary)' }}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle
          cx="20"
          cy="20"
          r="12.5"
          style={{ stroke: 'var(--border-subtle)' }}
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        <path
          d="M10.5 20H13.6L15.4 14.5L17.9 25.5L20.5 11.8L23 27L25.4 16.5L27.2 20H29.5"
          style={{ stroke: 'var(--text-primary)' }}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="4.5" r="1.5" style={{ fill: 'var(--accent-primary)' }} />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-semibold tracking-[-0.025em] text-et-text', cfg.text)}>
            Echo<span className="text-et-cyan">Trace</span>
          </span>
          {subtitle && (
            <span className="mt-1 font-mono text-[10px] tracking-[0.08em] text-et-text-muted uppercase">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
