import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Languages } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { cn } from '@/lib/utils';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

/**
 * Plain, borderless language toggle matching ThemeToggle.tsx.
 * When clicked, opens a clean dropdown asking which display language to use
 * across the entire webpage and real-time voice transcript (zero Google Translate).
 */
export function LanguageSwitcher({ compact = false, className }: LanguageSwitcherProps) {
  const { lang, setLang, meta, languages, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title={`${t.langSwitcher.heading}: ${meta.nativeName}`}
        aria-label={`${t.langSwitcher.heading}: ${meta.nativeName}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          'group inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full bg-transparent text-et-text-secondary transition-colors duration-150 hover:bg-et-surface/70 hover:text-et-text',
          compact ? 'px-1.5' : 'px-2 text-[12px] font-medium'
        )}
      >
        <Languages
          className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:text-et-cyan"
          aria-hidden="true"
        />
        <span className="font-mono text-[10.5px] font-medium tracking-[0.02em]">
          {meta.shortLabel}
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={t.langSwitcher.heading}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="popover-shadow fixed inset-x-3 top-16 z-50 overflow-hidden rounded-lg border border-et-border bg-et-surface sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-64"
          >
            <div className="border-b border-et-border bg-et-secondary px-3.5 py-2.5">
              <p className="text-[12.5px] font-semibold text-et-text">
                {t.langSwitcher.heading}
              </p>
              <p className="mt-0.5 text-[11px] text-et-text-muted">
                {t.langSwitcher.subheading}
              </p>
            </div>
            <div className="py-1">
              {languages.map((item) => {
                const active = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setLang(item.code);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors',
                      active
                        ? 'bg-et-elevated text-et-cyan'
                        : 'text-et-text hover:bg-et-elevated/60'
                    )}
                  >
                    <div>
                      <p className="text-[13px] font-medium leading-tight">
                        {item.nativeName}
                      </p>
                      <p className="text-[11px] text-et-text-muted">
                        {item.englishName} · {item.speechLocale}
                      </p>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

