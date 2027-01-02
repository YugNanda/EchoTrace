import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { BackendStatusBanner } from '@/components/ui/BackendStatusBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { RISK_INDICATOR_OPTIONS } from '@/data/mockPhase2';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';
import { riskApi } from '@/lib/riskApi';
import type { RiskAssessResponse, RiskHistoryItem } from '@/types/riskIntel';
import { cn } from '@/lib/utils';

interface PrefillState {
  fromConversation?: boolean;
  conversationRiskScore?: number;
  payeeUpiId?: string;
  payeePhone?: string;
  payeeBankAccount?: string;
  amountINR?: string;
  recipient?: string;
  selectedFlags?: string[];
}

const PAYMENT_REASON_OPTIONS: { id: string; label: string; riskScore: number }[] = [
  { id: 'routine_bill', label: 'Routine purchase / bill', riskScore: 0 },
  { id: 'rent_family', label: 'Rent / family support', riskScore: 5 },
  { id: 'vendor_invoice', label: 'Business invoice / vendor', riskScore: 10 },
  { id: 'refund_offer', label: 'Refund / cashback / job offer', riskScore: 55 },
  { id: 'medical_emergency', label: 'Hospital / accident emergency', riskScore: 62 },
  { id: 'kyc_unblock', label: 'KYC / account unblock / OTP', riskScore: 78 },
  { id: 'parcel_customs', label: 'Parcel / customs / fine release', riskScore: 85 },
  { id: 'police_legal', label: 'Police / CBI / cyber / legal threat', riskScore: 92 },
];

const BREAKDOWN_LABELS: { key: keyof RiskAssessResponse['breakdown']; label: string }[] = [
  { key: 'watchlistMatch', label: 'Reported Scam Watchlist Hit' },
  { key: 'conversationNlp', label: 'Payment Reason & Context' },
  { key: 'coercionIndicators', label: 'Coercion Indicators' },
  { key: 'amountExposure', label: 'Amount Exposure' },
  { key: 'relationshipRisk', label: 'Recipient Relationship' },
  { key: 'urgencyPressure', label: 'Time Pressure' },
  { key: 'verificationAdjustment', label: 'Out-of-Band Callback' },
];

export function RiskAssessmentPage() {
  const { t } = useLanguage();
  const { pushToast } = useToast();
  const location = useLocation();
  const prefill = (location.state as PrefillState | null) ?? null;

  const [amount, setAmount] = useState(prefill?.amountINR || '');
  const [recipient, setRecipient] = useState(prefill?.recipient || '');
  const [relationship, setRelationship] = useState('Unknown');
  const [urgency, setUrgency] = useState('Normal (No rush)');
  const [verifiedOutOfBand, setVerifiedOutOfBand] = useState(false);
  const [selectedFlags, setSelectedFlags] = useState<string[]>(prefill?.selectedFlags ?? []);
  const [payeeUpiId, setPayeeUpiId] = useState(prefill?.payeeUpiId ?? '');
  const [payeePhone, setPayeePhone] = useState(prefill?.payeePhone ?? '');
  const [payeeBankAccount, setPayeeBankAccount] = useState(prefill?.payeeBankAccount ?? '');
  const [paymentReason, setPaymentReason] = useState('routine_bill');
  const [linkedConversationScore, setLinkedConversationScore] = useState<number | null>(
    prefill?.conversationRiskScore !== undefined ? prefill.conversationRiskScore : null
  );

  const [online, setOnline] = useState(true);
  const [storageMode, setStorageMode] = useState('local_persistent');
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RiskAssessResponse | null>(null);
  const [history, setHistory] = useState<RiskHistoryItem[]>([]);

  const toggleFlag = (id: string) => {
    setSelectedFlags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const reasonRiskScore =
    PAYMENT_REASON_OPTIONS.find((opt) => opt.id === paymentReason)?.riskScore ?? 0;
  const effectiveConversationScore =
    linkedConversationScore !== null ? linkedConversationScore : reasonRiskScore;

  const runAssessment = useCallback(
    async (notify = false) => {
      setLoading(true);
      try {
        const res = await riskApi.assessRisk({
          amountINR: Number(amount) || 0,
          recipient,
          relationship,
          urgency,
          verifiedOutOfBand,
          selectedFlags,
          conversationRiskScore: effectiveConversationScore > 0 ? effectiveConversationScore : null,
          payeePhone: payeePhone.trim() || undefined,
          payeeUpiId: payeeUpiId.trim() || undefined,
          payeeBankAccount: payeeBankAccount.trim() || undefined,
        });
        setOnline(true);
        setApiError(null);
        setResult(res);
        const hist = await riskApi.getRiskHistory(8);
        setHistory(hist.items);
        if (notify) {
          pushToast({
            variant:
              res.decision === 'BLOCK'
                ? 'critical'
                : res.decision === 'ALLOW'
                  ? 'success'
                  : 'warning',
            title: `Decision: ${res.decision} (${res.score}/100)`,
            description:
              res.watchlistHits.length > 0
                ? `${res.watchlistHits.length} watchlist indicator match(es) detected.`
                : res.actionHeading,
          });
        }
      } catch (err) {
        setOnline(false);
        setApiError(err instanceof Error ? err.message : 'Unable to reach API');
      } finally {
        setLoading(false);
      }
    },
    [
      amount,
      recipient,
      relationship,
      urgency,
      verifiedOutOfBand,
      selectedFlags,
      effectiveConversationScore,
      payeePhone,
      payeeUpiId,
      payeeBankAccount,
      pushToast,
    ]
  );

  useEffect(() => {
    void (async () => {
      try {
        const [health, hist] = await Promise.all([riskApi.health(), riskApi.getRiskHistory(8)]);
        setStorageMode(health.storageMode);
        setHistory(hist.items);
        setOnline(true);
        await runAssessment(false);
      } catch (err) {
        setOnline(false);
        setApiError(err instanceof Error ? err.message : 'Backend unavailable');
      }
    })();
    // Run only on mount / prefill arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppLayout title={t.moduleTitles.riskTitle} breadcrumb={t.moduleTitles.riskBreadcrumb}>
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={storageMode}
          error={apiError}
          onRetry={() => void runAssessment(true)}
          engineNote="Live Watchlist Cross-Check Active"
        />

        {linkedConversationScore !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-et-cyan/40 bg-et-cyan/10 px-4 py-2.5 text-[12px] text-et-text">
            <span>
              Linked from your Conversation Risk check (
              <strong>{linkedConversationScore}/100</strong>).
            </span>
            <button
              type="button"
              onClick={() => setLinkedConversationScore(null)}
              className="cursor-pointer text-[11.5px] font-medium text-et-cyan hover:underline"
            >
              Switch to payment reason
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Input form */}
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">Transaction Context</h2>
                <InfoTip
                  title="Pre-Payment Risk Inputs"
                  text="Enter payment amount, payee UPI/phone/bank account, why you are paying, and any pressure signals. EchoTrace checks reported scam watchlists and refuses to override confirmed hits with callback toggles."
                  align="left"
                />
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void runAssessment(true)}
                isLoading={loading}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Evaluate Payment
              </Button>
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

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Payee UPI ID (watchlist check)"
                  value={payeeUpiId}
                  onChange={(e) => setPayeeUpiId(e.target.value)}
                  placeholder="name@okaxis"
                />
                <Input
                  label="Payee phone"
                  value={payeePhone}
                  onChange={(e) => setPayeePhone(e.target.value)}
                  placeholder="+91 98xxxxxxxx"
                />
                <Input
                  label="Bank account (optional)"
                  value={payeeBankAccount}
                  onChange={(e) => setPayeeBankAccount(e.target.value)}
                  placeholder="e.g., 440199882112"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Relationship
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

                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                    Reason for payment
                  </label>
                  <select
                    value={paymentReason}
                    onChange={(e) => {
                      setPaymentReason(e.target.value);
                      setLinkedConversationScore(null);
                    }}
                    className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none"
                  >
                    {PAYMENT_REASON_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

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
                  title="Decision Thresholds"
                  text="ALLOW (<25), WARN (25–49), HOLD (50–74), BLOCK (≥75). Confirmed watchlist hits cannot be overridden by the callback checkbox."
                />
              </div>
              {result && (
                <Badge tone={result.actionTone} dot>
                  {result.decision} · {result.level}
                </Badge>
              )}
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              {!result ? (
                <div className="py-12 text-center text-[13px] text-et-text-muted">
                  Click <strong>Evaluate Payment</strong> to compute live risk score and check
                  watchlists.
                </div>
              ) : (
                <>
                  <div className="rounded-md border border-et-border bg-et-secondary p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-[10.5px] tracking-[0.06em] text-et-text-muted uppercase">
                        Transaction Risk Score
                      </span>
                      <span
                        className={cn(
                          'font-mono text-[32px] font-semibold tabular',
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

                  {/* Watchlist Alerts */}
                  {result.watchlistHits.length > 0 && (
                    <div className="rounded-md border border-et-critical/50 bg-et-critical/10 p-3">
                      <p className="font-mono text-[10px] font-semibold tracking-[0.06em] text-et-critical uppercase">
                        Watchlist Match ({result.watchlistHits.length})
                      </p>
                      <ul className="mt-1.5 space-y-1 text-[12px] text-et-text">
                        {result.watchlistHits.map((hit) => (
                          <li key={`${hit.indicatorType}-${hit.indicatorValue}`}>
                            <code className="font-mono text-et-critical">{hit.indicatorType}</code>:{' '}
                            <strong>{hit.indicatorValue}</strong> — {hit.reportCount} prior report(s)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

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
                        {result.recipient} · ₹{Math.round(result.amountInr).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {/* Factor breakdown */}
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Score Factor Breakdown
                    </p>
                    {BREAKDOWN_LABELS.map(({ key, label }) => {
                      const val = result.breakdown[key];
                      if (val === 0) return null;
                      return (
                        <div key={key} className="flex items-center justify-between text-[12px]">
                          <span className="text-et-text-secondary">{label}</span>
                          <span
                            className={cn(
                              'font-mono font-semibold tabular',
                              val < 0 ? 'text-et-success' : val >= 20 ? 'text-et-critical' : 'text-et-warning'
                            )}
                          >
                            {val > 0 ? `+${val}` : val}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Warning signals */}
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Warning Signals
                    </p>
                    <ul className="mt-1.5 space-y-1.5">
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
                </>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Assessment History */}
        {history.length > 0 && (
          <Card>
            <CardHeader className="px-4 py-3">
              <h3 className="text-[13.5px] font-semibold text-et-text">
                Recent Pre-Payment Evaluations
              </h3>
              <Badge tone="neutral">{history.length} logged</Badge>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[12.5px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Assessment / Recipient</th>
                    <th className="px-3 py-2.5 font-medium">Amount</th>
                    <th className="px-3 py-2.5 font-medium">Watchlist</th>
                    <th className="px-3 py-2.5 font-medium">Score & Decision</th>
                    <th className="px-4 py-2.5 text-right font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-et-text">{h.recipient}</p>
                        <p className="font-mono text-[10.5px] text-et-text-muted">
                          {h.id} {h.payeeUpiId ? `· ${h.payeeUpiId}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-et-text tabular">
                        ₹{Math.round(h.amountInr).toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        {h.watchlistHitCount > 0 ? (
                          <span className="text-et-critical">{h.watchlistHitCount} hit(s)</span>
                        ) : (
                          <span className="text-et-text-muted">Clear</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          tone={
                            h.decision === 'BLOCK'
                              ? 'critical'
                              : h.decision === 'ALLOW'
                                ? 'success'
                                : 'warning'
                          }
                          dot
                        >
                          {h.score}/100 · {h.decision}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-et-text-muted tabular">
                        {h.displayTime}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AppLayout>
  );
}
