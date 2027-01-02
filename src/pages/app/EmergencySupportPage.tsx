import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  PhoneCall,
  ShieldAlert,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { REPORTING_CHECKLIST } from '@/data/mockPhase3';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';

export function EmergencySupportPage() {
  const { t } = useLanguage();
  const { pushToast } = useToast();
  const [checkedIds, setCheckedIds] = useState<string[]>(['chk-audio']);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const copyHelpline = async () => {
    try {
      await navigator.clipboard.writeText('1930');
      pushToast({
        variant: 'success',
        title: 'Helpline copied',
        description: 'Indian Cyber Crime Helpline: 1930',
      });
    } catch {
      pushToast({
        variant: 'info',
        title: 'Helpline number',
        description: 'Dial 1930 immediately to report financial cyber fraud in India.',
      });
    }
  };

  const progress = Math.round((checkedIds.length / REPORTING_CHECKLIST.length) * 100);

  return (
    <AppLayout title={t.moduleTitles.emergencyTitle} breadcrumb={t.moduleTitles.emergencyBreadcrumb}>
      <div className="space-y-5">
        {/* Prominent 1930 Helpline & Official Portal */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="border-et-critical/40 bg-et-surface p-5 lg:col-span-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <Badge tone="critical" dot>
                  Immediate Financial Fraud Response
                </Badge>
                <p className="mt-3 font-mono text-[11px] tracking-[0.08em] text-et-text-muted uppercase">
                  Indian Cyber Crime Helpline
                </p>
                <p className="mt-1 font-mono text-[34px] leading-none font-bold tracking-[-0.03em] text-et-text tabular sm:text-[42px]">
                  1930
                </p>
                <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-et-text-secondary">
                  Call 1930 as quickly as possible after unauthorized payment or voice-fraud
                  deception to improve the chance of freezing stolen funds.
                </p>
              </div>
              <div className="flex flex-row gap-2 sm:flex-col">
                <a href="tel:1930">
                  <Button
                    variant="primary"
                    size="md"
                    className="w-full"
                    leftIcon={<PhoneCall className="h-4 w-4" />}
                  >
                    Call 1930
                  </Button>
                </a>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={copyHelpline}
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                >
                  Copy Number
                </Button>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5 lg:col-span-5">
            <div>
              <p className="font-mono text-[10.5px] tracking-[0.08em] text-et-text-muted uppercase">
                Official Government Portal
              </p>
              <h2 className="mt-2 text-[18px] font-semibold text-et-text">
                cybercrime.gov.in
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-et-text-secondary">
                File your official complaint directly on the National Cyber Crime Reporting Portal.
              </p>
            </div>
            <div className="mt-4 space-y-3">
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full"
              >
                <Button
                  variant="outline"
                  size="md"
                  className="w-full"
                  rightIcon={<ExternalLink className="h-4 w-4" />}
                >
                  Open cybercrime.gov.in
                </Button>
              </a>
              <p className="flex items-start gap-1.5 text-[11px] text-et-text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-cyan" />
                <span>
                  EchoTrace prepares evidence only — it does not submit complaints to authorities
                  on your behalf.
                </span>
              </p>
            </div>
          </Card>
        </div>

        {/* Checklist & Evidence Preservation Guidance */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[13.5px] font-semibold text-et-text">
                  Incident Preparation Checklist
                </h3>
                <InfoTip
                  title="Why Prepare First?"
                  text="Having exact UTR numbers, caller details, and unmodified audio files ready significantly speeds up bank freezes and official reporting."
                  align="left"
                />
              </div>
              <span className="font-mono text-[11px] font-semibold text-et-cyan tabular">
                {progress}% ready
              </span>
            </CardHeader>
            <CardBody className="space-y-3 p-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-et-elevated">
                <div
                  className="h-full bg-et-cyan transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <ul className="divide-y divide-et-border">
                {REPORTING_CHECKLIST.map((item) => {
                  const checked = checkedIds.includes(item.id);
                  return (
                    <li key={item.id} className="py-3">
                      <label className="flex cursor-pointer items-start gap-3 select-none">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(item.id)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#22D3EE]"
                        />
                        <div>
                          <p
                            className={`text-[13px] font-medium ${
                              checked
                                ? 'text-et-text-muted line-through'
                                : 'text-et-text'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[12px] text-et-text-secondary">
                            {item.detail}
                          </p>
                        </div>
                        {checked && (
                          <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-et-success" />
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <h3 className="text-[13.5px] font-semibold text-et-text">
                Emergency & Preservation Steps
              </h3>
            </CardHeader>
            <CardBody className="space-y-3 p-4 text-[12.5px] leading-relaxed text-et-text-secondary">
              {[
                {
                  step: '01',
                  title: 'Stop Further Transfers',
                  body: 'End the call immediately, never share OTPs, UPI PINs, or screen-sharing codes.',
                },
                {
                  step: '02',
                  title: 'Notify Your Bank',
                  body: 'Use the official number printed on the back of your card or banking app.',
                },
                {
                  step: '03',
                  title: 'Do Not Edit Audio',
                  body: 'Store original call recordings without trimming or re-compressing via messaging apps.',
                },
                {
                  step: '04',
                  title: 'Record Timeline',
                  body: 'Write down exact call timestamps, claimed identity, and requested payment channel.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-md border border-et-border bg-et-secondary p-3"
                >
                  <p className="flex items-center gap-2 font-medium text-et-text">
                    <span className="font-mono text-[10.5px] text-et-cyan">{item.step}</span>
                    <span>{item.title}</span>
                  </p>
                  <p className="mt-1 text-[12px] text-et-text-secondary">{item.body}</p>
                </div>
              ))}

              <div className="flex items-start gap-2 rounded-md border border-et-warning/35 bg-et-warning/10 p-3 text-[11.5px] text-et-text">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-et-warning" />
                <span>
                  Keep copies of complaint acknowledgement numbers after submitting on{' '}
                  <strong>cybercrime.gov.in</strong>.
                </span>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}

