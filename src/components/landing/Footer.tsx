import { Link } from 'react-router-dom';
import { PhoneCall } from 'lucide-react';
import { EchoTraceLogo } from '@/components/brand/EchoTraceLogo';
import { BRAND, LANDING_NAV_ITEMS, ROUTES } from '@/constants';

export function Footer() {
  return (
    <footer className="border-t border-[#253244] bg-[#0D1119]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-sm">
            <EchoTraceLogo size="sm" subtitle="Voice Fraud Intelligence" />
            <p className="mt-4 text-[13px] leading-relaxed text-[#64748B]">
              Enterprise-grade interface for synthetic voice inspection, social-engineering risk
              assessment, and structured fraud response.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-[#64748B] uppercase">
                Platform
              </p>
              <ul className="mt-3 space-y-2">
                {LANDING_NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-[#64748B] uppercase">
                Access
              </p>
              <ul className="mt-3 space-y-2">
                <li>
                  <Link
                    to={ROUTES.login}
                    className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                  >
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link
                    to={ROUTES.signup}
                    className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                  >
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link
                    to={ROUTES.profile}
                    className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                  >
                    Account Profile
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-[#64748B] uppercase">
                Emergency (India)
              </p>
              <div className="mt-3 rounded-md border border-[#253244] bg-[#121923] p-3">
                <div className="flex items-center gap-2 text-[#F8FAFC]">
                  <PhoneCall className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span className="font-mono text-[15px] font-semibold tabular">
                    {BRAND.helpline}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#64748B]">
                  National Cyber Crime Helpline. Report financial fraud immediately.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-3 border-t border-[#253244] pt-6 text-[12px] text-[#64748B] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {BRAND.name}. Frontend demonstration environment.</p>
          <p className="font-mono text-[11px]">
            Simulated data only · Not affiliated with any government portal
          </p>
        </div>
      </div>
    </footer>
  );
}

