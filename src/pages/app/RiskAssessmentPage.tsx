import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { RISK_INDICATOR_OPTIONS } from '@/data/mockPhase2';
import type { RiskAssessmentResult } from '@/types/phase2';
import { cn } from '@/lib/utils';

export function RiskAssessmentPage() {
  const [amount, setAmount] = useState('250000');
  const [recipient, setRecipient] = useState('Unverified Escrow Desk');
  const [relationship, setRelationship] = useState('Unknown');
  const [urgency, setUrgency] = useState('Immediate (< 30 mins)');
  const [verifiedOutOfBand, setVerifiedOutOfBand] = useState(false);
  const [selectedFlags, setSelectedFlags] = useState<string[]>(['secrecy', 'new-bank']);

  const toggleFlag = (id: string) => {
    setSelectedFlags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const result = useMemo<RiskAssessmentResult>(() => {
    let score = 0;
    const warningSignals: string[] = [];
    const numAmount = Number(amount) || 0;

    if (numAmount >= 500000) {
      score += 22;
      warningSignals.push('High financial exposure (≥ ₹5,00,000)');
    } else if (numAmount >= 100000) {
      score += 14;
      warningSignals.push('Elevated transaction amount (≥ ₹1,00,000)');
    }

    if (relationship === 'Unknown') {
      score += 20;
      warningSignals.push('Recipient has no verified relationship history');
    } else if (relationship === 'New Vendor') {
      score += 12;
      warningSignals.push('New vendor relationship increases rerouting risk');
    }

    if (urgency.startsWith('Immediate')) {
      score += 18;
      warningSignals.push('Extreme time pressure applied before transfer');
    } else if (urgency.startsWith('Same Day')) {
      score += 8;
    }

    selectedFlags.forEach((flagId) => {
      const option = RISK_INDICATOR_OPTIONS.find((item) => item.id === flagId);
      if (option) {
        score += option.weight;
        warningSignals.push(option.label);
      }
    });

    if (verifiedOutOfBand) {
      score = Math.max(4, score - 30);
    } else {
      score += 10;
      warningSignals.push('Out-of-band identity verification not completed');
    }

    score = Math.min(99, Math.max(2, score));

    if (score >= 70) {
      return {
        score,
        level: 'Critical',
        actionHeading: 'Stop and Verify Before Paying',
        actionTone: 'critical',
        warningSignals,
        recommendedSteps: [
          'Pause the transaction immediately — do not rush payment release.',
          'Call the recipient back using a known, independently stored phone number.',
          'Require dual authorization or written confirmation from a trusted contact.',
          'Preserve any call recording if impersonation is suspected.',
        ],
      };
    }

    if (score >= 45) {
      return {
        score,
        level: 'High',
        actionHeading: 'Stop and Verify Out-of-Band',
        actionTone: 'warning',
        warningSignals,
        recommendedSteps: [
          'Confirm account details through a second communication channel.',
          'Verify why the request bypassed standard approval procedures.',
          'Wait until time pressure is resolved before executing the transfer.',
        ],
      };
    }

    if (score >= 25) {
      return {
        score,
        level: 'Elevated',
        actionHeading: 'Proceed with Caution',
        actionTone: 'warning',
        warningSignals,
        recommendedSteps: [
          'Double-check beneficiary account name and amount before approving.',
          'Log the confirmation reference for future audit review.',
        ],
      };
    }

    return {
      score,
      level: 'Low',
      actionHeading: 'Proceed with Standard Checks',
      actionTone: 'success',
      warningSignals: warningSignals.length
        ? warningSignals
        : ['No major social-engineering signals selected'],
      recommendedSteps: [
        'Continue standard bank confirmation before finalizing payment.',
      ],
    };
  }, [amount, relationship, urgency, verifiedOutOfBand, selectedFlags]);

  return (
    <AppLayout title="Risk Assessment" breadcrumb="Pre-Payment Check">
      <div className="space-y-5">
        <div className="flex items-start gap-2.5 rounded-md border border-et-border bg-et-surface px-4 py-2.5 text-[12px] text-et-text-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
          <p>
            <span className="font-medium text-et-text">Decision Support Notice:</span> Risk scores
            are heuristic decision-support indicators calculated locally — not guarantees of safety
            or fraud.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Input form */}
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Transaction Context
                </h2>
                <InfoTip
                  title="Pre-Payment Inputs"
                  text="Provide context about the requested payment and any pressure signals. The risk score updates instantaneously."
                  align="left"
                />
              </div>
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Transaction amount (INR)"
                  type="number"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <Input
                  label="Recipient identity"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Relationship with recipient
                  </label>
                  <select
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none"
                  >
                    <option value="Verified Family / Exec">Verified Family / Executive</option>
                    <option value="Known Vendor">Known Vendor</option>
                    <option value="New Vendor">New Vendor</option>
                    <option value="Unknown">Unknown / First Contact</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Request urgency
                  </label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value)}
                    className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none"
                  >
                    <option value="Normal (No rush)">Normal (No rush)</option>
                    <option value="Same Day">Same Day</option>
                    <option value="Immediate (< 30 mins)">Immediate (&lt; 30 mins)</option>
                  </select>
                </div>
              </div>

              {/* Verification completed toggle */}
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-et-border bg-et-secondary px-3.5 py-3 select-none">
                <div>
                  <p className="text-[13px] font-medium text-et-text">
                    Out-of-band verification completed
                  </p>
                  <p className="text-[11.5px] text-et-text-muted">
                    Confirmed identity by calling back on an independent saved number
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={verifiedOutOfBand}
                  onChange={(e) => setVerifiedOutOfBand(e.target.checked)}
                  className="h-4 w-4 accent-[#22D3EE]"
                />
              </label>

              {/* Conversation risk indicators */}
              <div>
                <p className="mb-2 text-[12px] font-medium text-et-text-secondary">
                  Conversation risk indicators
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {RISK_INDICATOR_OPTIONS.map((opt) => {
                    const checked = selectedFlags.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={cn(
                          'flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 text-[12px] transition-colors select-none',
                          checked
                            ? 'border-et-cyan/45 bg-et-elevated text-et-text'
                            : 'border-et-border bg-et-bg text-et-text-secondary hover:border-et-border-strong'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFlag(opt.id)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#22D3EE]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Risk output */}
          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">Assessment Result</h2>
                <InfoTip
                  title="Risk Score Formula"
                  text="Aggregates weighted mock exposure factors (amount, urgency, relationship, coercion cues) minus independent callback verification."
                />
              </div>
              <Badge tone={result.actionTone} dot>
                {result.level} Risk
              </Badge>
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              {/* Score meter */}
              <div className="rounded-md border border-et-border bg-et-secondary p-4">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[10.5px] tracking-[0.06em] text-et-text-muted uppercase">
                    Composite Score
                  </span>
                  <span
                    className={cn(
                      'font-mono text-[30px] font-semibold tabular',
                      result.actionTone === 'critical'
                        ? 'text-et-critical'
                        : result.actionTone === 'warning'
                          ? 'text-et-warning'
                          : 'text-et-success'
                    )}
                  >
                    {result.score}
                    <span className="text-[14px] text-et-text-muted">/100</span>
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-et-elevated">
                  <div
                    className={cn(
                      'h-full transition-all duration-300',
                      result.actionTone === 'critical'
                        ? 'bg-et-critical'
                        : result.actionTone === 'warning'
                          ? 'bg-et-warning'
                          : 'bg-et-success'
                    )}
                    style={{ width: `${result.score}%` }}
                  />
                </div>
              </div>

              {/* Advisory banner */}
              <div
                className={cn(
                  'flex items-start gap-2.5 rounded-md border p-3.5',
                  result.actionTone === 'critical'
                    ? 'border-et-critical/40 bg-et-critical/10'
                    : result.actionTone === 'warning'
                      ? 'border-et-warning/40 bg-et-warning/10'
                      : 'border-et-success/40 bg-et-success/10'
                )}
              >
                {result.actionTone === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-et-success" />
                ) : (
                  <ShieldAlert
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      result.actionTone === 'critical' ? 'text-et-critical' : 'text-et-warning'
                    )}
                  />
                )}
                <div>
                  <p className="text-[13.5px] font-semibold text-et-text">
                    {result.actionHeading}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-et-text-secondary">
                    Recipient: {recipient || 'Unspecified'}
                  </p>
                </div>
              </div>

              {/* Warning signals */}
              <div>
                <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  Identified Warning Signals
                </p>
                <ul className="mt-2 space-y-1.5">
                  {result.warningSignals.map((sig) => (
                    <li
                      key={sig}
                      className="flex items-start gap-2 text-[12px] text-et-text-secondary"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-warning"
                        aria-hidden="true"
                      />
                      <span>{sig}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Recommended steps */}
              <div className="border-t border-et-border pt-3">
                <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  Recommended Verification Steps
                </p>
                <ol className="mt-2 space-y-1.5 text-[12px] text-et-text">
                  {result.recommendedSteps.map((step, idx) => (
                    <li key={step} className="flex items-start gap-2">
                      <span className="font-mono text-[10.5px] text-et-cyan tabular">
                        0{idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}

