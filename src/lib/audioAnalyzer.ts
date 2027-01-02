import { analyzeLocalTranscript } from '@/lib/localNlp';
import {
  extractVoiceFrequencySignature,
  matchAgainstVoiceprints,
  type EnrolledVoiceprint,
  type VoiceprintMatchResult,
} from '@/lib/voiceprint';
import type { VoiceAnalysisRecord, VoiceClassification } from '@/types/phase2';

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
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
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    // Codec may not decode in-browser; HTML5 <audio> can still play many formats
  }

  return { decoded, durationSec, sampleRate, channels, rms, peak, silenceRatio, entropy };
}

interface TranscribeApiResponse {
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  transcript: string;
  transcriptionStatus: 'transcribed' | 'manual' | 'needs_api_key';
  sttEngine: string;
  sttNote?: string;
  analysis?: {
    riskScore: number;
    riskLevel: string;
    verdict: string;
    detectedPatterns: Array<{
      code: string;
      label: string;
      matchedPhrases: string[];
      description: string;
    }>;
    extractedEntities: {
      amounts: string[];
      upiIds: string[];
      phones: string[];
    };
    explanations: string[];
  } | null;
}

export function classifyFromTranscript(
  baseRecord: VoiceAnalysisRecord,
  transcript: string,
  sourceStatus: 'transcribed' | 'live_mic' | 'manual'
): VoiceAnalysisRecord {
  const nlp = analyzeLocalTranscript({
    transcript,
    callerLabel: baseRecord.fileName,
    channel: 'Uploaded Recording',
  });

  const score = nlp.analysis.riskScore;
  const classification: VoiceClassification =
    score >= 55
      ? 'Potentially Synthetic'
      : score >= 25
        ? 'Inconclusive'
        : 'Likely Authentic';

  const matched = nlp.analysis.detectedPatterns.flatMap((p) => p.matchedPhrases);
  const anomalies =
    nlp.analysis.explanations.length > 0
      ? nlp.analysis.explanations
      : ['No major scam phrases detected in the captured transcript'];

  return {
    ...baseRecord,
    transcript,
    transcriptionStatus: sourceStatus,
    nlpRiskScore: score,
    matchedPhrases: matched.slice(0, 12),
    extractedAmounts: nlp.analysis.extractedEntities.amounts,
    syntheticProbability: Math.max(baseRecord.syntheticProbability, score),
    confidenceScore: Math.max(baseRecord.confidenceScore, Math.min(96, 68 + matched.length * 4)),
    classification,
    integrityStatus:
      classification === 'Potentially Synthetic'
        ? 'Flagged'
        : classification === 'Inconclusive'
          ? 'Warning'
          : 'Verified',
    anomalies: anomalies.slice(0, 6),
    summary: `${
      sourceStatus === 'live_mic'
        ? 'Real-time microphone transcript'
        : sourceStatus === 'transcribed'
          ? 'Cloud speech-to-text transcript'
          : 'Provided transcript'
    } scored ${score}/100 (${nlp.analysis.riskLevel}) across ${nlp.analysis.detectedPatterns.length} scam pattern(s). ${nlp.analysis.verdict}`,
    integrityChecks: [
      baseRecord.integrityChecks[0] ?? {
        label: 'Audio Playback',
        status: 'pass',
        detail: 'Playable in browser',
      },
      {
        label: 'Speech Transcript',
        status: 'pass',
        detail: `${transcript.split(/\s+/).filter(Boolean).length} words captured`,
      },
      {
        label: 'NLP Fraud Check',
        status: score >= 55 ? 'fail' : score >= 25 ? 'warn' : 'pass',
        detail: `${score}/100 (${nlp.analysis.riskLevel})`,
      },
      {
        label: 'Extracted Entities',
        status: nlp.analysis.extractedEntities.amounts.length > 0 ? 'warn' : 'pass',
        detail:
          nlp.analysis.extractedEntities.amounts.length > 0
            ? nlp.analysis.extractedEntities.amounts.join(', ')
            : 'No amounts flagged',
      },
    ],
  };
}

export async function analyzeUploadedRecording(
  file: File,
  transcript = '',
  language: 'auto' | 'hi' | 'en' = 'auto',
  enrolledVoiceprints: EnrolledVoiceprint[] = []
): Promise<{ record: VoiceAnalysisRecord; mode: 'stt' | 'transcript' | 'needs-stt' }> {
  const ext = file.name.split('.').pop()?.toUpperCase() || 'AUDIO';
  const sizeMB = Math.max(0.01, file.size / (1024 * 1024));
  const audioUrl = URL.createObjectURL(file);
  const metrics = await decodeRealAudioMetrics(file);

  // Extract real frequency signature & match against user's enrolled Voiceprint Vault (max 5)
  let incomingF0Hz: number | undefined;
  let incomingCentroidHz: number | undefined;
  let voiceprintMatches: VoiceprintMatchResult[] = [];
  if (enrolledVoiceprints.length > 0) {
    try {
      const sig = await extractVoiceFrequencySignature(file);
      incomingF0Hz = sig.fundamentalFreqHz;
      incomingCentroidHz = sig.spectralCentroidHz;
      voiceprintMatches = matchAgainstVoiceprints(sig, enrolledVoiceprints);
    } catch {
      // Non-fatal: continue with transcription & NLP
    }
  }

  // 1) Try FastAPI real transcription + Hindi/Hinglish/English NLP endpoint
  const riskBase =
    (import.meta.env.VITE_RISK_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '/api';

  let apiResult: TranscribeApiResponse | null = null;
  try {
    const form = new FormData();
    form.append('file', file);
    if (transcript.trim()) form.append('transcript', transcript.trim());
    form.append('language', language);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(`${riskBase}/audio/transcribe-and-analyze`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      if (res.ok) {
        apiResult = (await res.json()) as TranscribeApiResponse;
      }
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    // Fallback cleanly to client-side processing
  }

  const resolvedTranscript = apiResult?.transcript?.trim() || transcript.trim();
  const baseAnomalies: string[] = [];
  if (metrics.decoded) {
    if (metrics.sampleRate > 0 && metrics.sampleRate <= 16000) {
      baseAnomalies.push(`Narrowband audio (${metrics.sampleRate} Hz) — typical of compressed phone/WhatsApp calls`);
    }
    if (metrics.silenceRatio > 0.52) {
      baseAnomalies.push(`Elevated silence ratio (${(metrics.silenceRatio * 100).toFixed(0)}%)`);
    }
    if (metrics.peak > 0.985) {
      baseAnomalies.push('Audio clipping detected near 0 dBFS');
    }
  }

  // Case A: Real transcript extracted (via Gemini/Whisper STT) or supplied by user
  if (resolvedTranscript) {
    const serverAnalysis = apiResult?.analysis;
    const localFallback = !serverAnalysis
      ? analyzeLocalTranscript({
          transcript: resolvedTranscript,
          callerLabel: file.name,
          channel: 'Uploaded Recording',
        }).analysis
      : null;

    const active = serverAnalysis ?? localFallback!;
    const bestMatch = voiceprintMatches[0];
    const hasMismatch = Boolean(bestMatch && bestMatch.matchScore < 52);
    const boostedScore = Math.min(99, active.riskScore + (hasMismatch ? 10 : 0));
    const score = boostedScore;
    const classification: VoiceClassification =
      score >= 55
        ? 'Potentially Synthetic'
        : score >= 25
          ? 'Inconclusive'
          : 'Likely Authentic';

    const matched = active.detectedPatterns.flatMap((p) => p.matchedPhrases);
    const sttStatus =
      apiResult?.transcriptionStatus === 'transcribed' ? 'transcribed' : 'manual';

    const vpAnomaly = hasMismatch && bestMatch
      ? [`Voice frequency mismatch vs ${bestMatch.name} (${bestMatch.matchScore}% match, Δ${bestMatch.pitchDeltaHz > 0 ? '+' : ''}${bestMatch.pitchDeltaHz} Hz)`]
      : [];

    return {
      mode: sttStatus === 'transcribed' ? 'stt' : 'transcript',
      record: {
        id: `ET-VA-${Math.floor(5000 + Math.random() * 900)}`,
        title: `Uploaded Recording · ${file.name}`,
        fileName: file.name,
        source:
          sttStatus === 'transcribed'
            ? `Live STT (${apiResult?.sttEngine}) + NLP`
            : 'Uploaded Audio + Transcript NLP',
        date: 'Just now',
        duration: metrics.decoded ? formatAudioTime(metrics.durationSec) : '00:00',
        format: ext,
        sampleRate: metrics.sampleRate
          ? `${(metrics.sampleRate / 1000).toFixed(1)} kHz`
          : 'Playable',
        size: `${sizeMB.toFixed(2)} MB`,
        syntheticProbability: score,
        confidenceScore: Math.min(96, Math.max(72, 68 + matched.length * 4)),
        classification,
        integrityStatus:
          classification === 'Potentially Synthetic'
            ? 'Flagged'
            : classification === 'Inconclusive'
              ? 'Warning'
              : 'Verified',
        anomalies: [...vpAnomaly, ...active.explanations, ...baseAnomalies].slice(0, 6),
        summary: `${
          sttStatus === 'transcribed'
            ? `Extracted speech using ${apiResult?.sttEngine} and analyzed spoken content.`
            : 'Analyzed uploaded recording alongside transcript content.'
        } Risk score: ${score}/100 (${active.riskLevel}). ${active.verdict}`,
        integrityChecks: [
          {
            label: 'Audio Playback',
            status: 'pass',
            detail: metrics.decoded ? `${formatAudioTime(metrics.durationSec)} ready` : 'HTML5 playable',
          },
          {
            label: 'Speech-to-Text',
            status: 'pass',
            detail:
              sttStatus === 'transcribed'
                ? `${apiResult?.sttEngine}`
                : 'Transcript supplied',
          },
          {
            label: 'NLP Fraud Check',
            status: score >= 55 ? 'fail' : score >= 25 ? 'warn' : 'pass',
            detail: `${score}/100 (${active.riskLevel})`,
          },
          {
            label: 'Voiceprint Match',
            status: bestMatch
              ? bestMatch.matchScore >= 72
                ? 'pass'
                : bestMatch.matchScore >= 48
                  ? 'warn'
                  : 'fail'
              : 'warn',
            detail: bestMatch
              ? `${bestMatch.name}: ${bestMatch.matchScore}%`
              : 'No voices enrolled',
          },
        ],
        audioUrl,
        transcript: resolvedTranscript,
        transcriptionStatus: sttStatus,
        matchedPhrases: matched.slice(0, 12),
        extractedAmounts: active.extractedEntities.amounts,
        nlpRiskScore: score,
        voiceprintMatches,
        incomingF0Hz,
        incomingCentroidHz,
      },
    };
  }

  // Case B: No transcript extracted yet — NEVER falsely claim "Likely Authentic"!
  return {
    mode: 'needs-stt',
    record: {
      id: `ET-VA-${Math.floor(5000 + Math.random() * 900)}`,
      title: `Uploaded Recording · ${file.name}`,
      fileName: file.name,
      source: 'Audio Ready · Needs Transcript',
      date: 'Just now',
      duration: metrics.decoded ? formatAudioTime(metrics.durationSec) : '00:00',
      format: ext,
      sampleRate: metrics.sampleRate
        ? `${(metrics.sampleRate / 1000).toFixed(1)} kHz`
        : 'Playable',
      size: `${sizeMB.toFixed(2)} MB`,
      syntheticProbability: 50,
      confidenceScore: 42,
      classification: 'Inconclusive',
      integrityStatus: 'Warning',
      anomalies: [
        'Speech text has not been extracted yet — acoustic energy alone cannot detect spoken fraud',
        'Click "Capture Live Mic" while playing the recording, OR paste what was said, OR configure GEMINI_API_KEY in Vercel for automatic cloud transcription',
        ...baseAnomalies,
      ].slice(0, 5),
      summary:
        'Your recording is loaded and ready to play right here! Because no cloud STT key (GEMINI_API_KEY / OPENAI_API_KEY) is configured on this deployment yet, EchoTrace refuses to falsely label an untranscribed call as safe. Use "Capture Live Mic" or paste the spoken words below to classify it accurately.',
      integrityChecks: [
        {
          label: 'Audio Playback',
          status: 'pass',
          detail: metrics.decoded
            ? `${formatAudioTime(metrics.durationSec)} ready to play`
            : 'HTML5 playable',
        },
        {
          label: 'Audio Entropy',
          status: metrics.entropy > 7.85 ? 'warn' : 'pass',
          detail: `${metrics.entropy}/8.0`,
        },
        {
          label: 'Speech-to-Text',
          status: 'warn',
          detail: apiResult?.sttNote || 'Key not set on server',
        },
        {
          label: 'NLP Fraud Check',
          status: 'warn',
          detail: 'Waiting for transcript',
        },
      ],
      audioUrl,
      transcript: '',
      transcriptionStatus: 'needs_api_key',
      matchedPhrases: [],
      extractedAmounts: [],
      nlpRiskScore: 0,
      voiceprintMatches,
      incomingF0Hz,
      incomingCentroidHz,
    },
  };
}
