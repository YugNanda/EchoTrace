import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  Info,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoTip } from '@/components/ui/InfoTip';
import { PulseWaveform } from '@/components/ui/PulseWaveform';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  analyzeUploadedRecording,
  classifyFromTranscript,
  formatAudioTime,
} from '@/lib/audioAnalyzer';
import { loadUserAnalyses, saveUserAnalyses } from '@/lib/userStore';
import { loadVoiceprints } from '@/lib/voiceprint';
import type { VoiceAnalysisRecord } from '@/types/phase2';
import { cn } from '@/lib/utils';

const ANALYSIS_STEPS = [
  'Loading real audio playback & container metadata',
  'Decoding waveform energy, sample rate & silence ratio',
  'Extracting speech transcript (Cloud STT / Live Mic / Manual)',
  'Classifying multilingual Hindi / Hinglish / English fraud signals',
];

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceAnalysisPage() {
  const location = useLocation();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const userEmail = user?.email ?? 'anonymous';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const initialList = loadUserAnalyses(userEmail);
  const initialId = (location.state as { selectedId?: string } | null)?.selectedId;
  const initialRecord =
    initialList.find((r) => r.id === initialId) ?? initialList[0] ?? null;

  const [selected, setSelected] = useState<VoiceAnalysisRecord | null>(initialRecord);
  const [samples, setSamples] = useState<VoiceAnalysisRecord[]>(initialList);
  const [voiceprints, setVoiceprints] = useState(() => loadVoiceprints(userEmail));
  const [uploadTranscript, setUploadTranscript] = useState('');
  const [sttLang, setSttLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setVoiceprints(loadVoiceprints(userEmail));
  }, [userEmail]);

  // Real playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [mockProgress, setMockProgress] = useState(0);

  // Analysis & live mic state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(ANALYSIS_STEPS.length);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');

  // Clean up object URLs & active mic on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      createdUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Sync audio element when selected recording changes
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setDurationSec(0);
    setMockProgress(0);
    setLiveTranscript(selected?.transcript ?? '');
  }, [selected?.id]);

  // Fallback progress animation ONLY for built-in sample clips without real audioUrl
  useEffect(() => {
    if (!selected || selected.audioUrl || !isPlaying) return;
    const timer = window.setInterval(() => {
      setMockProgress((prev) => {
        if (prev >= 100) {
          setIsPlaying(false);
          return 0;
        }
        return prev + 2;
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [isPlaying, selected]);

  const togglePlayback = async () => {
    if (!selected) return;
    if (selected.audioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch {
          pushToast({
            variant: 'warning',
            title: 'Playback blocked',
            description: 'Click play again or check that this audio format is supported by your browser.',
          });
        }
      }
    } else {
      setIsPlaying((prev) => !prev);
    }
  };

  const resetPlayback = () => {
    if (selected?.audioUrl && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setMockProgress(0);
  };

  const handleSeek = (percent: number) => {
    if (selected?.audioUrl && audioRef.current && durationSec > 0) {
      const nextTime = (percent / 100) * durationSec;
      audioRef.current.currentTime = nextTime;
      setCurrentTime(nextTime);
    } else {
      setMockProgress(percent);
    }
  };

  const runSampleAnalysis = (record: VoiceAnalysisRecord) => {
    resetPlayback();
    setSelected(record);
    setIsAnalyzing(true);
    setAnalysisStep(0);

    ANALYSIS_STEPS.forEach((_step, idx) => {
      window.setTimeout(() => {
        setAnalysisStep(idx + 1);
        if (idx === ANALYSIS_STEPS.length - 1) {
          setIsAnalyzing(false);
        }
      }, (idx + 1) * 260);
    });
  };

  const handleFileSelected = async (file: File) => {
    resetPlayback();
    setIsAnalyzing(true);
    setAnalysisStep(1);

    try {
      const langParam = sttLang === 'hi-IN' ? 'hi' : 'en';
      const enrolled = loadVoiceprints(userEmail);
      setVoiceprints(enrolled);
      const { record, mode } = await analyzeUploadedRecording(
        file,
        uploadTranscript,
        langParam,
        enrolled
      );
      if (record.audioUrl) createdUrlsRef.current.push(record.audioUrl);

      setAnalysisStep(3);
      window.setTimeout(() => {
        setSelected(record);
        setSamples((prev) => {
          const next = [record, ...prev.filter((r) => r.id !== record.id)].slice(0, 15);
          saveUserAnalyses(userEmail, next);
          return next;
        });
        setLiveTranscript(record.transcript ?? '');
        setAnalysisStep(ANALYSIS_STEPS.length);
        setIsAnalyzing(false);

        if (mode === 'stt') {
          pushToast({
            variant: record.classification === 'Potentially Synthetic' ? 'critical' : 'success',
            title: `Transcribed & classified: ${record.classification}`,
            description: `Extracted speech and scored ${record.syntheticProbability.toFixed(0)}/100.`,
          });
        } else if (mode === 'transcript') {
          pushToast({
            variant: record.classification === 'Potentially Synthetic' ? 'critical' : 'info',
            title: `Classified: ${record.classification} (${record.syntheticProbability.toFixed(0)}%)`,
            description: 'Audio ready to play + transcript analyzed.',
          });
        } else {
          pushToast({
            variant: 'warning',
            title: 'Recording ready to play',
            description: 'Use "Capture Live Mic" while playing or paste transcript to classify speech.',
          });
        }
      }, 280);
    } catch {
      setIsAnalyzing(false);
      pushToast({
        variant: 'critical',
        title: 'Could not read audio file',
        description: 'Try uploading a standard WAV, MP3, M4A, OGG, or WEBM recording.',
      });
    }
  };

  const handleReclassifyText = (textOverride?: string) => {
    if (!selected) return;
    const text = (textOverride ?? liveTranscript).trim();
    if (!text) {
      pushToast({
        variant: 'warning',
        title: 'Transcript is empty',
        description: 'Capture live mic speech or paste what was said in the call.',
      });
      return;
    }

    const updated = classifyFromTranscript(selected, text, isListening ? 'live_mic' : 'manual');
    setSelected(updated);
    setSamples((prev) => {
      const next = prev.map((item) => (item.id === updated.id ? updated : item));
      saveUserAnalyses(userEmail, next);
      return next;
    });
    pushToast({
      variant:
        updated.classification === 'Potentially Synthetic'
          ? 'critical'
          : updated.classification === 'Inconclusive'
            ? 'warning'
            : 'success',
      title: `Updated: ${updated.classification} (${updated.syntheticProbability.toFixed(0)}%)`,
      description: `NLP fraud score: ${updated.nlpRiskScore ?? 0}/100`,
    });
  };

  const toggleLiveMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      pushToast({
        variant: 'warning',
        title: 'Browser speech recognition unavailable',
        description: 'Open in Chrome or Edge for live microphone transcription.',
      });
      return;
    }

    const recognition = new Ctor();
    recognition.lang = sttLang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (ev) => {
      let combined = '';
      for (let i = 0; i < ev.results.length; i++) {
        combined += ev.results[i][0].transcript + ' ';
      }
      const cleaned = combined.trim();
      setLiveTranscript(cleaned);
      if (cleaned.length >= 6 && selected) {
        const updated = classifyFromTranscript(selected, cleaned, 'live_mic');
        setSelected(updated);
        setSamples((prev) => {
          const next = prev.map((item) => (item.id === updated.id ? updated : item));
          saveUserAnalyses(userEmail, next);
          return next;
        });
      }
    };

    recognition.onerror = (ev) => {
      setIsListening(false);
      if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        pushToast({
          variant: 'warning',
          title: 'Microphone capture stopped',
          description: `Speech error: ${ev.error}. Ensure microphone permission is allowed.`,
        });
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
    pushToast({
      variant: 'info',
      title: `Live Mic active (${sttLang === 'hi-IN' ? 'Hindi' : 'English India'})`,
      description: 'Speak or play your uploaded recording to transcribe and classify in real time.',
    });
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileSelected(file);
  };

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFileSelected(file);
    e.target.value = '';
  };

  const progressPct = selected?.audioUrl
    ? durationSec > 0
      ? Math.min(100, (currentTime / durationSec) * 100)
      : 0
    : mockProgress;

  const tone =
    selected?.classification === 'Potentially Synthetic'
      ? 'critical'
      : selected?.classification === 'Inconclusive'
        ? 'warning'
        : 'success';

  const waveVariant =
    selected?.classification === 'Potentially Synthetic'
      ? 'alert'
      : selected?.classification === 'Inconclusive'
        ? 'caution'
        : 'nominal';

  return (
    <AppLayout title="Voice Analysis" breadcrumb="Real-Time Audio & Speech">
      <div className="space-y-5">
        {/* Hidden real HTML5 audio player bound to uploaded recording */}
        {selected?.audioUrl && (
          <audio
            ref={audioRef}
            src={selected.audioUrl}
            preload="metadata"
            onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setIsPlaying(false)}
          />
        )}

        <div className="flex items-start gap-2.5 rounded-md border border-et-border bg-et-surface px-4 py-2.5 text-[12px] text-et-text-secondary">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
          <p>
            Upload any call recording to <strong className="text-et-text">listen directly</strong>,{' '}
            <strong className="text-et-text">extract speech text</strong> (via Cloud STT when{' '}
            <code className="font-mono text-[10.5px] text-et-cyan">GEMINI_API_KEY</code> is set,
            or live browser microphone capture in <strong className="text-et-text">Hindi / English</strong>),
            and classify scam patterns in real time.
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
                    text="Drop any WAV, MP3, M4A, OGG, or WEBM file to play it back immediately and run acoustic + speech fraud analysis."
                    align="left"
                  />
                </div>
                <span className="font-mono text-[10px] text-et-text-muted">WAV · MP3 · M4A · OGG</span>
              </CardHeader>
              <CardBody className="space-y-3 p-4">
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
                    'flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-6 text-center transition-colors',
                    dragging
                      ? 'border-et-cyan bg-et-cyan/10'
                      : 'border-et-border-strong bg-et-bg hover:border-et-cyan/60'
                  )}
                >
                  <Upload className="h-5 w-5 text-et-cyan" aria-hidden="true" />
                  <p className="mt-2 text-[13px] font-medium text-et-text">
                    Drag &amp; drop recording, or click to upload
                  </p>
                  <p className="mt-1 text-[11px] text-et-text-muted">
                    Instant playback + speech fraud screening · Max 25 MB
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={onFileInput}
                    className="hidden"
                  />
                </div>

                {/* Language selector */}
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="text-et-text-secondary">Speech language:</span>
                  <div className="inline-flex rounded border border-et-border bg-et-bg p-0.5">
                    <button
                      type="button"
                      onClick={() => setSttLang('hi-IN')}
                      className={cn(
                        'cursor-pointer rounded-sm px-2.5 py-1 font-mono text-[10.5px] transition-colors',
                        sttLang === 'hi-IN'
                          ? 'bg-et-elevated text-et-cyan'
                          : 'text-et-text-muted hover:text-et-text'
                      )}
                    >
                      Hindi (hi-IN)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSttLang('en-IN')}
                      className={cn(
                        'cursor-pointer rounded-sm px-2.5 py-1 font-mono text-[10.5px] transition-colors',
                        sttLang === 'en-IN'
                          ? 'bg-et-elevated text-et-cyan'
                          : 'text-et-text-muted hover:text-et-text'
                      )}
                    >
                      English (en-IN)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-et-text-secondary">
                    Optional transcript before upload
                  </label>
                  <textarea
                    rows={2}
                    value={uploadTranscript}
                    onChange={(e) => setUploadTranscript(e.target.value)}
                    placeholder="Optional: paste Hindi, Hinglish, or English words heard..."
                    className="w-full rounded-md border border-et-border bg-et-bg px-3 py-2 text-[12px] text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader className="px-4 py-3">
                <h2 className="text-[13.5px] font-semibold text-et-text">Recordings Queue</h2>
              </CardHeader>
              <div className="divide-y divide-et-border">
                {samples.length === 0 ? (
                  <p className="px-4 py-6 text-center text-[12px] text-et-text-muted">
                    No recordings analyzed yet. Upload a call recording above to begin.
                  </p>
                ) : (
                  samples.map((rec) => {
                  const active = rec.id === selected?.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => runSampleAnalysis(rec)}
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
                            {rec.format} · {rec.duration} · {rec.audioUrl ? 'Playable' : rec.size}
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
                }))}
              </div>
            </Card>
          </div>

          {/* Right: Real Audio Player + Live Transcript + Results */}
          <div className="space-y-4 lg:col-span-7">
            {!selected ? (
              <Card className="p-8">
                <EmptyState
                  icon={<FileAudio className="h-5 w-5" aria-hidden="true" />}
                  title="Ready for real-time audio analysis"
                  description="Upload a real call recording on the left to play it back, extract Hindi / Hinglish / English speech via Gemini Cloud STT, check scam phrases, and compare its frequency against your enrolled Voiceprint Vault."
                  action={
                    voiceprints.length === 0 ? (
                      <Link to={ROUTES.voiceprintVault}>
                        <Button variant="secondary" size="sm">
                          Enroll Trusted Voices First ({voiceprints.length}/5)
                        </Button>
                      </Link>
                    ) : undefined
                  }
                />
              </Card>
            ) : (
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
                  {isAnalyzing
                    ? 'Analyzing...'
                    : selected.classification === 'Potentially Synthetic'
                      ? 'High Fraud Risk'
                      : selected.classification}
                </Badge>
              </CardHeader>

              <CardBody className="space-y-4 p-4">
                {/* Pulse waveform frame */}
                <div className="rounded-md border border-et-border bg-et-bg px-3 py-2">
                  <PulseWaveform
                    variant={isAnalyzing ? 'nominal' : waveVariant}
                    height={104}
                    active={isPlaying || isAnalyzing || isListening}
                    speed={isPlaying || isListening ? 1.35 : 0.85}
                  />
                </div>

                {/* Real seekable audio player controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void togglePlayback()}
                    leftIcon={
                      isPlaying ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )
                    }
                  >
                    {selected.audioUrl
                      ? isPlaying
                        ? 'Pause Audio'
                        : 'Play Recording'
                      : isPlaying
                        ? 'Pause Preview'
                        : 'Play Preview'}
                  </Button>

                  <button
                    type="button"
                    onClick={resetPlayback}
                    aria-label="Reset playback"
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-et-border bg-et-surface text-et-text-secondary hover:text-et-text"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>

                  <div className="flex min-w-[140px] flex-1 items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={progressPct}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      aria-label="Audio playback progress"
                      className="h-1.5 flex-1 cursor-pointer accent-[#22D3EE]"
                    />
                    <span className="shrink-0 font-mono text-[10.5px] text-et-text-muted tabular">
                      {selected.audioUrl
                        ? `${formatAudioTime(currentTime)} / ${formatAudioTime(durationSec)}`
                        : selected.duration}
                    </span>
                  </div>

                  <Button
                    variant={isListening ? 'danger' : 'secondary'}
                    size="sm"
                    onClick={toggleLiveMic}
                    leftIcon={
                      isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />
                    }
                  >
                    {isListening ? 'Stop Mic' : 'Capture Live Mic'}
                  </Button>
                </div>

                {/* Progress steps while analyzing */}
                {isAnalyzing && (
                  <div className="space-y-1.5 rounded-md border border-et-cyan/30 bg-et-bg p-3">
                    {ANALYSIS_STEPS.map((label, idx) => (
                      <div key={label} className="flex items-center justify-between text-[12px]">
                        <span className={idx < analysisStep ? 'text-et-text' : 'text-et-text-muted'}>
                          {label}
                        </span>
                        <span className="font-mono text-[10px] text-et-cyan uppercase">
                          {idx < analysisStep ? 'Done' : idx === analysisStep ? 'Running' : 'Wait'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Extracted Transcript & Real-Time Classification Panel */}
                <div className="rounded-md border border-et-border bg-et-secondary p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-et-cyan" aria-hidden="true" />
                      <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                        Extracted Speech Transcript (Real-Time)
                      </p>
                    </div>
                    <Badge
                      tone={
                        isListening
                          ? 'critical'
                          : selected.transcriptionStatus === 'transcribed' ||
                              selected.transcriptionStatus === 'live_mic'
                            ? 'success'
                            : 'warning'
                      }
                    >
                      {isListening
                        ? 'Listening Live...'
                        : selected.transcriptionStatus === 'transcribed'
                          ? 'Cloud STT'
                          : selected.transcriptionStatus === 'live_mic'
                            ? 'Live Mic'
                            : selected.transcriptionStatus === 'manual'
                              ? 'Text Supplied'
                              : 'Needs Transcript'}
                    </Badge>
                  </div>

                  <textarea
                    rows={3}
                    value={liveTranscript}
                    onChange={(e) => setLiveTranscript(e.target.value)}
                    placeholder="Speech text appears here automatically during Live Mic capture or Cloud STT. You can also paste Hindi, Hinglish, or English words here and click Classify Text."
                    className="w-full rounded-md border border-et-border bg-et-bg px-3 py-2 text-[12.5px] leading-relaxed text-et-text placeholder:text-et-text-muted focus:border-et-cyan focus:outline-none"
                  />

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {(selected.matchedPhrases ?? []).slice(0, 6).map((phrase) => (
                        <Badge key={phrase} tone="critical">
                          {phrase}
                        </Badge>
                      ))}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReclassifyText()}
                    >
                      Classify Text
                    </Button>
                  </div>
                </div>

                {/* Trusted Voice Frequency Match & Relationship Cue Card */}
                <div className="rounded-md border border-et-border bg-et-secondary p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <p className="font-mono text-[10px] tracking-[0.06em] text-et-text-muted uppercase">
                        Trusted Voiceprint Frequency Match ({voiceprints.length}/5 enrolled)
                      </p>
                      <InfoTip
                        title="Relationship Cue Auto-Matching"
                        text="Spoken cues like beta/son auto-target enrolled Mother/Father voiceprints, bhaiya/bro target Brother, and behen/sis target Sister to flag unusual pitch or scam wording."
                        align="left"
                      />
                    </div>
                    <Link
                      to={ROUTES.voiceprintVault}
                      className="text-[11px] font-medium text-et-cyan hover:underline"
                    >
                      Manage Vault
                    </Link>
                  </div>

                  {/* Predefined Cue + Frequency Impersonation Verdict Banner */}
                  {selected.impersonationAssessment && (
                    <div
                      className={cn(
                        'mt-2.5 rounded-md border px-3 py-2.5 text-[12px]',
                        selected.impersonationAssessment.tone === 'critical'
                          ? 'border-et-critical/45 bg-et-critical/10'
                          : selected.impersonationAssessment.tone === 'warning'
                            ? 'border-et-warning/45 bg-et-warning/10'
                            : selected.impersonationAssessment.tone === 'success'
                              ? 'border-et-success/40 bg-et-success/10'
                              : 'border-et-border bg-et-bg'
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          {selected.impersonationAssessment.tone === 'critical' ? (
                            <AlertTriangle
                              className="mt-0.5 h-4 w-4 shrink-0 text-et-critical"
                              aria-hidden="true"
                            />
                          ) : selected.impersonationAssessment.tone === 'warning' ? (
                            <AlertTriangle
                              className="mt-0.5 h-4 w-4 shrink-0 text-et-warning"
                              aria-hidden="true"
                            />
                          ) : selected.impersonationAssessment.tone === 'success' ? (
                            <CheckCircle2
                              className="mt-0.5 h-4 w-4 shrink-0 text-et-success"
                              aria-hidden="true"
                            />
                          ) : (
                            <Info
                              className="mt-0.5 h-4 w-4 shrink-0 text-et-text-muted"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'font-semibold',
                                selected.impersonationAssessment.tone === 'critical'
                                  ? 'text-et-critical'
                                  : selected.impersonationAssessment.tone === 'warning'
                                    ? 'text-et-warning'
                                    : selected.impersonationAssessment.tone === 'success'
                                      ? 'text-et-success'
                                      : 'text-et-text'
                              )}
                            >
                              {selected.impersonationAssessment.headline}
                            </p>
                            <p className="mt-0.5 leading-relaxed text-et-text-secondary">
                              {selected.impersonationAssessment.explanation}
                            </p>
                          </div>
                        </div>
                        {selected.impersonationAssessment.riskBoost > 0 && (
                          <Badge tone={selected.impersonationAssessment.tone === 'warning' ? 'warning' : 'critical'}>
                            +{selected.impersonationAssessment.riskBoost} risk
                          </Badge>
                        )}
                      </div>

                      {selected.impersonationAssessment.detectedCues.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-et-border/60 pt-2">
                          <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                            Detected cues:
                          </span>
                          {selected.impersonationAssessment.detectedCues.flatMap((group) =>
                            group.matchedWords.map((word) => (
                              <Badge key={`${group.label}-${word}`} tone="cyan">
                                {word} → {group.relationships.join('/')}
                              </Badge>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!selected.voiceprintMatches || selected.voiceprintMatches.length === 0 ? (
                    <p className="mt-2 text-[12px] text-et-text-secondary">
                      {voiceprints.length === 0
                        ? 'Enroll normal audio samples of parents or siblings in Voiceprint Vault to unlock automatic cue-targeted pitch & frequency matching.'
                        : 'Re-upload this audio file to compare its pitch & 12-band spectrum against your enrolled trusted voices.'}
                    </p>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {selected.voiceprintMatches.slice(0, 4).map((m) => (
                        <div
                          key={m.voiceprintId}
                          className={cn(
                            'flex flex-wrap items-center justify-between gap-2 rounded border bg-et-bg px-3 py-2 text-[12px]',
                            m.targetedByCue ? 'border-et-cyan/55' : 'border-et-border'
                          )}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-medium text-et-text">
                                {m.name}{' '}
                                <span className="text-[11px] text-et-text-muted">
                                  ({m.relationship})
                                </span>
                              </p>
                              {m.targetedByCue && (
                                <Badge tone="cyan">
                                  Matched by Cue
                                  {m.matchedCueWords && m.matchedCueWords.length > 0
                                    ? `: ${m.matchedCueWords.slice(0, 2).join(', ')}`
                                    : ''}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-[10.5px] text-et-text-muted tabular">
                              Enrolled F0: {m.enrolledF0} Hz · Call F0: {m.incomingF0} Hz (Δ
                              {m.pitchDeltaHz > 0 ? '+' : ''}
                              {m.pitchDeltaHz} Hz)
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={m.tone} dot>
                              {m.matchScore}% · {m.verdict}
                            </Badge>
                          </div>
                        </div>
                      ))}
                      <p className="text-[10.5px] text-et-text-muted">
                        Auxiliary signal only — phone codecs, noise, or illness can shift pitch.
                      </p>
                    </div>
                  )}
                </div>

                {/* Result KPIs */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-md border border-et-border bg-et-secondary p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                        Fraud Risk Score
                      </span>
                      <InfoTip
                        title="Combined Fraud Score"
                        text="Combines extracted speech NLP risk (Hindi/Hinglish/English) with real audio signal properties. Untranscribed audio is honestly held as Inconclusive."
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
                    <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                      Confidence
                    </span>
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
                      Detected Anomalies &amp; Red Flags
                    </p>
                    {selected.anomalies.length === 0 ? (
                      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-et-success">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>No anomalies flagged</span>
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
                      Audio &amp; Speech Checks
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
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
