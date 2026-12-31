import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react';
import type { ToastMessage } from '@/types';
import { cn } from '@/lib/utils';

interface ToastContextValue {
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES = {
  info: {
    border: 'border-[#38BDF8]/35',
    icon: Info,
    iconColor: 'text-[#38BDF8]',
  },
  success: {
    border: 'border-[#34D399]/35',
    icon: CheckCircle2,
    iconColor: 'text-[#34D399]',
  },
  warning: {
    border: 'border-[#FBBF24]/35',
    icon: AlertTriangle,
    iconColor: 'text-[#FBBF24]',
  },
  critical: {
    border: 'border-[#F87171]/35',
    icon: ShieldAlert,
    iconColor: 'text-[#F87171]',
  },
} as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  const value = useMemo(() => ({ pushToast }), [pushToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-full sm:max-w-sm"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const style = VARIANT_STYLES[toast.variant];
            const Icon = style.icon;
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  'pointer-events-auto flex items-start gap-3 rounded-md border bg-[#121923] px-3.5 py-3 shadow-xl shadow-black/40',
                  style.border
                )}
              >
                <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconColor)} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-[#F8FAFC]">{toast.title}</p>
                  {toast.description && (
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#94A3B8]">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded p-0.5 text-[#64748B] transition-colors hover:text-[#F8FAFC]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}

