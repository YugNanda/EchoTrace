import { Link } from 'react-router-dom';
import { PhoneCall } from 'lucide-react';
import { EchoTraceLogo } from '@/components/brand/EchoTraceLogo';
import { useLanguage } from '@/hooks/useLanguage';
import { BRAND, ROUTES } from '@/constants';

export function Footer() {
  const { t } = useLanguage();
  const navItems = [
    { label: t.nav.platform, href: '#platform' },
    { label: t.nav.protection, href: '#protection' },
    { label: t.nav.howItWorks, href: '#how-it-works' },
    { label: t.nav.security, href: '#security' },
  ];

  return (
    <footer className="border-t border-[#253244] bg-[#0D1119]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-start">
          <div className="max-w-sm">
            <EchoTraceLogo size="sm" subtitle={t.landing.heroBadge} />
            <p className="mt-4 text-[13px] leading-relaxed text-[#64748B]">
              {t.landing.footerDesc}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-[#64748B] uppercase">
                {t.landing.footerPlatform}
              </p>
              <ul className="mt-3 space-y-2">
                {navItems.map((item) => (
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
                {t.landing.footerAccess}
              </p>
              <ul className="mt-3 space-y-2">
                <li>
                  <Link
                    to={ROUTES.login}
                    className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                  >
                    {t.common.signIn}
                  </Link>
                </li>
                <li>
                  <Link
                    to={ROUTES.signup}
                    className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                  >
                    {t.common.createAccount}
                  </Link>
                </li>
                <li>
                  <Link
                    to={ROUTES.profile}
                    className="text-[13px] text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
                  >
                    {t.nav.securitySettings}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="font-mono text-[10.5px] font-medium tracking-[0.08em] text-[#64748B] uppercase">
                {t.landing.footerEmergency}
              </p>
              <div className="mt-3 rounded-md border border-[#253244] bg-[#121923] p-3">
                <div className="flex items-center gap-2 text-[#F8FAFC]">
                  <PhoneCall className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span className="font-mono text-[15px] font-semibold tabular">
                    {BRAND.helpline}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#64748B]">
                  {t.landing.footerHelplineDesc}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-3 border-t border-[#253244] pt-6 text-[12px] text-[#64748B] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {t.landing.footerCopy}</p>
          <p className="font-mono text-[11px]">{t.landing.footerNote}</p>
        </div>
      </div>
    </footer>
  );
}

