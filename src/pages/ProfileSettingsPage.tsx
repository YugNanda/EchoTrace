import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Laptop, Lock, Save, Smartphone, Trash2 } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { UserProfileCard } from '@/components/profile/UserProfileCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';
import type { SessionDevice } from '@/types';
import { cn } from '@/lib/utils';

export function ProfileSettingsPage() {
  const navigate = useNavigate();
  const { user, updateProfile, signOut } = useAuth();
  const { t } = useLanguage();
  const { pushToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [role, setRole] = useState(user?.role ?? '');
  const [organization, setOrganization] = useState(user?.organization ?? '');
  const [devices, setDevices] = useState<SessionDevice[]>(() => [
    {
      id: 'current-browser',
      device: 'Current Browser Session',
      browser: typeof navigator !== 'undefined' ? navigator.userAgent.split(' ').slice(-1)[0] || 'Browser' : 'Browser',
      location: 'Active Session',
      ipMasked: 'Local',
      lastActive: 'Active now',
      current: true,
      status: 'Trusted',
    },
  ]);
  const [deviceToRevoke, setDeviceToRevoke] = useState<SessionDevice | null>(null);

  if (!user) return null;

  const handleSaveProfile = (event: FormEvent) => {
    event.preventDefault();
    if (!fullName.trim()) {
      pushToast({
        variant: 'warning',
        title: 'Full name required',
        description: 'Enter a display name before saving profile changes.',
      });
      return;
    }

    updateProfile({
      fullName: fullName.trim(),
      role: role.trim() || user.role,
      organization: organization.trim() || user.organization,
    });

    pushToast({
      variant: 'success',
      title: 'Profile updated',
      description: 'Changes saved to your local browser session.',
    });
  };

  const handleToggle2FA = () => {
    const next = !user.twoFactorEnabled;
    updateProfile({
      twoFactorEnabled: next,
      twoFactorMethod: next ? 'Hardware Security Key (FIDO2)' : 'Not configured',
      securityLevel: next ? 'Enterprise Tier 3' : 'Enhanced Tier 2',
    });
    pushToast({
      variant: next ? 'success' : 'warning',
      title: next ? '2FA marked enabled' : '2FA marked disabled',
      description: 'Simulated security preference updated.',
    });
  };

  const handleRevokeDevice = (deviceId: string) => {
    setDevices((prev) => prev.filter((item) => item.id !== deviceId));
    pushToast({
      variant: 'info',
      title: 'Session revoked (simulated)',
      description: 'Removed secondary device from active mock sessions.',
    });
  };

  const handleSignOut = () => {
    signOut();
    pushToast({
      variant: 'info',
      title: 'Signed out',
      description: 'Your local EchoTrace session has been cleared.',
    });
    navigate(ROUTES.login, { replace: true });
  };

  return (
    <AppLayout title={t.moduleTitles.profileTitle} breadcrumb={t.moduleTitles.profileBreadcrumb}>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <UserProfileCard
            user={user}
            onOpenSettings={() => {
              document.getElementById('account-details-form')?.scrollIntoView({
                behavior: 'smooth',
              });
            }}
            onSignOut={handleSignOut}
          />
        </div>

        <div className="space-y-5 lg:col-span-7">
          <Card id="account-details-form">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">Account Information</h2>
                <InfoTip
                  title="Profile Details"
                  text="Editable identity fields stored only inside your local browser session."
                  align="left"
                />
              </div>
            </CardHeader>
            <CardBody className="p-4">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                  <Input
                    label="Email address"
                    value={user.email}
                    disabled
                    className="cursor-not-allowed opacity-65"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Role / Title"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  />
                  <Input
                    label="Organization"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                  />
                </div>
                <div className="flex justify-end border-t border-et-border pt-3.5">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    leftIcon={<Save className="h-3.5 w-3.5" />}
                  >
                    Save Changes
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Authentication Controls
                </h2>
                <InfoTip
                  title="2FA Posture"
                  text="Toggle simulated multi-factor authentication to see the account tier update across EchoTrace."
                  align="left"
                />
              </div>
            </CardHeader>
            <CardBody className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-et-border bg-et-secondary p-3.5">
                <div className="flex items-start gap-2.5">
                  <Smartphone
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      user.twoFactorEnabled ? 'text-et-success' : 'text-et-warning'
                    )}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[13px] font-medium text-et-text">
                      Two-Factor Authentication (2FA)
                    </p>
                    <p className="text-[11.5px] text-et-text-secondary">{user.twoFactorMethod}</p>
                  </div>
                </div>
                <Button
                  variant={user.twoFactorEnabled ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={handleToggle2FA}
                >
                  {user.twoFactorEnabled ? 'Disable (Demo)' : 'Enable 2FA'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-et-border bg-et-secondary p-3.5">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
                  <div>
                    <p className="text-[13px] font-medium text-et-text">Sign-In Verification</p>
                    <p className="text-[11.5px] text-et-text-secondary">
                      Inline button scramble animation active on login
                    </p>
                  </div>
                </div>
                <Link to={ROUTES.login}>
                  <Button variant="outline" size="sm">
                    Open Sign In
                  </Button>
                </Link>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-et-text">Active Sessions</h2>
              <Badge tone="neutral" className="tabular">
                {devices.length} active
              </Badge>
            </CardHeader>
            <CardBody className="divide-y divide-et-border p-0">
              {devices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-start gap-2.5">
                    <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-et-text-secondary" />
                    <div>
                      <p className="flex items-center gap-2 text-[12.5px] font-medium text-et-text">
                        <span>{dev.device}</span>
                        {dev.current && <Badge tone="cyan">Current</Badge>}
                      </p>
                      <p className="font-mono text-[10.5px] text-et-text-muted tabular">
                        {dev.browser} · {dev.location} · {dev.ipMasked}
                      </p>
                    </div>
                  </div>
                  {!dev.current && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeviceToRevoke(dev)}
                      leftIcon={<Trash2 className="h-3.5 w-3.5 text-et-critical" />}
                      className="text-et-critical"
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-et-text">
                Recent Security Events
              </h2>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-[12px]">
                <tbody className="divide-y divide-et-border">
                  <tr>
                    <td className="px-4 py-2.5 text-et-text">Current session active</td>
                    <td className="px-3 py-2.5 font-mono text-[10.5px] text-et-text-muted tabular">
                      {user.lastLogin}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge tone="success">Verified</Badge>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deviceToRevoke)}
        title="Revoke active session?"
        description={
          deviceToRevoke
            ? `This will terminate the simulated session for ${deviceToRevoke.device} (${deviceToRevoke.location}).`
            : ''
        }
        confirmLabel="Revoke Session"
        onCancel={() => setDeviceToRevoke(null)}
        onConfirm={() => {
          if (deviceToRevoke) handleRevokeDevice(deviceToRevoke.id);
          setDeviceToRevoke(null);
        }}
      />
    </AppLayout>
  );
}
