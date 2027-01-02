import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AudioWaveform,
  Mic,
  MicOff,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { AppLayout } from '@/layouts/AppLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { InfoTip } from '@/components/ui/InfoTip';
import { Input } from '@/components/ui/Input';
import { PulseWaveform } from '@/components/ui/PulseWaveform';
import { ROUTES } from '@/constants';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  MAX_VOICEPRINTS,
  addVoiceprint,
  extractVoiceFrequencySignature,
  getCuesForRelationship,
  loadVoiceprints,
  removeVoiceprint,
  type EnrolledVoiceprint,
} from '@/lib/voiceprint';

const RELATIONSHIPS: EnrolledVoiceprint['relationship'][] = [
  'Mother',
  'Father',
  'Brother',
  'Sister',
  'Spouse',
  'Executive',
  'Other',
];

const BAND_LABELS = ['120', '220', '340', '480', '650', '860', '1.1k', '1.4k', '1.8k', '2.3k', '2.9k', '3.5k'];

export function VoiceprintVaultPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const userEmail = user?.email ?? 'anonymous';

  const [voiceprints, setVoiceprints] = useState<EnrolledVoiceprint[]>(() =>
    loadVoiceprints(userEmail)
  );
  const [name, setName] = useState('');
  const [relationship, setRelationship] =
    useState<EnrolledVoiceprint['relationship']>('Mother');
  const [processing, setProcessing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<EnrolledVoiceprint | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setVoiceprints(loadVoiceprints(userEmail));
  }, [userEmail]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const slotsLeft = MAX_VOICEPRINTS - voiceprints.length;

  const enrollBlob = async (blob: Blob, fileName: string) => {
    if (!name.trim()) {
      pushToast({
        variant: 'warning',
        title: 'Enter person name first',
        description: 'Example: Mom, Dad, Rohan (Brother), etc.',
      });
      return;
    }
    if (voiceprints.length >= MAX_VOICEPRINTS) {
      pushToast({
        variant: 'warning',
        title: 'Vault full (5 / 5)',
        description: 'Remove an existing voiceprint before adding another.',
      });
      return;
    }

    setProcessing(true);
    try {
      const signature = await extractVoiceFrequencySignature(blob);
      const entry: EnrolledVoiceprint = {
        id: `VP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        userEmail,
        name: name.trim(),
        relationship,
        fileName,
        enrolledAt: new Date().toLocaleString('en-IN', {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
        signature,
      };
      const updated = addVoiceprint(userEmail, entry);
      setVoiceprints(updated);
      setName('');
      pushToast({
        variant: 'success',
        title: `Enrolled ${entry.name} (${entry.relationship})`,
        description: `Pitch F0: ${signature.fundamentalFreqHz} Hz · Centroid: ${signature.spectralCentroidHz} Hz`,
      });
    } catch (err) {
      pushToast({
        variant: 'critical',
        title: 'Could not extract voice frequency',
        description:
          err instanceof Error
            ? err.message
            : 'Upload a clear 3–15 second speech sample (WAV, MP3, M4A, OGG, or WEBM).',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void enrollBlob(file, file.name);
    e.target.value = '';
  };

  const startRecording = async () => {
    if (!name.trim()) {
      pushToast({
        variant: 'warning',
        title: 'Enter person name first',
        description: 'Label the trusted voice before recording.',
      });
      return;
    }
    if (slotsLeft <= 0) {
      pushToast({
        variant: 'warning',
        title: 'Vault full (5 / 5)',
        description: 'Delete one voiceprint to enroll a new sample.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        void enrollBlob(blob, `${name.trim().toLowerCase().replace(/\s+/g, '_')}_sample.webm`);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      pushToast({
        variant: 'critical',
        title: 'Microphone permission denied',
        description: 'Allow microphone access or upload an audio file instead.',
      });
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
    recorderRef.current?.stop();
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const next = removeVoiceprint(userEmail, deleteTarget.id);
    setVoiceprints(next);
    pushToast({
      variant: 'info',
      title: 'Voiceprint removed',
      description: `${deleteTarget.name} cleared from your vault.`,
    });
    setDeleteTarget(null);
  };

  return (
    <AppLayout title="Voiceprint Vault" breadcrumb="Trusted Voice Frequency Profiles">
      <div className="space-y-5">
        {/* Purpose & honesty banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-et-border bg-et-surface px-4 py-3 text-[12px] text-et-text-secondary">
          <span className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-et-cyan" aria-hidden="true" />
            <span>
              Enroll up to <strong className="text-et-text">5 trusted voices</strong> (parents,
              siblings, spouse, boss). When you analyze any suspicious call in{' '}
              <Link to={ROUTES.voiceAnalysis} className="font-medium text-et-cyan hover:underline">
                Voice Analysis
              </Link>
              , EchoTrace compares its real pitch (<strong className="text-et-text">F0 Hz</strong>)
              and 12-band frequency spectrum against these enrolled signatures for an extra
              real-time verification edge.
            </span>
          </span>
          <Badge tone={slotsLeft === 0 ? 'warning' : 'cyan'} className="tabular">
            {voiceprints.length} / {MAX_VOICEPRINTS} Enrolled
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Enroll Form */}
          <Card className="lg:col-span-5">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <UserPlus className="h-4 w-4 text-et-cyan" aria-hidden="true" />
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Enroll Trusted Voice Sample
                </h2>
                <InfoTip
                  title="Privacy-First Signatures"
                  text="Only the numeric frequency signature (F0 pitch, centroid, 12-band spectrum) is stored inside your browser per account — raw recordings stay private."
                  align="left"
                />
              </div>
            </CardHeader>
            <CardBody className="space-y-4 p-4">
              {/* Slot meter */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-mono tracking-[0.04em] text-et-text-muted uppercase">
                    Vault Capacity
                  </span>
                  <span className="font-mono text-et-text tabular">
                    {slotsLeft} slot{slotsLeft === 1 ? '' : 's'} remaining
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: MAX_VOICEPRINTS }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-colors ${
                        idx < voiceprints.length ? 'bg-et-cyan' : 'bg-et-elevated'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <Input
                label="Person's Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Mom, Dad, Rohan"
                disabled={slotsLeft <= 0 || recording}
              />

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-et-text-secondary">
                  Relationship
                </label>
                <select
                  value={relationship}
                  onChange={(e) =>
                    setRelationship(e.target.value as EnrolledVoiceprint['relationship'])
                  }
                  disabled={slotsLeft <= 0 || recording}
                  className="h-10 w-full rounded-md border border-et-border bg-et-secondary px-3 text-[13px] text-et-text focus:border-et-cyan focus:outline-none disabled:opacity-60"
                >
                  {RELATIONSHIPS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
                {getCuesForRelationship(relationship).length > 0 && (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-et-text-muted">
                    Auto-matches calls containing:{' '}
                    <span className="font-mono text-[10.5px] text-et-cyan">
                      {getCuesForRelationship(relationship).join(', ')}
                    </span>
                  </p>
                )}
              </div>

              {recording && (
                <div className="rounded-md border border-et-critical/40 bg-et-bg p-3">
                  <div className="mb-1.5 flex items-center justify-between font-mono text-[10.5px]">
                    <span className="text-et-critical">Recording Live Sample...</span>
                    <span className="text-et-text tabular">{recSeconds}s (aim for 5–12s)</span>
                  </div>
                  <PulseWaveform variant="alert" height={54} active speed={1.4} />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Button
                  type="button"
                  variant={recording ? 'danger' : 'primary'}
                  size="md"
                  disabled={processing || (!recording && slotsLeft <= 0)}
                  onClick={recording ? stopRecording : () => void startRecording()}
                  leftIcon={
                    recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-4 w-4" />
                  }
                >
                  {recording ? 'Stop & Save' : 'Record Live'}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  isLoading={processing}
                  disabled={recording || slotsLeft <= 0}
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Upload className="h-4 w-4" />}
                >
                  Upload Audio
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <p className="text-[11px] leading-relaxed text-et-text-muted">
                Tip: Record or upload 5–15 seconds of clear natural speech (minimal background
                music). Frequency matching is an auxiliary indicator — phone codecs, illness, or
                noise can shift pitch.
              </p>
            </CardBody>
          </Card>

          {/* Right: Enrolled Trusted Voices */}
          <Card className="lg:col-span-7">
            <CardHeader className="px-4 py-3">
              <div className="flex items-center gap-1.5">
                <AudioWaveform className="h-4 w-4 text-et-cyan" aria-hidden="true" />
                <h2 className="text-[13.5px] font-semibold text-et-text">
                  Enrolled Frequency Profiles
                </h2>
              </div>
              <Link to={ROUTES.voiceAnalysis}>
                <Button variant="outline" size="sm">
                  Test Against Call
                </Button>
              </Link>
            </CardHeader>

            <CardBody className="p-4">
              {voiceprints.length === 0 ? (
                <EmptyState
                  icon={<MicOff className="h-4 w-4" aria-hidden="true" />}
                  title="No trusted voices enrolled yet"
                  description="Add up to 5 real audio samples of your parents, spouse, or most-called contacts to enable real-time frequency mismatch detection during Voice Analysis."
                />
              ) : (
                <div className="space-y-3.5">
                  {voiceprints.map((vp) => {
                    const maxBand = Math.max(...vp.signature.bandEnergies, 0.01);
                    return (
                      <div
                        key={vp.id}
                        className="rounded-lg border border-et-border bg-et-secondary p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-[14.5px] font-semibold text-et-text">
                                {vp.name}
                              </h3>
                              <Badge tone="cyan">{vp.relationship}</Badge>
                            </div>
                            <p className="mt-0.5 font-mono text-[10.5px] text-et-text-muted tabular">
                              {vp.id} · {vp.signature.durationSec}s · Enrolled {vp.enrolledAt}
                            </p>
                          </div>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget(vp)}
                            leftIcon={<Trash2 className="h-3.5 w-3.5 text-et-critical" />}
                            className="text-et-critical hover:bg-et-critical/10"
                          >
                            Remove
                          </Button>
                        </div>

                        {/* Predefined conversation-cue words */}
                        {getCuesForRelationship(vp.relationship).length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[9.5px] tracking-[0.04em] text-et-text-muted uppercase">
                              Auto-match cues:
                            </span>
                            {getCuesForRelationship(vp.relationship).map((cue) => (
                              <span
                                key={cue}
                                className="rounded border border-et-border bg-et-bg px-1.5 py-0.5 font-mono text-[10px] text-et-text-secondary"
                              >
                                {cue}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Frequency KPI strip */}
                        <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                          <div className="rounded border border-et-border bg-et-bg px-2.5 py-2">
                            <p className="font-mono text-[9.5px] text-et-text-muted uppercase">
                              Pitch F0
                            </p>
                            <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-et-cyan tabular">
                              {vp.signature.fundamentalFreqHz} Hz
                            </p>
                          </div>
                          <div className="rounded border border-et-border bg-et-bg px-2.5 py-2">
                            <p className="font-mono text-[9.5px] text-et-text-muted uppercase">
                              Range
                            </p>
                            <p className="mt-0.5 font-mono text-[12.5px] font-semibold text-et-text tabular">
                              {Math.round(vp.signature.pitchMinHz)}–{Math.round(vp.signature.pitchMaxHz)} Hz
                            </p>
                          </div>
                          <div className="rounded border border-et-border bg-et-bg px-2.5 py-2">
                            <p className="font-mono text-[9.5px] text-et-text-muted uppercase">
                              Centroid
                            </p>
                            <p className="mt-0.5 font-mono text-[13.5px] font-semibold text-et-text tabular">
                              {vp.signature.spectralCentroidHz} Hz
                            </p>
                          </div>
                        </div>

                        {/* 12-band real FFT spectral signature */}
                        <div className="mt-3 rounded border border-et-border bg-et-bg px-3 py-2.5">
                          <div className="mb-1.5 flex items-center justify-between font-mono text-[9.5px] text-et-text-muted uppercase">
                            <span className="inline-flex items-center gap-1">
                              <Activity className="h-3 w-3 text-et-cyan" />
                              12-Band Voice Frequency Profile
                            </span>
                            <span>120 Hz – 4.2 kHz</span>
                          </div>
                          <div className="flex h-12 items-end gap-1">
                            {vp.signature.bandEnergies.map((val, idx) => (
                              <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                                <div
                                  className="w-full rounded-t-[2px] bg-et-cyan/80 transition-all"
                                  style={{
                                    height: `${Math.max(8, Math.round((val / maxBand) * 40))}px`,
                                  }}
                                />
                              </div>
                            ))}
                          </div>
                          <div className="mt-1 flex justify-between font-mono text-[8.5px] text-et-text-muted">
                            <span>{BAND_LABELS[0]}</span>
                            <span>{BAND_LABELS[4]}</span>
                            <span>{BAND_LABELS[8]}</span>
                            <span>{BAND_LABELS[11]}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove enrolled voiceprint?"
        description={
          deleteTarget
            ? `This deletes ${deleteTarget.name}'s (${deleteTarget.relationship}) frequency signature and frees 1 slot in your Voiceprint Vault.`
            : ''
        }
        confirmLabel="Remove Voiceprint"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </AppLayout>
  );
}

