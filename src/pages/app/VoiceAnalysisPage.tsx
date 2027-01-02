import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  Info,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { InfoTip } from '@/components/ui/InfoTip';
import { PulseWaveform } from '@/components/ui/PulseWaveform';
import { RECENT_VOICE_ANALYSES } from '@/data/mockPhase2';
import { useToast } from '@/hooks/useToast';
import { analyzeUploadedRecording } from '@/lib/audioAnalyzer';
import type { VoiceAnalysisRecord } from '@/types/phase2';
import { cn } from '@/lib/utils';

const ANALYSIS_STEPS = [
  'Validating audio container & metadata',
  'Scanning harmonic continuity & phase coherence',
  'Evaluating synthetic voice probability markers',
  'Generating advisory summary',
];

export function VoiceAnalysisPage() {
  const location = useLocation();
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initialId = (location.state as { selectedId?: string } | null)?.selectedId;
  const initialRecord =
    RECENT_VOICE_ANALYSES.find((r) => r.id === initialId) ?? RECENT_VOICE_ANALYSES[0];

  const [selected, setSelected] = useState<VoiceAnalysisRecord>(initialRecord);
  const [samples, setSamples] = useState<VoiceAnalysisRecord[]>(RECENT_VOICE_ANALYSES);
  const [uploadTranscript, setUploadTranscript] = useState('');
  const [dragging, setDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(24);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(ANALYSIS_STEPS.length);

  // Mock playback progression
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setPlayProgress((prev) => {
        if (prev >= 100) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 2;
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const runMockAnalysis = (record: VoiceAnalysisRecord) => {
    setSelected(record);
    setIsPlaying(false);
    setPlayProgress(0);
    setIsAnalyzing(true);
    setAnalysisStep(0);

    ANALYSIS_STEPS.forEach((_step, idx) => {
      window.setTimeout(() => {
        setAnalysisStep(idx + 1);
        if (idx === ANALYSIS_STEPS.length - 1) {
          setIsAnalyzing(false);
          pushToast({
            variant:
              record.classification === 'Potentially Synthetic'
                ? 'warning'
                : record.classification === 'Inconclusive'
                  ? 'info'
                  : 'success',
            title: 'Analysis complete (mock)',
            description: `${record.fileName}: ${record.classification}`,
          });
        }
      }, (idx + 1) * 420);
    });
  };

  const handleFileSelected = async (file: File) => {
    setIsPlaying(false);
    setPlayProgress(0);
    setIsAnalyzing(true);
    setAnalysisStep(1);

    try {
      const { record, mode } = await analyzeUploadedRecording(file, uploadTranscript);
      setAnalysisStep(3);
      window.setTimeout(() => {
        setSelected(record);
        setSamples((prev) => [record, ...prev.slice(0, 7)]);
        setAnalysisStep(ANALYSIS_STEPS.length);
        setIsAnalyzing(false);
        pushToast({
          variant:
            record.classification === 'Potentially Synthetic'
              ? 'warning'
              : record.classification === 'Inconclusive'
                ? 'info'
                : 'success',
          title: `Classified: ${record.classification} (${record.syntheticProbability.toFixed(0)}%)`,
          description:
            mode === 'backend'
              ? `Analyzed via live EchoTrace API (${record.fileName}).`
              : `Analyzed via browser Web Audio + rule scanner (${record.fileName}).`,
        });
      }, 360);
    } catch {
      setIsAnalyzing(false);
      pushToast({
        variant: 'critical',
        title: 'Could not read audio file',
        description: 'Try uploading a standard WAV, MP3, M4A, or OGG recording.',
      });
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelected(file);
  };

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelected(file);
  };

  const tone =
    selected.classification === 'Potentially Synthetic'
      ? 'critical'
      : selected.classification === 'Inconclusive'
        ? 'warning'
        : 'success';

  const waveVariant =
    selected.classification === 'Potentially Synthetic'
      ? 'alert'
      : selected.classification === 'Inconclusive'
        ? 'caution'
        : 'nominal';

  return (
    <AppLayout title="Voice Analysis" breadcrumb="Acoustic Workspace">
      <div className="space-y-5">
        {/* Probabilistic Disclaimer */}
        <div className="flex items-start gap-2.5 rounded-md border border-et-border bg-et-surface px-4 py-2.5 text-[12px] text-et-text-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
          <p>
            <span className="font-medium text-et-text">Probabilistic Advisory:</span> AI voice
            detection results are probabilistic decision-support indicators and do not
            independently establish fraud or authenticity. All analysis here uses frontend mock
            states.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Upload + Sample List */}
          <div className="space-y-4 lg:col-span-5">
            <Card>
              <CardHeader className="px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[13.5px] font-semibold text-et-text">Upload Recording</h2>
                  <InfoTip
                    title="Upload Audio"
                    text="Drop any local audio file to simulate the EchoTrace inspection flow. Files stay in your browser and are never transmitted."
                    align="left"
                  />
                </div>
                <span className="font-mono text-[10px] text-et-text-muted">WAV · MP3 · M4A · OGG</span>
              </CardHeader>
              <CardBody className="p-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                  }}
                  className={cn(
                    'flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-7 text-center transition-colors',
                    dragging
                      ? 'border-et-cyan bg-et-cyan/10'
                      : 'border-et-border-strong bg-et-bg hover:border-et-cyan/60'
                  )}
                >
                  <Upload className="h-5 w-5 text-et-cyan" aria-hidden="true" />
                  <p className="mt-2.5 text-[13px] font-medium text-et-text">
                    Drag & drop audio file, or click to browse
                  </p>
                  <p className="mt-1 text-[11.5px] text-et-text-muted">
                    Client-side mock inspection · Max 50 MB
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={onFileInput}
                    className="hidden"
                  />
                </div>
                <div className="mt-3">
                  <label className="mb-1 block text-[11.5px] font-medium text-et-text-secondary">
                    Optional call transcript (improves fraud categorization)
                  </label>
                  <textarea
                    rows={2}
                    value={uploadTranscript}
                    onChange={(e) => setUploadTranscript(e.target.value)}
                    placeholder="Paste what the caller said (English / Hinglish), e.g. 'Urgent transfer via UPI, don't tell anyone...'"
                    className="w-full rounded-md border border-et-border bg-et-bg px-3 py-2 text-[12px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader className="px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-[13.5px] font-semibold text-et-text">Sample Recordings</h2>
                  <InfoTip
                    title="Sample Library"
                    text="Select any pre-loaded demonstration clip to run the simulated multi-stage inspection pipeline."
                    align="left"
                  />
                </div>
              </CardHeader>
              <div className="divide-y divide-et-border">
                {samples.map((rec) => {
                  const active = rec.id === selected.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => runMockAnalysis(rec)}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                        active ? 'bg-et-elevated' : 'hover:bg-et-surface'
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <FileAudio
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            active ? 'text-et-cyan' : 'text-et-text-muted'
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-et-text">
                            {rec.title}
                          </p>
                          <p className="truncate font-mono text-[10.5px] text-et-text-muted tabular">
                            {rec.format} · {rec.duration} · {rec.size}
                          </p>
                        </div>
                      </div>
                      <Badge
                        tone={
                          rec.classification === 'Potentially Synthetic'
                            ? 'critical'
                            : rec.classification === 'Inconclusive'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {rec.syntheticProbability.toFixed(0)}%
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Right: Pulse Waveform Player + Analysis Results */}
          <div className="space-y-4 lg:col-span-7">
            <Card>
              <CardHeader className="px-4 py-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-semibold text-et-text">
                    {selected.title}
                  </h2>
                  <p className="font-mono text-[10.5px] text-et-text-muted tabular">
                    {selected.id} · {selected.fileName} · {selected.sampleRate}
                  </p>
                </div>
                <Badge tone={tone} dot>
                  {isAnalyzing ? 'Analyzing...' : selected.classification}
                </Badge>
              </CardHeader>

              <CardBody className="space-y-4 p-4">
                {/* Pulse waveform frame */}
                <div className="rounded-md border border-et-border bg-et-bg px-3 py-2">
                  <PulseWaveform
                    variant={isAnalyzing ? 'nominal' : waveVariant}
                    height={112}
                    active={isPlaying || isAnalyzing}
                    speed={isPlaying ? 1.35 : 0.9}
                  />
                </div>

                {/* Mock playback controls */}
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsPlaying((prev) => !prev)}
                    leftIcon={
                      isPlaying ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )
                    }
                  >
                    {isPlaying ? 'Pause' : 'Play Mock'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setPlayProgress(0);
                    }}
                    aria-label="Reset playback"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-et-border bg-et-surface text-et-text-secondary hover:text-et-text"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <div className="flex min-w-[140px] flex-1 items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-et-elevated">
                      <div
                        className="h-full bg-et-cyan transition-all duration-150"
                        style={{ width: `${playProgress}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-et-text-muted tabular">
                      {selected.duration}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isAnalyzing}
                    onClick={() => runMockAnalysis(selected)}
                  >
                    Re-Analyze
                  </Button>
                </div>

                {/* Progress stages while analyzing */}
                {isAnalyzing && (
                  <div className="space-y-1.5 rounded-md border border-et-cyan/30 bg-et-bg p-3">
                    {ANALYSIS_STEPS.map((label, idx) => (
                      <div key={label} className="flex items-center justify-between text-[12px]">
                        <span
                          className={
                            idx < analysisStep ? 'text-et-text' : 'text-et-text-muted'
                          }
                        >
                          {label}
                        </span>
                        <span className="font-mono text-[10px] text-et-cyan uppercase">
                          {idx < analysisStep ? 'Done' : idx === analysisStep ? 'Running' : 'Wait'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Result KPIs */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-md border border-et-border bg-et-secondary p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                        Synthetic Prob.
                      </span>
                      <InfoTip
                        title="Synthetic Probability"
                        text="Mock score estimating likelihood of neural synthesis or voice conversion. Treat high values as a prompt to verify out-of-band."
                      />
                    </div>
                    <p
                      className={cn(
                        'mt-1 font-mono text-[20px] font-semibold tabular',
                        tone === 'critical'
                          ? 'text-et-critical'
                          : tone === 'warning'
                            ? 'text-et-warning'
                            : 'text-et-success'
                      )}
                    >
                      {selected.syntheticProbability.toFixed(1)}%
                    </p>
                  </div>

                  <div className="rounded-md border border-et-border bg-et-secondary p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                        Confidence
                      </span>
                      <InfoTip
                        title="Confidence Score"
                        text="Indicates signal quality and bandwidth sufficiency for the classification estimate."
                      />
                    </div>
                    <p className="mt-1 font-mono text-[20px] font-semibold text-et-text tabular">
                      {selected.confidenceScore.toFixed(1)}%
                    </p>
                  </div>

                  <div className="col-span-2 rounded-md border border-et-border bg-et-secondary p-3 sm:col-span-1">
                    <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                      Integrity
                    </span>
                    <p className="mt-1 text-[16px] font-semibold text-et-text">
                      {selected.integrityStatus}
                    </p>
                  </div>
                </div>

                {/* Summary */}
                <div className="rounded-md border border-et-border bg-et-secondary p-3.5">
                  <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                    Analysis Summary
                  </p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-et-text-secondary">
                    {selected.summary}
                  </p>
                </div>

                {/* Detected anomalies & integrity checks */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-md border border-et-border bg-et-secondary p-3.5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Detected Anomalies
                    </p>
                    {selected.anomalies.length === 0 ? (
                      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-et-success">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>No synthetic anomalies flagged</span>
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {selected.anomalies.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2 text-[12px] text-et-text-secondary"
                          >
                            <AlertTriangle
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-et-warning"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-md border border-et-border bg-et-secondary p-3.5">
                    <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                      Audio Integrity Checks
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {selected.integrityChecks.map((check) => (
                        <li
                          key={check.label}
                          className="flex items-center justify-between gap-2 text-[12px]"
                        >
                          <span className="truncate text-et-text-secondary">{check.label}</span>
                          <span
                            className={cn(
                              'shrink-0 font-mono text-[10.5px] uppercase',
                              check.status === 'pass'
                                ? 'text-et-success'
                                : check.status === 'warn'
                                  ? 'text-et-warning'
                                  : 'text-et-critical'
                            )}
                          >
                            {check.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

