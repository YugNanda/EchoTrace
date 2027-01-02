import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { EchoTraceLogo } from '@/components/brand/EchoTraceLogo';
import { TechnicalCanvas } from '@/components/ui/TechnicalCanvas';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AuthSignalVisual } from '@/components/auth/AuthSignalVisual';
import { AUTH_TRUST_INDICATORS } from '@/data/mockPhase1';
import { useLanguage } from '@/hooks/useLanguage';
import { ROUTES } from '@/constants';

interface AuthLayoutProps {
  children: ReactNode;
  panelTitle: string;
  panelDescription: string;
}

export function AuthLayout({ children, panelTitle, panelDescription }: AuthLayoutProps) {
  const { t } = useLanguage();
  return (
    <div className="grid min-h-screen bg-et-bg lg:grid-cols-12">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-et-border bg-et-secondary p-9 lg:col-span-5 lg:flex xl:p-11">
        <TechnicalCanvas mode="signal" intensity="low" />

        <div className="relative z-10">
          <Link to={ROUTES.home} className="inline-flex">
            <EchoTraceLogo size="md" subtitle="Voice Fraud Intelligence" />
          </Link>

          <div className="mt-12 max-w-md">
            <div className="inline-flex items-center gap-2 rounded border border-et-border bg-et-surface px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] text-et-text-secondary uppercase">
              <ShieldCheck className="h-3.5 w-3.5 text-et-cyan" aria-hidden="true" />
              <span>{t.auth.protectedPerimeter}</span>
            </div>

            <h1 className="mt-4 text-[26px] leading-[1.2] font-semibold tracking-[-0.025em] text-et-text">
              {panelTitle}
            </h1>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-et-text-secondary">
              {panelDescription}
            </p>
          </div>
        </div>

        <div className="relative z-10 space-y-4">
          <AuthSignalVisual />

          <div className="grid grid-cols-3 gap-2">
            {AUTH_TRUST_INDICATORS.map((item) => (
              <div
                key={item.label}
                className="rounded-md border border-et-border bg-et-surface/95 px-3 py-2"
              >
                <p className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                  {item.label}
                </p>
                <p className="mt-0.5 text-[12px] font-medium text-et-text">{item.value}</p>
              </div>
            ))}
          </div>

          <p className="text-[11px] leading-relaxed text-et-text-muted">
            Protected EchoTrace workspace. Voiceprint frequency signatures stay private per account
            inside your browser.
          </p>
        </div>
      </aside>

      <main className="relative flex flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-14">
        <div className="flex items-center justify-between gap-2">
          <Link
            to={ROUTES.home}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-et-text-secondary transition-colors hover:text-et-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.common.backToHome}</span>
          </Link>

          <div className="flex items-center gap-1.5">
            <LanguageSwitcher compact />
            <ThemeToggle compact />
            <Link to={ROUTES.home} className="lg:hidden">
              <EchoTraceLogo size="sm" showWordmark={false} />
            </Link>
          </div>
        </div>

        <div className="mx-auto my-8 w-full max-w-[420px]">{children}</div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-et-border/70 pt-4 text-[11px] text-et-text-muted">
          <span>EchoTrace Security Interface</span>
          <span className="font-mono">Phase 2 · Core Operations</span>
        </div>
      </main>
    </div>
  );
}
