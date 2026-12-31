import {
  Calendar,
  Clock,
  Fingerprint,
  LogOut,
  Settings,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { UserProfile } from '@/types';
import { cn } from '@/lib/utils';

interface UserProfileCardProps {
  user: UserProfile;
  compact?: boolean;
  onOpenSettings?: () => void;
  onSignOut?: () => void;
  className?: string;
}

export function UserProfileCard({
  user,
  compact = false,
  onOpenSettings,
  onSignOut,
  className,
}: UserProfileCardProps) {
  const statusTone =
    user.verificationStatus === 'Verified'
      ? 'success'
      : user.verificationStatus === 'Pending Review'
        ? 'warning'
        : 'neutral';

  return (
    <Card className={cn('overflow-hidden', className)}>
      {/* Top identity strip */}
      <div className="border-b border-[#253244] bg-[#0D1119] p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#22D3EE]/35 bg-[#121923] font-mono text-[15px] font-semibold tracking-[0.04em] text-[#22D3EE]">
              {user.avatarInitials}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-[16px] font-semibold tracking-[-0.015em] text-[#F8FAFC]">
                {user.fullName}
              </h3>
              <p className="truncate text-[12.5px] text-[#94A3B8]">{user.email}</p>
              <p className="mt-1 truncate text-[11px] text-[#64748B]">
                {user.role} · {user.organization}
              </p>
            </div>
          </div>

          <Badge tone={statusTone} dot className="shrink-0">
            {user.verificationStatus}
          </Badge>
        </div>
      </div>

      {/* Structured account telemetry fields */}
      <div className="p-5">
        <dl className={cn('grid gap-3', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')}>
          <div className="rounded-md border border-[#253244] bg-[#0D1119] px-3.5 py-2.5">
            <dt className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] text-[#64748B] uppercase">
              <Fingerprint className="h-3 w-3 text-[#22D3EE]" aria-hidden="true" />
              <span>Account ID (Mock)</span>
            </dt>
            <dd className="mt-1 font-mono text-[12.5px] font-medium text-[#F8FAFC] tabular">
              {user.id}
            </dd>
          </div>

          <div className="rounded-md border border-[#253244] bg-[#0D1119] px-3.5 py-2.5">
            <dt className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] text-[#64748B] uppercase">
              <ShieldCheck className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
              <span>Security Level</span>
            </dt>
            <dd className="mt-1 text-[12.5px] font-medium text-[#F8FAFC]">
              {user.securityLevel}
            </dd>
          </div>

          <div className="rounded-md border border-[#253244] bg-[#0D1119] px-3.5 py-2.5">
            <dt className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] text-[#64748B] uppercase">
              <Calendar className="h-3 w-3 text-[#94A3B8]" aria-hidden="true" />
              <span>Member Since</span>
            </dt>
            <dd className="mt-1 text-[12.5px] font-medium text-[#F8FAFC] tabular">
              {user.memberSince}
            </dd>
          </div>

          <div className="rounded-md border border-[#253244] bg-[#0D1119] px-3.5 py-2.5">
            <dt className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] text-[#64748B] uppercase">
              <Clock className="h-3 w-3 text-[#94A3B8]" aria-hidden="true" />
              <span>Last Login</span>
            </dt>
            <dd className="mt-1 text-[12.5px] font-medium text-[#F8FAFC] tabular">
              {user.lastLogin}
            </dd>
          </div>
        </dl>

        {/* 2FA status row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#253244] bg-[#0D1119] px-3.5 py-3">
          <div className="flex items-center gap-2.5">
            <Smartphone
              className={cn(
                'h-4 w-4 shrink-0',
                user.twoFactorEnabled ? 'text-[#34D399]' : 'text-[#FBBF24]'
              )}
              aria-hidden="true"
            />
            <div>
              <p className="text-[12.5px] font-medium text-[#F8FAFC]">
                Two-Factor Authentication
              </p>
              <p className="text-[11px] text-[#64748B]">{user.twoFactorMethod}</p>
            </div>
          </div>
          <Badge tone={user.twoFactorEnabled ? 'success' : 'warning'} dot>
            {user.twoFactorEnabled ? 'Enabled' : 'Action Recommended'}
          </Badge>
        </div>

        {/* Actions */}
        {(onOpenSettings || onSignOut) && (
          <div className="mt-4 flex flex-wrap gap-2.5 border-t border-[#253244] pt-4">
            {onOpenSettings && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenSettings}
                leftIcon={<Settings className="h-3.5 w-3.5" />}
                className="flex-1"
              >
                Account Settings
              </Button>
            )}
            {onSignOut && (
              <Button
                variant="danger"
                size="sm"
                onClick={onSignOut}
                leftIcon={<LogOut className="h-3.5 w-3.5" />}
                className={onOpenSettings ? '' : 'w-full'}
              >
                Sign Out
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

