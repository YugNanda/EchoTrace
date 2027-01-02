import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Plus, Search, ShieldCheck, UserCheck, X } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';
import {
  loadUserContacts,
  loadUserVerifyHistory,
  saveUserContacts,
  saveUserVerifyHistory,
} from '@/lib/userStore';
import type { TrustedContact, VerificationHistoryEntry } from '@/types/phase2';

export function IdentityVerificationPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { pushToast } = useToast();
  const emailKey = user?.email ?? 'anonymous';
  const [contacts, setContacts] = useState<TrustedContact[]>(() => loadUserContacts(emailKey));
  const [history, setHistory] = useState<VerificationHistoryEntry[]>(() =>
    loadUserVerifyHistory(emailKey)
  );
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [verifyingContact, setVerifyingContact] = useState<TrustedContact | null>(null);
  const [verifyStep, setVerifyStep] = useState<1 | 2 | 3>(1);

  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState<TrustedContact['relationship']>('Family');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');

  const filteredContacts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.relationship.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q)
    );
  }, [contacts, query]);

  const handleAddContact = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) {
      pushToast({
        variant: 'warning',
        title: 'Name and email required',
        description: 'Complete required fields to register a trusted contact.',
      });
      return;
    }

    const created: TrustedContact = {
      id: `tc-${Date.now()}`,
      name: newName.trim(),
      relationship: newRelation,
      phoneMasked: newPhone.trim() || '+91 98••• ••000',
      email: newEmail.trim(),
      status: 'Pending',
      safePhraseSet: false,
      lastVerified: 'Pending verification',
      verificationMethod: 'Out-of-Band Callback',
    };

    setContacts((prev) => {
      const next = [created, ...prev];
      saveUserContacts(emailKey, next);
      return next;
    });
    setNewName('');
    setNewPhone('');
    setNewEmail('');
    setAddOpen(false);
    pushToast({
      variant: 'success',
      title: 'Trusted contact added',
      description: `${created.name} registered in local demonstration directory.`,
    });
  };

  const completeVerification = () => {
    if (!verifyingContact) return;
    setContacts((prev) => {
      const next = prev.map((c) =>
        c.id === verifyingContact.id
          ? {
              ...c,
              status: 'Verified' as const,
              safePhraseSet: true,
              lastVerified: 'Just now',
            }
          : c
      );
      saveUserContacts(emailKey, next);
      return next;
    });
    setHistory((prev) => {
      const next = [
        {
          id: `vh-${Date.now()}`,
          contactName: verifyingContact.name,
          method: 'Out-of-Band Callback & Safe-Phrase',
          outcome: 'Passed' as const,
          timestamp: 'Just now',
        },
        ...prev,
      ];
      saveUserVerifyHistory(emailKey, next);
      return next;
    });
    pushToast({
      variant: 'success',
      title: 'Identity verified (mock)',
      description: `${verifyingContact.name} marked as Verified.`,
    });
    setVerifyingContact(null);
    setVerifyStep(1);
  };

  return (
    <AppLayout title={t.moduleTitles.identityTitle} breadcrumb={t.moduleTitles.identityBreadcrumb}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-et-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter trusted contacts..."
              className="h-9 w-full rounded-md border border-et-border bg-et-secondary pr-3 pl-9 text-[13px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
            />
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setAddOpen(true)}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Trusted Contact
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Registered Trusted Contacts
                </h2>
                <InfoTip
                  title="Trusted Contacts"
                  text="Maintain pre-verified family, executive, and finance identities. Use the Verify button to step through an out-of-band confirmation workflow."
                  align="left"
                />
              </div>
              <Badge tone="neutral" className="tabular">
                {filteredContacts.length} profiles
              </Badge>
            </CardHeader>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-[12.5px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Identity</th>
                    <th className="px-3 py-2.5 font-medium">Relationship</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Last Verified</th>
                    <th className="px-4 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {filteredContacts.map((c) => (
                    <tr key={c.id} className="transition-colors hover:bg-et-elevated/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-et-text">{c.name}</p>
                        <p className="font-mono text-[10.5px] text-et-text-muted">{c.phoneMasked}</p>
                      </td>
                      <td className="px-3 py-3 text-et-text-secondary">{c.relationship}</td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            c.status === 'Verified'
                              ? 'success'
                              : c.status === 'Pending'
                                ? 'warning'
                                : 'critical'
                          }
                          dot
                        >
                          {c.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-et-text-muted tabular">
                        {c.lastVerified}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setVerifyingContact(c);
                            setVerifyStep(1);
                          }}
                          leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                        >
                          Verify
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Verification History
                </h2>
                <InfoTip
                  title="History Log"
                  text="Synthetic record of out-of-band confirmation checks performed against registered contacts."
                />
              </div>
            </CardHeader>
            <div className="divide-y divide-et-border">
              {history.map((entry) => (
                <div key={entry.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[12.5px] font-medium text-et-text">{entry.contactName}</p>
                    <Badge tone={entry.outcome === 'Passed' ? 'success' : 'warning'}>
                      {entry.outcome}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-et-text-secondary">{entry.method}</p>
                  <p className="mt-1 font-mono text-[10px] text-et-text-muted tabular">
                    {entry.timestamp}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Add Contact Modal */}
      <AnimatePresence>
        {addOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setAddOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Add trusted contact"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow w-full max-w-md rounded-lg border border-et-border bg-et-surface p-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-et-text">Add Trusted Contact</h3>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleAddContact} className="mt-4 space-y-3.5">
                <Input
                  label="Full name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Meera Iyer"
                />
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Relationship
                  </label>
                  <select
                    value={newRelation}
                    onChange={(e) =>
                      setNewRelation(e.target.value as TrustedContact['relationship'])
                    }
                    className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none"
                  >
                    <option value="Family">Family</option>
                    <option value="Executive">Executive</option>
                    <option value="Finance">Finance</option>
                    <option value="Vendor">Vendor</option>
                  </select>
                </div>
                <Input
                  label="Email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@example.com"
                />
                <Input
                  label="Phone (masked display)"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98••• ••123"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" size="sm" type="button" onClick={() => setAddOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" type="submit">
                    Save Contact
                  </Button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Verification Workflow Modal */}
      <AnimatePresence>
        {verifyingContact && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            onClick={() => setVerifyingContact(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Identity verification workflow"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="popover-shadow w-full max-w-md rounded-lg border border-et-border bg-et-surface p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-et-cyan" />
                  <h3 className="text-[15px] font-semibold text-et-text">
                    Verify {verifyingContact.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyingContact(null)}
                  className="cursor-pointer rounded p-1 text-et-text-muted hover:text-et-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex gap-1.5">
                {[1, 2, 3].map((step) => (
                  <div
                    key={step}
                    className={`h-1 flex-1 rounded-full ${
                      verifyStep >= step ? 'bg-et-cyan' : 'bg-et-elevated'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-4 rounded-md border border-et-border bg-et-secondary p-4 text-[13px] text-et-text-secondary">
                {verifyStep === 1 && (
                  <p>
                    <strong className="text-et-text">Step 1 · Disconnect & Dial Back:</strong> End
                    any inbound call and initiate a fresh callback using{' '}
                    <span className="font-mono text-et-text">{verifyingContact.phoneMasked}</span>.
                  </p>
                )}
                {verifyStep === 2 && (
                  <p>
                    <strong className="text-et-text">Step 2 · Safe-Phrase Confirmation:</strong>{' '}
                    Confirm your pre-agreed private verification phrase or secondary corporate
                    channel challenge.
                  </p>
                )}
                {verifyStep === 3 && (
                  <p className="flex items-start gap-2 text-et-text">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-et-success" />
                    <span>
                      Simulated checks complete. Confirm to mark{' '}
                      <strong>{verifyingContact.name}</strong> as Verified in this workspace.
                    </span>
                  </p>
                )}
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setVerifyingContact(null)}>
                  Cancel
                </Button>
                {verifyStep < 3 ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setVerifyStep((s) => (s + 1) as 1 | 2 | 3)}
                  >
                    Next Step
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={completeVerification}>
                    Mark Verified
                  </Button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppLayout>
  );
}

