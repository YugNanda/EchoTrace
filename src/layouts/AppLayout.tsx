import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FileWarning,
  Fingerprint,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { AudioWaveform, Bell, ChevronRight } from 'lucide-react';
import { EchoTraceLogo } from '@/components/brand/EchoTraceLogo';
import { ProfileDropdown } from '@/components/profile/ProfileDropdown';
import { Badge } from '@/components/ui/Badge';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { APP_NAV_ITEMS, BRAND, ROUTES } from '@/constants';
import { loadUserAnalyses } from '@/lib/userStore';
import { loadVoiceprints } from '@/lib/voiceprint';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';

const NAV_ICON_MAP = {
  LayoutDashboard,
  Fingerprint,
  AudioWaveform,
  Radio,
  UserCheck,
  ShieldAlert,
  FileWarning,
  Network,
  PhoneCall,
  Settings,
} as const;

interface AppLayoutProps {
  title: string;
  breadcrumb?: string;
  children: ReactNode;
}

export function AppLayout({ title, breadcrumb, children }: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut, backendStatus } = useAuth();
  const { t } = useLanguage();
  const { pushToast } = useToast();

  const NAV_LABEL_MAP: Record<string, string> = {
    overview: t.nav.overview,
    'voiceprint-vault': t.nav.voiceprintVault,
    'voice-analysis': t.nav.voiceAnalysis,
    'live-protection': t.nav.liveProtection,
    'identity-verification': t.nav.identityVerification,
    'risk-assessment': t.nav.riskAssessment,
    'incident-reports': t.nav.incidentReports,
    'cyber-cell': t.nav.cyberCell,
    'emergency-support': t.nav.emergencySupport,
    'security-settings': t.nav.securitySettings,
  };

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setSearchOpen(false);
        setHelpOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = APP_NAV_ITEMS.filter(
      (item) => {
        const localized = NAV_LABEL_MAP[item.id] ?? item.label;
        return !q || localized.toLowerCase().includes(q) || item.label.toLowerCase().includes(q);
      }
    ).map((item) => ({
      type: 'Module' as const,
      label: NAV_LABEL_MAP[item.id] ?? item.label,
      meta: t.nav.workspace,
      path: item.path,
    }));

    const userEmail = user?.email ?? '';
    const records = loadUserAnalyses(userEmail)
      .filter(
        (rec) =>
          !q ||
          rec.title.toLowerCase().includes(q) ||
          rec.id.toLowerCase().includes(q) ||
          rec.fileName.toLowerCase().includes(q)
      )
      .map((rec) => ({
        type: 'Analysis' as const,
        label: rec.title,
        meta: `${rec.id} · ${rec.classification}`,
        path: ROUTES.voiceAnalysis,
      }));

    const voiceprints = loadVoiceprints(userEmail)
      .filter(
        (vp) =>
          !q ||
          vp.name.toLowerCase().includes(q) ||
          vp.relationship.toLowerCase().includes(q) ||
          vp.id.toLowerCase().includes(q)
      )
      .map((vp) => ({
        type: 'Voiceprint' as const,
        label: `${vp.name} (${vp.relationship})`,
        meta: `${vp.signature.fundamentalFreqHz} Hz · Trusted Voice`,
        path: ROUTES.voiceprintVault,
      }));

    return [...pages, ...voiceprints, ...records].slice(0, 9);
  }, [searchQuery, user?.email]);

  if (!user) return null;

  const handleSignOut = () => {
    signOut();
    pushToast({
      variant: 'info',
      title: 'Signed out',
      description: 'Local EchoTrace demonstration session cleared.',
    });
    navigate(ROUTES.login, { replace: true });
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav aria-label="Workspace navigation" className="flex-1 space-y-1 px-2.5 py-3">
      {APP_NAV_ITEMS.map((item) => {
        const Icon = NAV_ICON_MAP[item.icon];
        const localizedLabel = NAV_LABEL_MAP[item.id] ?? item.label;
        return (
          <NavLink
            key={item.id}
            to={item.path}
            title={isCollapsed ? localizedLabel : undefined}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-[13px] font-medium transition-colors',
                isActive
                  ? 'border-et-cyan/35 bg-et-elevated text-et-text'
                  : 'border-transparent text-et-text-secondary hover:bg-et-surface hover:text-et-text',
                isCollapsed && 'justify-center px-0'
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    isActive ? 'text-et-cyan' : 'text-et-text-muted group-hover:text-et-text-secondary'
                  )}
                  aria-hidden="true"
                />
                {!isCollapsed && (
                  <span className="truncate">{localizedLabel}</span>
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  const renderSidebarFooter = (isCollapsed: boolean) => (
    <div className="border-t border-et-border p-2.5">
      {!isCollapsed && (
        <div className="mb-2 flex items-center gap-2.5 rounded-md border border-et-border bg-et-surface px-2.5 py-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-et-cyan/30 bg-et-bg font-mono text-[10.5px] font-semibold text-et-cyan">
            {user.avatarInitials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-medium text-et-text">{user.fullName}</p>
            <p className="flex items-center gap-1 font-mono text-[10px] text-et-success">
              <span className="h-1.5 w-1.5 rounded-full bg-et-success" aria-hidden="true" />
              <span>{t.common.verifiedDemo}</span>
            </p>
          </div>
        </div>
      )}
      <div className={cn('flex gap-1', isCollapsed ? 'flex-col items-center' : 'flex-row')}>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          title={t.common.help}
          className={cn(
            'flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-et-border bg-et-bg px-2 text-[11.5px] text-et-text-secondary transition-colors hover:border-et-border-strong hover:text-et-text',
            isCollapsed ? 'w-9' : 'flex-1'
          )}
        >
          <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>{t.common.help}</span>}
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          title={t.common.signOut}
          className={cn(
            'flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-et-border bg-et-bg px-2 text-[11.5px] text-et-critical transition-colors hover:border-et-critical/40 hover:bg-et-critical/10',
            isCollapsed ? 'w-9' : 'flex-1'
          )}
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!isCollapsed && <span>{t.common.logout}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-et-bg text-et-text">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-et-border bg-et-secondary transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[68px]' : 'w-[238px]'
        )}
      >
        <div
          className={cn(
            'flex h-14 items-center border-b border-et-border px-3.5',
            collapsed ? 'justify-center' : 'justify-between'
          )}
        >
          <Link to={ROUTES.overview} aria-label="EchoTrace Overview">
            <EchoTraceLogo size="sm" showWordmark={!collapsed} />
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="cursor-pointer rounded p-1 text-et-text-muted transition-colors hover:bg-et-surface hover:text-et-text"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {collapsed && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="cursor-pointer rounded p-1.5 text-et-text-muted transition-colors hover:bg-et-surface hover:text-et-text"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {renderNavLinks(collapsed)}
        {renderSidebarFooter(collapsed)}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-64 flex-col border-r border-et-border bg-et-secondary"
            >
              <div className="flex h-14 items-center justify-between border-b border-et-border px-4">
                <EchoTraceLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation"
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderNavLinks(false)}
              {renderSidebarFooter(false)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-et-border bg-et-secondary/95 px-3 backdrop-blur-sm sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-et-border bg-et-surface text-et-text lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="min-w-0">
              <div className="hidden items-center gap-1.5 text-[11px] text-et-text-muted sm:flex">
                <span>EchoTrace</span>
                <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{breadcrumb ?? t.nav.workspace}</span>
              </div>
              <h1 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-et-text sm:text-[14.5px]">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Global search button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 cursor-pointer items-center gap-2 rounded-md border border-et-border bg-et-bg px-3 text-[12px] text-et-text-muted transition-colors hover:border-et-border-strong hover:text-et-text md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.common.search}</span>
              <kbd className="rounded border border-et-border bg-et-surface px-1.5 py-0.5 font-mono text-[9.5px]">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-et-border bg-et-surface text-et-text-secondary md:hidden"
            >
              <Search className="h-3.5 w-3.5" />
            </button>

            {/* Backend Connection Status */}
            <Badge
              tone={backendStatus === 'connected' ? 'success' : 'neutral'}
              dot
              className="hidden xl:inline-flex"
            >
              {backendStatus === 'connected' ? t.common.liveApi : t.common.demoMode}
            </Badge>

            {/* Borderless Language Switcher (same clean style as Theme toggle) */}
            <LanguageSwitcher compact />

            {/* Theme toggle */}
            <ThemeToggle compact />

            {/* Notification Center */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-et-border bg-et-surface text-et-text-secondary transition-colors hover:border-et-border-strong hover:text-et-text"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-et-critical"
                />
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="popover-shadow fixed inset-x-3 top-16 z-50 overflow-hidden rounded-lg border border-et-border bg-et-surface sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80"
                  >
                    <div className="flex items-center justify-between border-b border-et-border bg-et-secondary px-3.5 py-2.5">
                      <span className="text-[12.5px] font-semibold text-et-text">
                        {t.nav.securityAlerts}
                      </span>
                      <span className="font-mono text-[10px] text-et-text-muted">{t.nav.liveFeed}</span>
                    </div>
                    <div className="divide-y divide-et-border">
                      {loadUserAnalyses(user.email).filter((r) => r.syntheticProbability >= 55).length === 0 ? (
                        <div className="px-4 py-6 text-center text-[12px] text-et-text-muted">
                          {t.nav.noAlerts}
                        </div>
                      ) : (
                        loadUserAnalyses(user.email)
                          .filter((r) => r.syntheticProbability >= 55)
                          .slice(0, 4)
                          .map((rec) => (
                            <div key={rec.id} className="px-3.5 py-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-medium text-et-critical uppercase">
                                  Voice Analysis
                                </span>
                                <span className="font-mono text-[10px] text-et-text-muted tabular">
                                  {rec.date}
                                </span>
                              </div>
                              <p className="mt-1 text-[12.5px] font-medium text-et-text">
                                {rec.title}
                              </p>
                              <p className="mt-0.5 text-[11.5px] leading-snug text-et-text-secondary">
                                Risk: {rec.syntheticProbability.toFixed(0)}/100 · {rec.classification}
                              </p>
                            </div>
                          ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <ProfileDropdown
              user={user}
              onOpenSettings={() => navigate(ROUTES.profile)}
              onSignOut={handleSignOut}
            />
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 p-3 sm:p-5 lg:p-6">
          {children}
        </main>
      </div>

      {/* Global Search Modal */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 p-3 pt-10 backdrop-blur-xs sm:p-4 sm:pt-20"
            onClick={() => setSearchOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Global workspace search"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow w-full max-w-lg overflow-hidden rounded-lg border border-et-border bg-et-surface"
            >
              <div className="flex items-center gap-2.5 border-b border-et-border px-3.5 py-2.5">
                <Search className="h-4 w-4 text-et-text-muted" aria-hidden="true" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.common.searchPlaceholder}
                  className="w-full bg-transparent text-[13.5px] text-et-text placeholder:text-et-text-muted focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label={t.common.close}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-72 divide-y divide-et-border overflow-y-auto">
                {searchResults.length === 0 ? (
                  <p className="px-4 py-6 text-center text-[13px] text-et-text-muted">
                    {t.common.noMatches}
                  </p>
                ) : (
                  searchResults.map((res, idx) => (
                    <button
                      key={`${res.type}-${res.label}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        navigate(res.path);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-et-elevated"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-et-text">
                          {res.label}
                        </p>
                        <p className="truncate font-mono text-[10.5px] text-et-text-muted">
                          {res.meta}
                        </p>
                      </div>
                      <Badge tone={res.type === 'Module' ? 'cyan' : 'neutral'}>
                        {res.type}
                      </Badge>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Help & Support Modal */}
      <AnimatePresence>
        {helpOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setHelpOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Help and Support"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow w-full max-w-md rounded-lg border border-et-border bg-et-surface p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-et-cyan" />
                  <h2 className="text-[15px] font-semibold text-et-text">
                    {t.nav.supportTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-et-text-secondary">
                {t.nav.supportBody}
              </p>
              <div className="mt-4 rounded-md border border-et-border bg-et-bg p-3">
                <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  {t.nav.helplineLabel}
                </p>
                <p className="mt-1 font-mono text-[20px] font-semibold text-et-cyan tabular">
                  {BRAND.helpline}
                </p>
                <p className="mt-1 text-[11.5px] text-et-text-secondary">
                  {t.nav.helplineHint}
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

