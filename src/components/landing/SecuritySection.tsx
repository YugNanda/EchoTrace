import { Link } from 'react-router-dom';
import { ArrowRight, Info, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SECURITY_POSTURE_ITEMS } from '@/data/mockPhase1';
import { ROUTES } from '@/constants';

export function SecuritySection() {
  return (
    <section
      id="security"
      className="border-t border-et-border bg-et-bg py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left column */}
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[#22D3EE] uppercase">
              Security & Governance
            </p>
            <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.025em] text-[#F8FAFC] sm:text-[34px]">
              Built for verifiable judgment under pressure.
            </h2>
            <p className="mt-3 text-[14.5px] leading-relaxed text-[#94A3B8]">
              Security tools fail when they over-promise certainty. EchoTrace surfaces clear
              probabilities, auditable context, and structured verification steps so people and
              finance teams stay in control.
            </p>

            <div className="mt-6 rounded-md border border-[#253244] bg-[#121923] p-4">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
                <p className="text-[12.5px] leading-relaxed text-[#94A3B8]">
                  <span className="font-medium text-[#F8FAFC]">Important Notice:</span> This
                  interface is a frontend demonstration using synthetic mock data. It does not
                  perform live audio processing, AI inference, or cryptographic credential
                  verification.
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link to={ROUTES.login}>
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Sign In to Demo
                </Button>
              </Link>
              <Link to={ROUTES.signup}>
                <Button variant="secondary" size="lg">
                  Create Account
                </Button>
              </Link>
            </div>
          </div>

          {/* Right column posture grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {SECURITY_POSTURE_ITEMS.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-[#253244] bg-[#121923] p-5"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded border border-[#34D399]/30 bg-[#34D399]/10 text-[#34D399]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-[14.5px] font-semibold text-[#F8FAFC]">{item.label}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#94A3B8]">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

