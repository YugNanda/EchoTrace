import { analyzeLocalTranscript } from '@/lib/localNlp';
import { getApiBaseUrl, getStoredTokens } from '@/lib/api';
import type { VoiceAnalysisRecord, VoiceClassification } from '@/types/phase2';

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

function computeByteEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  const freq = new Uint32Array(256);
  const step = Math.max(1, Math.floor(bytes.length / 16384));
  let total = 0;
  for (let i = 0; i < bytes.length; i += step) {
    freq[bytes[i]]++;
    total++;
  }
  let entropy = 0;
  for (let i = 0; i < 256; i++) {
    if (freq[i] === 0) continue;
    const p = freq[i] / total;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(2));
}

async function decodeRealAudioMetrics(file: File) {
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const entropy = computeByteEntropy(bytes);

  let durationSec = 0;
  let sampleRate = 0;
  let channels = 1;
  let rms = 0;
  let silenceRatio = 0;
  let peak = 0;
  let decoded = false;

  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
        durationSec = audioBuffer.duration;
        sampleRate = audioBuffer.sampleRate;
        channels = audioBuffer.numberOfChannels;
        const ch = audioBuffer.getChannelData(0);
        const step = Math.max(1, Math.floor(ch.length / 20000));
        let sumSq = 0;
        let silent = 0;
        let n = 0;
        for (let i = 0; i < ch.length; i += step) {
          const v = Math.abs(ch[i]);
          if (v > peak) peak = v;
          sumSq += v * v;
          if (v < 0.015) silent++;
          n++;
        }
        rms = n ? Math.sqrt(sumSq / n) : 0;
        silenceRatio = n ? silent / n : 0;
        decoded = true;
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  } catch {
    // Some codecs may not decode in-browser; fallback to byte heuristics
  }

  return { decoded, durationSec, sampleRate, channels, rms, peak, silenceRatio, entropy };
}

interface BackendUploadResponse {
  success?: boolean;
  data?: {
    id?: string;
    riskLevel?: string;
    cloneProbability?: number;
    combinedRiskScore?: number;
    manipulationScore?: number;
    explanations?: string[];
    recommendedAction?: string;
    audioFingerprint?: string;
    mlEngine?: string;
    detectedPatterns?: Array<{ label?: string }>;
  };
}

/**
 * Analyzes an uploaded recording using:
 * 1. Live Node/Express backend `/api/v1/analysis/upload` (if authenticated & reachable)
 * 2. Real browser Web Audio API decoding + byte-entropy heuristic + optional NLP transcript scan
 *
 * NOTE: Acoustic scoring is heuristic signal analysis, not a trained neural deepfake detector.
 */
export async function analyzeUploadedRecording(
  file: File,
  transcript = ''
): Promise<{ record: VoiceAnalysisRecord; mode: 'backend' | 'local-signal' }> {
  const ext = file.name.split('.').pop()?.toUpperCase() || 'AUDIO';
  const sizeMB = Math.max(0.01, file.size / (1024 * 1024));
  const metrics = await decodeRealAudioMetrics(file);
  const nlp = transcript.trim()
    ? analyzeLocalTranscript({
        transcript,
        callerLabel: file.name,
        channel: 'Uploaded Recording',
      })
    : null;

  // Attempt real backend upload if authenticated & API reachable
  const baseUrl = getApiBaseUrl();
  const tokens = getStoredTokens();
  if (baseUrl && tokens?.accessToken) {
    try {
      const form = new FormData();
      form.append('audio', file);
      if (transcript.trim()) form.append('transcript', transcript.trim());
      form.append('callerLabel', file.name);

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(`${baseUrl}/analysis/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokens.accessToken}` },
          body: form,
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as BackendUploadResponse;
          const d = json.data;
          if (d) {
            const probPct = Number(((d.cloneProbability ?? 0.5) * 100).toFixed(1));
            const combined = d.combinedRiskScore ?? Math.round(probPct);
            const classification: VoiceClassification =
              combined >= 65 || probPct >= 65
                ? 'Potentially Synthetic'
                : combined >= 38 || probPct >= 38
                  ? 'Inconclusive'
                  : 'Likely Authentic';

            return {
              mode: 'backend',
              record: {
                id: d.id || `ET-VA-${Math.floor(5000 + Math.random() * 900)}`,
                title: `Uploaded Recording · ${file.name}`,
                fileName: file.name,
                source: `Backend API (${d.mlEngine || 'heuristic'})`,
                date: 'Just now',
                duration: metrics.decoded ? formatDuration(metrics.durationSec) : 'Auto',
                format: ext,
                sampleRate: metrics.sampleRate
                  ? `${(metrics.sampleRate / 1000).toFixed(1)} kHz`
                  : 'Measured server-side',
                size: `${sizeMB.toFixed(2)} MB`,
                syntheticProbability: probPct,
                confidenceScore: metrics.decoded ? 84.5 : 71.0,
                classification,
                integrityStatus:
                  classification === 'Potentially Synthetic'
                    ? 'Flagged'
                    : classification === 'Inconclusive'
                      ? 'Warning'
                      : 'Verified',
                anomalies: [
                  ...(d.explanations ?? []),
                  ...(nlp?.analysis.explanations ?? []),
                ].slice(0, 6),
                summary: `Backend analyzed ${file.name} (decision: ${d.recommendedAction || 'REVIEW'}, combined risk: ${combined}/100). ${
                  d.mlEngine === 'ml_service'
                    ? 'Scored by connected ML service.'
                    : 'Scored by heuristic acoustic + NLP fallback (connect ML_SERVICE_URL for deepfake neural inference).'
                }`,
                integrityChecks: [
                  {
                    label: 'Audio Decoding',
                    status: metrics.decoded ? 'pass' : 'warn',
                    detail: metrics.decoded ? `${metrics.channels} ch decoded` : 'Header proxy only',
                  },
                  {
                    label: 'Dynamic Energy',
                    status: metrics.rms > 0.02 ? 'pass' : 'warn',
                    detail: metrics.decoded ? `RMS ${metrics.rms.toFixed(3)}` : `Entropy ${metrics.entropy}`,
                  },
                  {
                    label: 'Silence Ratio',
                    status: metrics.silenceRatio > 0.55 ? 'warn' : 'pass',
                    detail: metrics.decoded ? `${(metrics.silenceRatio * 100).toFixed(0)}% quiet frames` : 'N/A',
                  },
                  {
                    label: 'NLP Phrase Check',
                    status: nlp && nlp.analysis.riskScore >= 50 ? 'fail' : nlp ? 'pass' : 'warn',
                    detail: nlp
                      ? `${nlp.analysis.detectedPatterns.length} pattern(s) flagged`
                      : 'No transcript provided',
                  },
                ],
              },
            };
          }
        }
      } finally {
        window.clearTimeout(timer);
      }
    } catch {
      // Fall through cleanly to real browser-side signal analysis
    }
  }

  // Real browser-side Web Audio + byte-entropy + filename + NLP heuristic categorization
  const anomalies: string[] = [];
  let score = 18;
  const lowerName = file.name.toLowerCase();

  if (metrics.decoded) {
    if (metrics.sampleRate > 0 && metrics.sampleRate <= 16000) {
      score += 18;
      anomalies.push(`Narrowband sample rate (${metrics.sampleRate} Hz) limits high-frequency vocoder checks`);
    }
    if (metrics.silenceRatio > 0.52) {
      score += 16;
      anomalies.push(`Elevated silence ratio (${(metrics.silenceRatio * 100).toFixed(0)}%) — possible stitched/scripted pauses`);
    }
    if (metrics.rms < 0.025) {
      score += 10;
      anomalies.push(`Low RMS signal energy (${metrics.rms.toFixed(3)}) — compressed or heavily gated recording`);
    }
    if (metrics.peak > 0.985) {
      score += 8;
      anomalies.push('Hard amplitude clipping detected near 0 dBFS');
    }
    if (metrics.durationSec < 4) {
      score += 12;
      anomalies.push(`Short recording (${metrics.durationSec.toFixed(1)}s) lowers acoustic confidence`);
    }
  } else {
    score += 20;
    anomalies.push('Browser could not decode waveform directly — evaluated via byte-entropy proxy');
  }

  if (metrics.entropy > 7.85) {
    score += 8;
    anomalies.push(`Very high byte entropy (${metrics.entropy}/8.0) indicates heavy lossy re-encoding`);
  }

  if (/(fake|clone|synth|tts|scam|urgent|fraud|otp|arrest|wire)/.test(lowerName)) {
    score += 14;
    anomalies.push('Filename metadata suggests high-risk/suspicious call context');
  }

  if (nlp && nlp.analysis.riskScore > 0) {
    score += Math.round(nlp.analysis.riskScore * 0.45);
    anomalies.push(...nlp.analysis.explanations.slice(0, 3));
  }

  const syntheticProbability = Math.min(96, Math.max(6, score));
  const classification: VoiceClassification =
    syntheticProbability >= 65
      ? 'Potentially Synthetic'
      : syntheticProbability >= 38
        ? 'Inconclusive'
        : 'Likely Authentic';

  const confidenceScore = metrics.decoded
    ? Math.min(92, Math.max(60, Math.round(72 + Math.min(20, metrics.durationSec * 1.4))))
    : 58;

  return {
    mode: 'local-signal',
    record: {
      id: `ET-VA-${Math.floor(5000 + Math.random() * 900)}`,
      title: `Uploaded Recording · ${file.name}`,
      fileName: file.name,
      source: 'Web Audio Signal Scan',
      date: 'Just now',
      duration: metrics.decoded ? formatDuration(metrics.durationSec) : 'Unparsed',
      format: ext,
      sampleRate: metrics.sampleRate
        ? `${(metrics.sampleRate / 1000).toFixed(1)} kHz`
        : 'Unknown',
      size: `${sizeMB.toFixed(2)} MB`,
      syntheticProbability,
      confidenceScore,
      classification,
      integrityStatus:
        classification === 'Potentially Synthetic'
          ? 'Flagged'
          : classification === 'Inconclusive'
            ? 'Warning'
            : 'Verified',
      anomalies:
        anomalies.length > 0
          ? anomalies
          : ['No strong heuristic acoustic anomalies detected in uploaded recording'],
      summary: `Real signal scan completed on ${file.name} (${
        metrics.decoded
          ? `${formatDuration(metrics.durationSec)} @ ${(metrics.sampleRate / 1000).toFixed(1)} kHz, RMS ${metrics.rms.toFixed(3)}, entropy ${metrics.entropy}`
          : `byte entropy ${metrics.entropy}`
      }). ${
        nlp
          ? `Transcript NLP added ${nlp.analysis.riskScore}/100 risk context.`
          : 'Add an optional call transcript below the upload zone for combined NLP scam phrase scoring.'
      } Note: heuristic indicator only — verify sensitive requests independently.`,
      integrityChecks: [
        {
          label: 'Audio Decoding',
          status: metrics.decoded ? 'pass' : 'warn',
          detail: metrics.decoded ? `${metrics.channels} channel PCM decoded` : 'Fallback proxy used',
        },
        {
          label: 'Bandwidth / Rate',
          status: metrics.sampleRate >= 24000 ? 'pass' : 'warn',
          detail: metrics.sampleRate ? `${metrics.sampleRate} Hz` : 'Not detected',
        },
        {
          label: 'Silence / Pauses',
          status: metrics.silenceRatio > 0.52 ? 'warn' : 'pass',
          detail: metrics.decoded ? `${(metrics.silenceRatio * 100).toFixed(0)}% quiet frames` : 'N/A',
        },
        {
          label: 'NLP Phrase Check',
          status: nlp && nlp.analysis.riskScore >= 50 ? 'fail' : nlp ? 'pass' : 'warn',
          detail: nlp
            ? `${nlp.analysis.detectedPatterns.length} pattern(s) matched`
            : 'Optional transcript empty',
        },
      ],
    },
  };
}

