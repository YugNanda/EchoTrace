import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  ArrowRight,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { BackendStatusBanner } from '@/components/ui/BackendStatusBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { PulseWaveform } from '@/components/ui/PulseWaveform';
import { ROUTES } from '@/constants';
import { LIVE_SIMULATION_FLAGS } from '@/data/mockPhase2';
import { useLanguage } from '@/hooks/useLanguage';
import { useToast } from '@/hooks/useToast';
import { riskApi } from '@/lib/riskApi';
import { analyzeLocalTranscript } from '@/lib/localNlp';
import type {
  ConversationPreset,
  ConversationRecord,
  HighlightedSpan,
} from '@/types/riskIntel';
import { cn } from '@/lib/utils';

function formatTimer(seconds: number): string {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

const CATEGORY_META: Record<string, { label: string; bar: string; chip: string }> = {
  threats: {
    label: 'Threats / Digital Arrest',
    bar: 'bg-et-critical',
    chip: 'border-et-critical/50 bg-et-critical/15 text-et-critical',
  },
  financial: {
    label: 'Money Transfer Request',
    bar: 'bg-et-critical',
    chip: 'border-et-critical/40 bg-et-critical/15 text-et-critical',
  },
  credential: {
    label: 'OTP / PIN / Remote Access',
    bar: 'bg-et-critical',
    chip: 'border-et-critical/50 bg-et-critical/20 text-et-critical',
  },
  urgency: {
    label: 'Urgency / Time Pressure',
    bar: 'bg-et-warning',
    chip: 'border-et-warning/50 bg-et-warning/15 text-et-warning',
  },
  emotional: {
    label: 'Emotional Manipulation',
    bar: 'bg-et-cyan',
    chip: 'border-et-cyan/50 bg-et-cyan/15 text-et-cyan',
  },
  secrecy: {
    label: 'Secrecy / Isolation',
    bar: 'bg-et-warning',
    chip: 'border-et-warning/40 bg-et-warning/15 text-et-warning',
  },
  impersonation: {
    label: 'Identity Impersonation',
    bar: 'bg-et-sky',
    chip: 'border-et-sky/45 bg-et-sky/15 text-et-sky',
  },
  beneficiary: {
    label: 'Mule Account Excuse',
    bar: 'bg-et-warning',
    chip: 'border-et-warning/40 bg-et-warning/15 text-et-warning',
  },
};

function renderHighlightedTranscript(text: string, spans: HighlightedSpan[]) {
  if (!spans.length) return text;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  spans.forEach((span, idx) => {
    const start = Math.max(cursor, Math.min(text.length, span.start));
    const end = Math.max(start, Math.min(text.length, span.end));
    if (start > cursor) {
      parts.push(<span key={`t-${idx}`}>{text.slice(cursor, start)}</span>);
    }
    const meta = CATEGORY_META[span.category] ?? CATEGORY_META.urgency;
    parts.push(
      <mark
        key={`h-${idx}`}
        title={`${span.label} (weight ${span.weight})`}
        className={cn(
          'rounded border px-1 py-0.5 font-medium text-inherit',
          meta.chip
        )}
      >
        {text.slice(start, end)}
      </mark>
    );
    cursor = end;
  });
  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return parts;
}

export function LiveProtectionPage() {
  const { t } = useLanguage();
  const { pushToast } = useToast();
  const navigate = useNavigate();

  // Simulated call monitor state
  const [monitoring, setMonitoring] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Live NLP Conversation Risk Engine state
  const [online, setOnline] = useState(true);
  const [storageMode, setStorageMode] = useState<string>('local_persistent');
  const [apiError, setApiError] = useState<string | null>(null);
  const [presets, setPresets] = useState<ConversationPreset[]>([]);
  const [history, setHistory] = useState<ConversationRecord[]>([]);

  const [callerLabel, setCallerLabel] = useState('Unknown Caller');
  const [channel, setChannel] = useState('Phone Call / WhatsApp');
  const [transcript, setTranscript] = useState(
    'This is Inspector Verma from CBI Cyber Cell. An arrest warrant is issued for money laundering. Do not disconnect and don\'t tell anyone. Transfer ₹2,50,000 immediately within 15 minutes to verify.cyberdesk@okaxis or share your OTP.'
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [savingEvidence, setSavingEvidence] = useState(false);
  const [result, setResult] = useState<ConversationRecord | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const [health, presetRes, histRes] = await Promise.all([
        riskApi.health(),
        riskApi.getPresets(),
        riskApi.getConversationHistory(10),
      ]);
      setOnline(true);
      setApiError(null);
      setStorageMode(health.storageMode);
      setPresets(presetRes.presets);
      setHistory(histRes.items);
      if (histRes.items.length > 0) {
        setResult((prev) => prev ?? histRes.items[0]);
      }
    } catch (err) {
      setOnline(false);
      setApiError(err instanceof Error ? err.message : 'Backend unavailable');
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!monitoring) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [monitoring]);

  const toggleMonitoring = () => {
    if (monitoring) {
      setMonitoring(false);
      pushToast({
        variant: 'info',
        title: 'Simulated monitoring paused',
        description: 'No microphone stream was accessed.',
      });
    } else {
      setElapsed(0);
      setMonitoring(true);
      pushToast({
        variant: 'success',
        title: 'Live simulation active',
        description: 'Displaying synthetic real-time acoustic risk cues.',
      });
    }
  };

  const handleAnalyze = async (override?: { transcript: string; callerLabel?: string; channel?: string }) => {
    const text = (override?.transcript ?? transcript).trim();
    if (!text) {
      pushToast({
        variant: 'warning',
        title: 'Transcript is empty',
        description: 'Paste a call transcript or choose a sample scam scenario.',
      });
      return;
    }
    setAnalyzing(true);
    try {
      const record = await riskApi.analyzeConversation({
        transcript: text,
        callerLabel: override?.callerLabel ?? callerLabel,
        channel: override?.channel ?? channel,
        persist: true,
      });
      setOnline(true);
      setApiError(null);
      setResult(record);
      setHistory((prev) => [record, ...prev.filter((i) => i.id !== record.id)].slice(0, 10));
      pushToast({
        variant: record.analysis.riskScore >= 75 ? 'critical' : record.analysis.riskScore >= 50 ? 'warning' : 'success',
        title: `Conversation Risk: ${record.analysis.riskScore}/100 (${record.analysis.riskLevel})`,
        description: `${record.analysis.detectedPatterns.length} manipulation pattern(s) identified.`,
      });
    } catch {
      const localRecord = analyzeLocalTranscript({
        transcript: text,
        callerLabel: override?.callerLabel ?? callerLabel,
        channel: override?.channel ?? channel,
      });
      setOnline(false);
      setApiError('preview');
      setResult(localRecord);
      setHistory((prev) => [localRecord, ...prev.filter((i) => i.id !== localRecord.id)].slice(0, 10));
      pushToast({
        variant:
          localRecord.analysis.riskScore >= 75
            ? 'critical'
            : localRecord.analysis.riskScore >= 50
              ? 'warning'
              : 'info',
        title: `Risk: ${localRecord.analysis.riskScore}/100 (${localRecord.analysis.riskLevel})`,
        description: `Local rule engine found ${localRecord.analysis.detectedPatterns.length} pattern(s).`,
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveEvidence = async () => {
    if (!result) return;
    setSavingEvidence(true);
    try {
      const saved = await riskApi.createEvidence({
        title: `Transcript — ${result.callerLabel} (${result.analysis.riskLevel})`,
        fileName: `${result.id.toLowerCase()}.txt`,
        format: 'TXT',
        duration: 'Transcript',
        sizeMB: Math.max(0.01, Number((result.transcript.length / 1024 / 1024).toFixed(3))),
        sampleRate: 'UTF-8 NLP',
        integrityStatus:
          result.analysis.riskScore >= 70
            ? 'Flagged'
            : result.analysis.riskScore >= 35
              ? 'Warning'
              : 'Verified',
        sourceChannel: result.channel,
        notes: `NLP Risk Score ${result.analysis.riskScore}/100. Patterns: ${result.analysis.modusOperandiTags.join(', ') || 'None'}.`,
        transcriptExcerpt: result.transcript,
      });
      pushToast({
        variant: 'success',
        title: 'Saved to Evidence Vault',
        description: `${saved.id} sealed with SHA-256 digest.`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Could not save evidence',
        description: err instanceof Error ? err.message : 'Backend error.',
      });
    } finally {
      setSavingEvidence(false);
    }
  };

  const handleSendToRiskCheck = () => {
    if (!result) return;
    const entities = result.analysis.extractedEntities;
    const rawAmount = entities.amounts[0] ?? '';
    const numeric = rawAmount.replace(/[^\d.]/g, '');
    navigate(ROUTES.riskAssessment, {
      state: {
        fromConversation: true,
        conversationRiskScore: result.analysis.riskScore,
        payeeUpiId: entities.upiIds[0] ?? '',
        payeePhone: entities.phones[0] ?? '',
        payeeBankAccount: entities.bankAccounts[0] ?? '',
        amountINR: numeric || '150000',
        recipient: result.callerLabel,
        selectedFlags: [
          ...(result.analysis.categoryScores.secrecy > 0 ? ['secrecy'] : []),
          ...(result.analysis.categoryScores.beneficiary > 0 ? ['new-bank'] : []),
          ...(result.analysis.categoryScores.credential > 0 ? ['otp'] : []),
          ...(result.analysis.categoryScores.emotional > 0 ||
          result.analysis.categoryScores.threats > 0
            ? ['emotional']
            : []),
        ],
      },
    });
  };

  const analysis = result?.analysis;
  const activeEntitiesCount = useMemo(() => {
    if (!analysis) return 0;
    const e = analysis.extractedEntities;
    return (
      e.amounts.length +
      e.upiIds.length +
      e.phones.length +
      e.ifscCodes.length +
      e.bankAccounts.length +
      e.urls.length
    );
  }, [analysis]);

  const visibleFlagCount = monitoring
    ? Math.min(LIVE_SIMULATION_FLAGS.length, Math.max(1, Math.floor(elapsed / 3) + 1))
    : 0;
  const urgencySim = monitoring ? Math.min(86, 28 + elapsed * 4) : 0;
  const financeSim = monitoring ? Math.min(91, 20 + elapsed * 5) : 0;
  const manipSim = monitoring ? Math.min(72, 16 + elapsed * 3) : 0;
  const overallSim = monitoring ? Math.round((urgencySim + financeSim + manipSim) / 3) : 0;

  return (
    <AppLayout title={t.moduleTitles.liveProtectionTitle} breadcrumb={t.moduleTitles.liveProtectionBreadcrumb}>
      <div className="space-y-5">
        <BackendStatusBanner
          online={online}
          storageMode={storageMode}
          error={apiError}
          onRetry={loadInitial}
          engineNote="Gemini Semantic + 5-Language NLP Engine"
        />

        {/* Primary NLP Analyzer Workbench */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Suspicious Conversation Analyzer
                </h2>
                <InfoTip
                  title="NLP Pattern Detection"
                  text="Detects urgent money requests, legal/digital arrest threats, emotional manipulation, secrecy demands, OTP/remote-access theft, and extracts UPI/phone/bank indicators in English and Hinglish."
                  align="left"
                />
              </div>
              <Badge tone="cyan">Semantic 5-Lang NLP</Badge>
            </CardHeader>
            <CardBody className="space-y-3.5 p-4">
              {/* Scenario Presets */}
              {presets.length > 0 && (
                <div>
                  <p className="mb-1.5 font-mono text-[10px] tracking-[0.05em] text-et-text-muted uppercase">
                    Try realistic scam scenarios
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {presets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setCallerLabel(p.title);
                          setChannel(p.channel);
                          setTranscript(p.transcript);
                          void handleAnalyze({
                            transcript: p.transcript,
                            callerLabel: p.title,
                            channel: p.channel,
                          });
                        }}
                        className="cursor-pointer rounded-md border border-et-border bg-et-secondary px-2.5 py-1 text-[11.5px] font-medium text-et-text-secondary transition-colors hover:border-et-cyan/45 hover:text-et-text"
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Caller / contact label"
                  value={callerLabel}
                  onChange={(e) => setCallerLabel(e.target.value)}
                  placeholder="e.g., Unknown CBI Caller"
                />
                <Input
                  label="Channel"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="e.g., Phone / WhatsApp / SMS"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                  Call transcript or message text
                </label>
                <textarea
                  rows={5}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Paste any suspicious call transcript, WhatsApp message, or Hinglish text..."
                  className="w-full rounded-md border border-et-border bg-et-secondary p-3 text-[13px] leading-relaxed text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] text-et-text-muted">
                  {transcript.length} chars · Stored to backend history
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTranscript('')}
                    disabled={analyzing}
                  >
                    Clear
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void handleAnalyze()}
                    isLoading={analyzing}
                    leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  >
                    Analyze Conversation
                  </Button>
                </div>
              </div>

              {/* Inline Highlighted Transcript */}
              {result && analysis && (
                <div className="rounded-md border border-et-border bg-et-bg p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Highlighted Evidence Transcript ({analysis.highlightedSpans.length} phrase
                      hits)
                    </p>
                    <span className="font-mono text-[10px] text-et-text-muted">{result.id}</span>
                  </div>
                  <p className="text-[13px] leading-7 text-et-text-secondary">
                    {renderHighlightedTranscript(result.transcript, analysis.highlightedSpans)}
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Risk Engine Score Output */}
          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[13.5px] font-semibold text-et-text">NLP Risk Verdict</h2>
                <InfoTip
                  title="Composite NLP Score"
                  text="Aggregates weighted phrase hits across 8 fraud categories, extracted financial entities, and a compound escalation multiplier when multiple coercion tactics co-occur."
                />
              </div>
              {analysis ? (
                <Badge
                  tone={
                    analysis.riskLevel === 'Critical'
                      ? 'critical'
                      : analysis.riskLevel === 'High' || analysis.riskLevel === 'Elevated'
                        ? 'warning'
                        : 'success'
                  }
                  dot
                >
                  {analysis.riskLevel} Risk
                </Badge>
              ) : (
                <Badge tone="neutral">Ready</Badge>
              )}
            </CardHeader>

            <CardBody className="space-y-4 p-4">
              {!analysis ? (
                <div className="py-10 text-center text-[13px] text-et-text-muted">
                  Run an analysis to inspect phrase highlights, category breakdown, and extracted
                  indicators.
                </div>
              ) : (
                <>
                  <div className="rounded-md border border-et-border bg-et-secondary p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-[10.5px] tracking-[0.06em] text-et-text-muted uppercase">
                        Conversation Risk Score
                      </span>
                      <span
                        className={cn(
                          'font-mono text-[32px] font-semibold tabular',
                          analysis.riskScore >= 75
                            ? 'text-et-critical'
                            : analysis.riskScore >= 35
                              ? 'text-et-warning'
                              : 'text-et-success'
                        )}
                      >
                        {analysis.riskScore}
                        <span className="text-[14px] text-et-text-muted">/100</span>
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-et-elevated">
                      <div
                        className={cn(
                          'h-full transition-all duration-300',
                          analysis.riskScore >= 75
                            ? 'bg-et-critical'
                            : analysis.riskScore >= 35
                              ? 'bg-et-warning'
                              : 'bg-et-success'
                        )}
                        style={{ width: `${analysis.riskScore}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[12px] font-medium text-et-text">{analysis.verdict}</p>
                  </div>

                  {/* Semantic Sentence Meaning & Legitimacy Check */}
                  {analysis.semanticAnalysis && (
                    <div
                      className={cn(
                        'rounded-md border p-3.5 text-[12px]',
                        analysis.semanticAnalysis.legitimacy === 'FRAUDULENT'
                          ? 'border-et-critical/45 bg-et-critical/10'
                          : analysis.semanticAnalysis.legitimacy === 'SUSPICIOUS'
                            ? 'border-et-warning/45 bg-et-warning/10'
                            : 'border-et-success/40 bg-et-success/10'
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                          <Sparkles className="h-3.5 w-3.5 text-et-cyan" aria-hidden="true" />
                          Sentence Meaning Check
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded border border-et-border bg-et-bg px-1.5 py-0.5 font-mono text-[9.5px] text-et-text-muted">
                            {analysis.semanticAnalysis.engine === 'gemini-2.5-flash'
                              ? 'Gemini Semantic'
                              : 'Heuristic NLP'}
                          </span>
                          <Badge
                            tone={
                              analysis.semanticAnalysis.legitimacy === 'FRAUDULENT'
                                ? 'critical'
                                : analysis.semanticAnalysis.legitimacy === 'SUSPICIOUS'
                                  ? 'warning'
                                  : 'success'
                            }
                            dot
                          >
                            {analysis.semanticAnalysis.legitimacy}
                          </Badge>
                        </div>
                      </div>

                      <p
                        className={cn(
                          'mt-2 text-[13px] font-semibold',
                          analysis.semanticAnalysis.legitimacy === 'FRAUDULENT'
                            ? 'text-et-critical'
                            : analysis.semanticAnalysis.legitimacy === 'SUSPICIOUS'
                              ? 'text-et-warning'
                              : 'text-et-success'
                        )}
                      >
                        {analysis.semanticAnalysis.intent}
                      </p>
                      <p className="mt-1 leading-relaxed text-et-text-secondary">
                        {analysis.semanticAnalysis.reasoning}
                      </p>

                      {analysis.semanticAnalysis.suspiciousSentences.length > 0 && (
                        <div className="mt-2.5 space-y-1.5 border-t border-et-border/60 pt-2">
                          <p className="font-mono text-[9.5px] tracking-[0.05em] text-et-text-muted uppercase">
                            Flagged Sentence Breakdown
                          </p>
                          {analysis.semanticAnalysis.suspiciousSentences.slice(0, 4).map((s, idx) => (
                            <div
                              key={`${idx}-${s.sentence.slice(0, 12)}`}
                              className="rounded border border-et-border bg-et-bg/90 px-2.5 py-1.5"
                            >
                              <p className="text-[11.5px] font-medium text-et-text">
                                &ldquo;{s.sentence}&rdquo;
                              </p>
                              <p className="mt-0.5 text-[11px] text-et-text-secondary">
                                <span
                                  className={cn(
                                    'mr-1.5 font-mono text-[9.5px] uppercase',
                                    s.severity === 'High' ? 'text-et-critical' : 'text-et-warning'
                                  )}
                                >
                                  {s.severity}:
                                </span>
                                {s.reason}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Category Score Bars */}
                  <div className="space-y-2.5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Detected Signal Dimensions
                    </p>
                    {Object.entries(analysis.categoryScores)
                      .filter(([, score]) => score > 0)
                      .sort((a, b) => b[1] - a[1])
                      .map(([key, score]) => {
                        const meta = CATEGORY_META[key] ?? { label: key, bar: 'bg-et-cyan' };
                        return (
                          <div key={key}>
                            <div className="mb-1 flex items-center justify-between text-[11.5px]">
                              <span className="text-et-text-secondary">{meta.label}</span>
                              <span className="font-mono font-medium text-et-text tabular">
                                {score}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-et-elevated">
                              <div
                                className={cn('h-full transition-all duration-300', meta.bar)}
                                style={{ width: `${score}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    {analysis.detectedPatterns.length === 0 && (
                      <p className="text-[12px] text-et-success">
                        No suspicious coercion or payment manipulation categories triggered.
                      </p>
                    )}
                  </div>

                  {/* Extracted Entities */}
                  <div className="rounded-md border border-et-border bg-et-bg p-3">
                    <p className="mb-2 font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Extracted Indicators ({activeEntitiesCount})
                    </p>
                    {activeEntitiesCount === 0 ? (
                      <p className="text-[11.5px] text-et-text-muted">
                        No monetary amounts, UPI IDs, phones, or bank accounts detected.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.extractedEntities.amounts.map((v) => (
                          <Badge key={`amt-${v}`} tone="warning">
                            AMT: {v}
                          </Badge>
                        ))}
                        {analysis.extractedEntities.upiIds.map((v) => (
                          <Badge key={`upi-${v}`} tone="critical">
                            UPI: {v}
                          </Badge>
                        ))}
                        {analysis.extractedEntities.phones.map((v) => (
                          <Badge key={`ph-${v}`} tone="cyan">
                            TEL: {v}
                          </Badge>
                        ))}
                        {analysis.extractedEntities.bankAccounts.map((v) => (
                          <Badge key={`bk-${v}`} tone="critical">
                            A/C: {v}
                          </Badge>
                        ))}
                        {analysis.extractedEntities.ifscCodes.map((v) => (
                          <Badge key={`if-${v}`} tone="neutral">
                            IFSC: {v}
                          </Badge>
                        ))}
                        {analysis.extractedEntities.urls.map((v) => (
                          <Badge key={`url-${v}`} tone="warning">
                            URL: {v}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cross-Module Actions */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleSendToRiskCheck}
                      rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Pre-Payment Check
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleSaveEvidence()}
                      isLoading={savingEvidence}
                      leftIcon={<Archive className="h-3.5 w-3.5" />}
                    >
                      Save as Evidence
                    </Button>
                  </div>

                  {/* Recommendations */}
                  <div className="border-t border-et-border pt-3">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Recommended Action
                    </p>
                    <ul className="mt-2 space-y-1.5 text-[12px] text-et-text-secondary">
                      {analysis.recommendedActions.map((step) => (
                        <li key={step} className="flex items-start gap-2">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-cyan" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Recent Analyzed Conversations */}
        {history.length > 0 && (
          <Card>
            <CardHeader className="px-4 py-3">
              <h3 className="text-[13.5px] font-semibold text-et-text">
                Recent Analyzed Conversations
              </h3>
              <span className="font-mono text-[10.5px] text-et-text-muted">
                Click any row to inspect
              </span>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-[12.5px]">
                <thead className="border-b border-et-border bg-et-secondary font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">ID / Caller</th>
                    <th className="px-3 py-2.5 font-medium">Channel</th>
                    <th className="px-3 py-2.5 font-medium">Risk Score</th>
                    <th className="px-3 py-2.5 font-medium">Patterns</th>
                    <th className="px-4 py-2.5 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-et-border">
                  {history.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setResult(item);
                        setTranscript(item.transcript);
                        setCallerLabel(item.callerLabel);
                        setChannel(item.channel);
                      }}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-et-elevated/70',
                        result?.id === item.id && 'bg-et-elevated/50'
                      )}
                    >
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-et-text">{item.callerLabel}</p>
                        <p className="font-mono text-[10.5px] text-et-text-muted">{item.id}</p>
                      </td>
                      <td className="px-3 py-2.5 text-et-text-secondary">{item.channel}</td>
                      <td className="px-3 py-2.5">
                        <Badge
                          tone={
                            item.analysis.riskScore >= 75
                              ? 'critical'
                              : item.analysis.riskScore >= 35
                                ? 'warning'
                                : 'success'
                          }
                          dot
                        >
                          {item.analysis.riskScore}/100 · {item.analysis.riskLevel}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-et-cyan">
                        {item.analysis.detectedPatterns.length} flagged
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11px] text-et-text-muted tabular">
                        {item.displayTime}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Simulated Live Acoustic Monitor */}
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-md border',
                  monitoring
                    ? 'border-et-critical/40 bg-et-critical/10 text-et-critical'
                    : 'border-et-border bg-et-secondary text-et-text-muted'
                )}
              >
                <Radio className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[14.5px] font-semibold text-et-text">
                    {monitoring ? 'Acoustic Call Monitor (Simulated)' : 'Live Call Monitor Demo'}
                  </h2>
                  <Badge tone={monitoring ? 'critical' : 'neutral'} dot>
                    {monitoring ? `Risk ${overallSim}/100` : 'Standby'}
                  </Badge>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-et-text-muted tabular">
                  Duration: {formatTimer(elapsed)} · No microphone accessed
                </p>
              </div>
            </div>

            <Button
              variant={monitoring ? 'danger' : 'outline'}
              size="sm"
              onClick={toggleMonitoring}
              leftIcon={
                monitoring ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />
              }
            >
              {monitoring ? 'Stop Simulation' : 'Start Live Simulation'}
            </Button>
          </div>

          <div className="mt-3 rounded-md border border-et-border bg-et-bg px-3 py-2">
            <PulseWaveform
              variant={monitoring ? (overallSim > 65 ? 'alert' : 'caution') : 'idle'}
              height={84}
              active={monitoring}
              speed={1.25}
            />
          </div>

          {monitoring && visibleFlagCount > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {LIVE_SIMULATION_FLAGS.slice(0, visibleFlagCount).map((flag) => (
                <div
                  key={flag.id}
                  className="rounded-md border border-et-border bg-et-secondary p-2.5 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={flag.riskWeight === 'High' ? 'critical' : 'warning'}>
                      {flag.signal}
                    </Badge>
                    <span className="font-mono text-[10px] text-et-text-muted">{flag.timestamp}</span>
                  </div>
                  <p className="mt-1.5 text-et-text">{flag.excerpt}</p>
                </div>
              ))}
            </div>
          )}

          {!monitoring && (
            <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-et-text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-et-cyan" />
              Use the Conversation Analyzer above for real backend NLP scoring, or start this
              oscilloscope simulation to preview live call signaling.
            </p>
          )}
        </Card>
      </div>
    </AppLayout>
  );
}
