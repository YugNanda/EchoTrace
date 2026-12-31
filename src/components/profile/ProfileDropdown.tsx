import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, LogOut, Settings, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import type { UserProfile } from '@/types';
import { cn } from '@/lib/utils';

interface ProfileDropdownProps {
  user: UserProfile;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

export function ProfileDropdown({
  user,
  onOpenSettings,
  onSignOut,
}: ProfileDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          'flex h-9 cursor-pointer items-center gap-2.5 rounded-md border bg-[#121923] px-2.5 transition-colors',
          open
            ? 'border-[#22D3EE]/50 bg-[#17212D]'
            : 'border-[#253244] hover:border-[#324359]'
        )}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-sm border border-[#22D3EE]/30 bg-[#22D3EE]/10 font-mono text-[10.5px] font-semibold text-[#22D3EE]">
          {user.avatarInitials}
        </span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-[130px] truncate text-[12.5px] font-medium text-[#F8FAFC]">
            {user.fullName}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-[#64748B] transition-transform duration-150',
            open && 'rotate-180 text-[#F8FAFC]'
          )}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="popover-shadow fixed inset-x-3 top-16 z-50 overflow-hidden rounded-lg border border-et-border bg-et-surface sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-72"
          >
            {/* Account summary */}
            <div className="border-b border-[#253244] bg-[#0D1119] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-[#F8FAFC]">
                    {user.fullName}
                  </p>
                  <p className="truncate text-[12px] text-[#94A3B8]">{user.email}</p>
                </div>
                <Badge tone={user.verificationStatus === 'Verified' ? 'success' : 'warning'} dot>
                  {user.verificationStatus === 'Verified' ? 'Verified' : 'Pending'}
                </Badge>
              </div>
              <div className="mt-2.5 flex items-center justify-between font-mono text-[10.5px] text-[#64748B] tabular">
                <span>ID: {user.id}</span>
              </div>
            </div>

            {/* Security snapshot */}
            <div className="border-b border-[#253244] px-3.5 py-2.5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span>{user.securityLevel}</span>
                </span>
                <span
                  className={cn(
                    'font-mono text-[10.5px]',
                    user.twoFactorEnabled ? 'text-[#34D399]' : 'text-[#FBBF24]'
                  )}
                >
                  2FA: {user.twoFactorEnabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] text-[#64748B] tabular">
                Last login: {user.lastLogin}
              </p>
            </div>

            {/* Menu items */}
            <div className="p-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#F8FAFC] transition-colors hover:bg-[#17212D]"
              >
                <Settings className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                <span>Profile & Security Settings</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[#F87171] transition-colors hover:bg-[#F87171]/10"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

