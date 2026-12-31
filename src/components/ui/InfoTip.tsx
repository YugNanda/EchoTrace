import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

interface InfoTipProps {
  title?: string;
  text: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

/**
 * Compact (i) contextual explanation trigger for dashboard cards and signals.
 * Supports both hover and click for desktop + touch accessibility.
 */
export function InfoTip({ title, text, align = 'right', className }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-label={title ? `About ${title}` : 'More information'}
        className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-et-text-muted transition-colors hover:bg-et-elevated hover:text-et-cyan"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="tooltip"
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 2, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={cn(
              'popover-shadow fixed inset-x-4 bottom-4 z-50 rounded-md border border-et-border bg-et-surface p-3 text-left sm:inset-auto sm:top-full sm:bottom-auto sm:z-40 sm:mt-1.5 sm:w-60 sm:max-w-[calc(100vw-2rem)] sm:p-2.5 sm:absolute',
              align === 'left'
                ? 'sm:left-0'
                : align === 'center'
                  ? 'sm:left-1/2 sm:-translate-x-1/2'
                  : 'sm:right-0'
            )}
          >
            {title && (
              <p className="font-mono text-[10px] font-semibold tracking-[0.06em] text-et-cyan uppercase">
                {title}
              </p>
            )}
            <p className={cn('text-[11.5px] leading-relaxed text-et-text-secondary', title && 'mt-1')}>
              {text}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

