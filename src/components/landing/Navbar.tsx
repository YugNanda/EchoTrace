import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Menu, X } from 'lucide-react';
import { EchoTraceLogo } from '@/components/brand/EchoTraceLogo';
import { Button } from '@/components/ui/Button';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { cn } from '@/lib/utils';

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();

  const navItems = [
    { label: t.nav.platform, href: '#platform' },
    { label: t.nav.protection, href: '#protection' },
    { label: t.nav.howItWorks, href: '#how-it-works' },
    { label: t.nav.security, href: '#security' },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.hash]);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full border-b transition-colors duration-200',
        scrolled
          ? 'border-et-border bg-et-bg/95 backdrop-blur-sm'
          : 'border-et-border/60 bg-et-bg'
      )}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to={ROUTES.home} aria-label="EchoTrace Home" className="shrink-0">
          <EchoTraceLogo size="sm" />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-[13px] font-medium text-et-text-secondary transition-colors hover:text-et-text"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-1.5 md:flex">
          <LanguageSwitcher compact />
          <ThemeToggle compact />
          {isAuthenticated && user ? (
            <Link
              to={ROUTES.overview}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-et-border bg-et-surface px-3 text-[12.5px] font-medium text-et-text transition-colors hover:border-et-border-strong"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-sm bg-et-cyan/15 font-mono text-[10px] font-semibold text-et-cyan">
                {user.avatarInitials}
              </span>
              <span>{t.common.dashboard}</span>
            </Link>
          ) : (
            <>
              <Link to={ROUTES.login}>
                <Button variant="ghost" size="sm" className="h-9 px-3 text-[12.5px]">
                  {t.common.signIn}
                </Button>
              </Link>
              <Link to={ROUTES.signup}>
                <Button
                  variant="primary"
                  size="sm"
                  className="h-9 px-3 text-[12.5px]"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                >
                  {t.common.getStarted}
                </Button>
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <LanguageSwitcher compact />
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-et-border bg-et-surface text-et-text"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-t border-et-border bg-et-secondary md:hidden"
          >
            <div className="space-y-1 px-4 py-3">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-md px-3 py-2 text-[13.5px] font-medium text-et-text-secondary transition-colors hover:bg-et-surface hover:text-et-text"
                >
                  {item.label}
                </a>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-et-border pt-3">
                {isAuthenticated ? (
                  <Link to={ROUTES.overview} onClick={() => setMobileOpen(false)}>
                    <Button variant="primary" className="w-full">
                      {t.common.dashboard}
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link to={ROUTES.login} onClick={() => setMobileOpen(false)}>
                      <Button variant="secondary" className="w-full">
                        {t.common.signIn}
                      </Button>
                    </Link>
                    <Link to={ROUTES.signup} onClick={() => setMobileOpen(false)}>
                      <Button variant="primary" className="w-full">
                        {t.common.getStarted}
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
