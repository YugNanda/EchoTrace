/**
 * EchoTrace Voiceprint Frequency Engine (Client-Side Web Audio API)
 *
 * Extracts a compact, privacy-preserving numeric acoustic signature from any
 * enrolled audio sample (parents / family / key contacts — MAX 5 per user)
 * and compares incoming recordings against enrolled voices using:
 *   - Fundamental frequency F0 (Hz) via normalized autocorrelation
 *   - Pitch range (F0 min / max) across voiced frames
 *   - Spectral centroid (Hz) & 12-band formant energy distribution (120–4000 Hz)
 *   - Zero-crossing rate (ZCR)
 *
 * Scientific honesty: Frequency similarity is an auxiliary decision-support edge.
 * Cellular compression, background noise, or illness can alter pitch/spectrum.
 */

export const MAX_VOICEPRINTS = 5;

export interface VoiceFrequencySignature {
  fundamentalFreqHz: number; // Median voiced F0
  pitchMinHz: number;
  pitchMaxHz: number;
  spectralCentroidHz: number;
  zeroCrossingRate: number;
  rmsEnergy: number;
  bandEnergies: number[]; // 12 normalized energy bands covering ~120 Hz to 4000 Hz
  voicedFrameCount: number;
  durationSec: number;
  sampleRate: number;
}

export interface EnrolledVoiceprint {
  id: string;
  userEmail: string;
  name: string;
  relationship: 'Mother' | 'Father' | 'Brother' | 'Sister' | 'Spouse' | 'Executive' | 'Other';
  fileName: string;
  enrolledAt: string;
  signature: VoiceFrequencySignature;
}

export interface VoiceprintMatchResult {
  voiceprintId: string;
  name: string;
  relationship: string;
  matchScore: number; // 0..100
  pitchMatch: number; // 0..100
  spectralMatch: number; // 0..100
  pitchDeltaHz: number; // incoming - enrolled
  centroidDeltaHz: number;
  verdict: 'Strong Frequency Match' | 'Partial Match (Noise/Codec)' | 'Low Match — Verify Caller';
  tone: 'success' | 'warning' | 'critical';
  enrolledF0: number;
  incomingF0: number;
  enrolledBands: number[];
  incomingBands: number[];
  targetedByCue?: boolean;
  matchedCueWords?: string[];
}

export interface DetectedCueGroup {
  relationships: EnrolledVoiceprint['relationship'][];
  label: string;
  matchedWords: string[];
}

export interface ImpersonationAssessment {
  detectedCues: DetectedCueGroup[];
  targetVoiceprint: VoiceprintMatchResult | null;
  status:
    | 'CRITICAL_IMPERSONATION'
    | 'CLONE_OR_COERCION_WARNING'
    | 'UNUSUAL_FREQUENCY'
    | 'VOICE_MATCH_CLEAN'
    | 'NO_TARGET_ENROLLED'
    | 'NO_CUE_DETECTED';
  headline: string;
  explanation: string;
  riskBoost: number;
  tone: 'success' | 'warning' | 'critical' | 'neutral';
}

/**
 * Predefined relationship conversation-cue mapping (English + Hinglish + Hindi Devanagari).
 * When an incoming call contains these greeting/address cues, EchoTrace automatically
 * prioritizes frequency comparison against the matching enrolled normal voiceprint(s).
 */
export const RELATIONSHIP_CUE_MAP: Array<{
  relationships: EnrolledVoiceprint['relationship'][];
  label: string;
  cues: string[];
}> = [
  {
    relationships: ['Mother', 'Father'],
    label: 'Parent (Mother / Father)',
    cues: [
      'beta', 'beti', 'son', 'daughter', 'bachche', 'bacche', 'mere lal',
      'my child', 'ghar aa', 'बेटा', 'बेटी', 'बच्चे', 'मेरे लाल',
      // Bengali
      'বাবা', 'মা', 'ছেলে', 'মেয়ে', 'বাচ্চা', 'খোকা', 'খুকু',
      // Tamil
      'மகனே', 'மகளே', 'கண்ணா', 'தங்கம்', 'குழந்தை',
      // Punjabi
      'putt', 'puttar', 'ਪੁੱਤ', 'ਪੁੱਤਰ', 'ਬੇਟਾ', 'ਬੇਟੀ', 'ਬੱਚੇ',
    ],
  },
  {
    relationships: ['Brother'],
    label: 'Brother',
    cues: [
      'bhaiya', 'bhai', 'bro', 'brother', 'veer', 'भैया', 'भाई', 'ब्रो',
      // Bengali
      'দাদা', 'ভাই', 'ভাইয়া', 'dada',
      // Tamil
      'அண்ணா', 'தம்பி', 'anna', 'thambi',
      // Punjabi
      'veere', 'veerji', 'ਵੀਰੇ', 'ਵੀਰ', 'ਭਾਈ', 'ਭਰਾ',
    ],
  },
  {
    relationships: ['Sister'],
    label: 'Sister',
    cues: [
      'behen', 'bhen', 'didi', 'sis', 'sister', 'बहन', 'दीदी', 'सिस',
      // Bengali
      'দিদি', 'বোন', 'বোনু', 'bon',
      // Tamil
      'அக்கா', 'தங்கை', 'akka', 'thangai',
      // Punjabi
      'bhain', 'bhaine', 'ਭੈਣ', 'ਦੀਦੀ', 'ਬੀਬੀ',
    ],
  },
  {
    relationships: ['Spouse'],
    label: 'Spouse / Partner',
    cues: [
      'jaan', 'honey', 'baby', 'dear', 'suno', 'जान', 'सुनो',
      'সোনা', 'শোনো', 'செல்லம்', 'ਕੇਹਣਾ', 'ਸੁਣੋ',
    ],
  },
  {
    relationships: ['Executive'],
    label: 'Executive / Boss',
    cues: [
      'this is your cfo', 'this is the ceo', 'cfo', 'ceo', 'director',
      'boss', 'board meeting', 'wire transfer', 'rtgs',
    ],
  },
];

export function getCuesForRelationship(rel: EnrolledVoiceprint['relationship']): string[] {
  const entry = RELATIONSHIP_CUE_MAP.find((item) => item.relationships.includes(rel));
  return entry ? entry.cues.slice(0, 6) : [];
}

/**
 * Detect which trusted relationship(s) the caller appears to be claiming
 * based on predefined address/opening cue words inside the transcript.
 */
export function detectClaimedRelationships(transcript: string): DetectedCueGroup[] {
  const text = (transcript || '').trim().toLowerCase();
  if (!text) return [];

  const groups: DetectedCueGroup[] = [];
  for (const entry of RELATIONSHIP_CUE_MAP) {
    const matchedWords: string[] = [];
    for (const cue of entry.cues) {
      const isAscii = /^[\x00-\x7F]+$/.test(cue);
      if (isAscii) {
        const escaped = cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(?<!\\w)${escaped}(?!\\w)`, 'i');
        if (regex.test(text)) matchedWords.push(cue);
      } else if (text.includes(cue.toLowerCase())) {
        matchedWords.push(cue);
      }
    }
    if (matchedWords.length > 0) {
      groups.push({
        relationships: entry.relationships,
        label: entry.label,
        matchedWords: [...new Set(matchedWords)],
      });
    }
  }
  return groups;
}

/**
 * Combine predefined relationship cue detection + targeted normal voiceprint frequency match
 * + conversation scam NLP risk score into one explainable impersonation verdict.
 */
export function evaluateImpersonationVerdict(params: {
  transcript: string;
  matches: VoiceprintMatchResult[];
  nlpRiskScore: number;
}): { matches: VoiceprintMatchResult[]; assessment: ImpersonationAssessment } {
  const detectedCues = detectClaimedRelationships(params.transcript);
  const allCueRelationships = new Set(detectedCues.flatMap((g) => g.relationships));

  // Tag matches that were specifically targeted by spoken cue words
  const taggedMatches = params.matches.map((m) => {
    const hitGroup = detectedCues.find((g) =>
      g.relationships.includes(m.relationship as EnrolledVoiceprint['relationship'])
    );
    return {
      ...m,
      targetedByCue: Boolean(hitGroup),
      matchedCueWords: hitGroup?.matchedWords ?? [],
    };
  });

  // Sort targeted relationship matches first, then highest similarity
  taggedMatches.sort((a, b) => {
    if (Boolean(a.targetedByCue) !== Boolean(b.targetedByCue)) {
      return a.targetedByCue ? -1 : 1;
    }
    return b.matchScore - a.matchScore;
  });

  const targetMatch = taggedMatches.find((m) => m.targetedByCue) ?? null;
  const bestOverall = taggedMatches[0] ?? null;
  const hasScamWords = params.nlpRiskScore >= 35;

  if (detectedCues.length === 0) {
    if (bestOverall && bestOverall.matchScore < 48 && hasScamWords) {
      return {
        matches: taggedMatches,
        assessment: {
          detectedCues,
          targetVoiceprint: bestOverall,
          status: 'CRITICAL_IMPERSONATION',
          headline: `Low Voice Match vs ${bestOverall.name} + Scam Cues`,
          explanation: `No relationship cue word detected, but frequency differs significantly from ${bestOverall.name} (${bestOverall.matchScore}%, Δ${bestOverall.pitchDeltaHz > 0 ? '+' : ''}${bestOverall.pitchDeltaHz} Hz) alongside scam indicators.`,
          riskBoost: 12,
          tone: 'critical',
        },
      };
    }
    return {
      matches: taggedMatches,
      assessment: {
        detectedCues,
        targetVoiceprint: bestOverall,
        status: 'NO_CUE_DETECTED',
        headline: bestOverall
          ? `Closest enrolled voice: ${bestOverall.name} (${bestOverall.matchScore}%)`
          : 'No relationship cue words detected',
        explanation:
          'No parent/sibling/executive cue words (e.g., beta, son, bhaiya, bro, sis) appeared in the transcript yet.',
        riskBoost: 0,
        tone: bestOverall ? bestOverall.tone : 'neutral',
      },
    };
  }

  const cueSummary = detectedCues
    .map((g) => `${g.label} [${g.matchedWords.slice(0, 3).join(', ')}]`)
    .join(' · ');

  // Cue detected, but user hasn't enrolled that relationship's normal voice yet
  if (!targetMatch) {
    const targetNames = [...allCueRelationships].join(' / ');
    return {
      matches: taggedMatches,
      assessment: {
        detectedCues,
        targetVoiceprint: bestOverall,
        status: 'NO_TARGET_ENROLLED',
        headline: `Claimed ${cueSummary} — no normal voice enrolled yet`,
        explanation: `Caller used cue word(s) linked to ${targetNames}, but no matching voiceprint is saved in your Voiceprint Vault. Enroll their normal voice to unlock real-time frequency verification.`,
        riskBoost: hasScamWords ? 6 : 0,
        tone: hasScamWords ? 'warning' : 'neutral',
      },
    };
  }

  // Case 1: Claimed relationship + LOW frequency match + Scam words = CRITICAL IMPERSONATION
  if (targetMatch.matchScore < 62 && hasScamWords) {
    return {
      matches: taggedMatches,
      assessment: {
        detectedCues,
        targetVoiceprint: targetMatch,
        status: 'CRITICAL_IMPERSONATION',
        headline: `Possible ${targetMatch.relationship} Impersonation (${targetMatch.name})`,
        explanation: `Caller used ${cueSummary}, yet the call frequency only matched ${targetMatch.name}'s normal voice at ${targetMatch.matchScore}% (Pitch F0: ${targetMatch.incomingF0} Hz vs normal ${targetMatch.enrolledF0} Hz, Δ${targetMatch.pitchDeltaHz > 0 ? '+' : ''}${targetMatch.pitchDeltaHz} Hz) AND contained scam/coercion phrases.`,
        riskBoost: 22,
        tone: 'critical',
      },
    };
  }

  // Case 2: Claimed relationship + LOW frequency match (no scam words yet)
  if (targetMatch.matchScore < 62) {
    return {
      matches: taggedMatches,
      assessment: {
        detectedCues,
        targetVoiceprint: targetMatch,
        status: 'UNUSUAL_FREQUENCY',
        headline: `Unusual Frequency for ${targetMatch.name} (${targetMatch.relationship})`,
        explanation: `Caller addressed you with ${cueSummary}, but pitch/spectrum differs from ${targetMatch.name}'s enrolled normal voice (${targetMatch.matchScore}% match, Δ${targetMatch.pitchDeltaHz > 0 ? '+' : ''}${targetMatch.pitchDeltaHz} Hz). Verify by calling back on their saved number.`,
        riskBoost: 15,
        tone: 'warning',
      },
    };
  }

  // Case 3: Frequency MATCHES enrolled voice, BUT scam words are present!
  if (hasScamWords) {
    return {
      matches: taggedMatches,
      assessment: {
        detectedCues,
        targetVoiceprint: targetMatch,
        status: 'CLONE_OR_COERCION_WARNING',
        headline: `Voice Matches ${targetMatch.name} — Still High Scam Risk`,
        explanation: `Frequency matches ${targetMatch.name}'s normal voice (${targetMatch.matchScore}%), but high-risk scam language was detected. This could indicate an AI voice clone or real coercion — confirm via a separate channel before sending money or OTPs.`,
        riskBoost: 8,
        tone: 'critical',
      },
    };
  }

  // Case 4: Strong match + clean conversation
  return {
    matches: taggedMatches,
    assessment: {
      detectedCues,
      targetVoiceprint: targetMatch,
      status: 'VOICE_MATCH_CLEAN',
      headline: `Consistent with ${targetMatch.name}'s Normal Voice (${targetMatch.matchScore}%)`,
      explanation: `Caller used ${cueSummary} and acoustic frequency aligns closely with ${targetMatch.name}'s enrolled sample (F0: ${targetMatch.incomingF0} Hz vs ${targetMatch.enrolledF0} Hz) with no scam phrases detected.`,
      riskBoost: 0,
      tone: 'success',
    },
  };
}

const STORAGE_PREFIX = 'echotrace.voiceprints.v1.';

const BAND_EDGES_HZ = [
  120, 220, 340, 480, 650, 860, 1120, 1450, 1850, 2350, 2950, 3550, 4200,
];

function storageKey(email: string): string {
  return `${STORAGE_PREFIX}${(email || 'anonymous').trim().toLowerCase()}`;
}

export function loadVoiceprints(email: string): EnrolledVoiceprint[] {
  try {
    const raw = window.localStorage.getItem(storageKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as EnrolledVoiceprint[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_VOICEPRINTS) : [];
  } catch {
    return [];
  }
}

export function saveVoiceprints(email: string, items: EnrolledVoiceprint[]): void {
  try {
    window.localStorage.setItem(storageKey(email), JSON.stringify(items.slice(0, MAX_VOICEPRINTS)));
  } catch {
    // Ignore storage quota errors
  }
}

export function addVoiceprint(email: string, vp: EnrolledVoiceprint): EnrolledVoiceprint[] {
  const existing = loadVoiceprints(email);
  if (existing.length >= MAX_VOICEPRINTS) {
    throw new Error(`Maximum ${MAX_VOICEPRINTS} trusted voiceprints allowed per account.`);
  }
  const next = [vp, ...existing];
  saveVoiceprints(email, next);
  return next;
}

export function removeVoiceprint(email: string, id: string): EnrolledVoiceprint[] {
  const next = loadVoiceprints(email).filter((item) => item.id !== id);
  saveVoiceprints(email, next);
  return next;
}

/**
 * Simple in-place radix-2 Cooley-Tukey FFT on real-valued windowed frame.
 */
function fftMagnitude(real: Float32Array): Float32Array {
  const n = real.length;
  const imag = new Float32Array(n);

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = (-2 * Math.PI) / size;
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const angle = step * k;
        const wr = Math.cos(angle);
        const wi = Math.sin(angle);
        const idx1 = i + k;
        const idx2 = idx1 + half;
        const tr = wr * real[idx2] - wi * imag[idx2];
        const ti = wr * imag[idx2] + wi * real[idx2];
        real[idx2] = real[idx1] - tr;
        imag[idx2] = imag[idx1] - ti;
        real[idx1] += tr;
        imag[idx1] += ti;
      }
    }
  }

  const out = new Float32Array(n / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
  }
  return out;
}

/**
 * Estimate fundamental pitch (F0 Hz) of a single audio frame via autocorrelation.
 * Search range: 70 Hz (deep male) to 380 Hz (high female / child-like speech).
 */
function estimatePitchAutocorr(frame: Float32Array, sampleRate: number): number | null {
  const n = frame.length;
  let energy = 0;
  for (let i = 0; i < n; i++) energy += frame[i] * frame[i];
  const rms = Math.sqrt(energy / n);
  if (rms < 0.015) return null; // unvoiced / silence

  const minLag = Math.max(20, Math.floor(sampleRate / 380));
  const maxLag = Math.min(n - 2, Math.floor(sampleRate / 70));
  if (maxLag <= minLag) return null;

  let bestLag = -1;
  let bestCorr = 0;
  let zeroLag = 0;
  for (let i = 0; i < n; i++) zeroLag += frame[i] * frame[i];
  if (zeroLag <= 1e-6) return null;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < n - lag; i++) {
      sum += frame[i] * frame[i + lag];
    }
    const norm = sum / zeroLag;
    if (norm > bestCorr) {
      bestCorr = norm;
      bestLag = lag;
    }
  }

  // Require clear periodicity to filter out pure noise/consonants
  if (bestCorr < 0.28 || bestLag <= 0) return null;
  const f0 = sampleRate / bestLag;
  return f0 >= 70 && f0 <= 380 ? f0 : null;
}

/**
 * Decode an audio File or Blob into a real acoustic frequency signature.
 */
export async function extractVoiceFrequencySignature(
  blob: Blob
): Promise<VoiceFrequencySignature> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const ctx = new AudioCtx();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }

  const sampleRate = audioBuffer.sampleRate;
  const durationSec = audioBuffer.duration;
  const samples = audioBuffer.getChannelData(0);

  // Use 1024-sample power-of-2 frames (sampled cleanly across up to 140 frames for speed)
  const frameSize = 1024;
  const totalPossible = Math.max(1, Math.floor((samples.length - frameSize) / (frameSize / 2)));
  const maxFrames = 140;
  const frameStride = Math.max(1, Math.floor(totalPossible / maxFrames));
  const hop = frameSize / 2;

  const pitches: number[] = [];
  const bandSums = new Array<number>(BAND_EDGES_HZ.length - 1).fill(0);
  let centroidSum = 0;
  let centroidCount = 0;
  let zcrSum = 0;
  let rmsSum = 0;
  let frameCount = 0;

  // Precompute Hann window
  const hann = new Float32Array(frameSize);
  for (let i = 0; i < frameSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (frameSize - 1)));
  }

  const frame = new Float32Array(frameSize);
  const windowed = new Float32Array(frameSize);

  for (let idx = 0; idx < totalPossible; idx += frameStride) {
    const start = idx * hop;
    if (start + frameSize > samples.length) break;

    let energy = 0;
    let zc = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = samples[start + i];
      frame[i] = s;
      windowed[i] = s * hann[i];
      energy += s * s;
      if (i > 0 && ((s >= 0 && samples[start + i - 1] < 0) || (s < 0 && samples[start + i - 1] >= 0))) {
        zc++;
      }
    }

    const rms = Math.sqrt(energy / frameSize);
    if (rms < 0.01) continue; // skip dead silence

    rmsSum += rms;
    zcrSum += zc / frameSize;
    frameCount++;

    const pitch = estimatePitchAutocorr(frame, sampleRate);
    if (pitch) pitches.push(pitch);

    const mags = fftMagnitude(windowed);
    const binHz = sampleRate / frameSize;

    let num = 0;
    let den = 0;
    for (let k = 1; k < mags.length; k++) {
      const freq = k * binHz;
      if (freq > 4500) break;
      num += freq * mags[k];
      den += mags[k];
      for (let b = 0; b < bandSums.length; b++) {
        if (freq >= BAND_EDGES_HZ[b] && freq < BAND_EDGES_HZ[b + 1]) {
          bandSums[b] += mags[k];
          break;
        }
      }
    }

    if (den > 1e-6) {
      centroidSum += num / den;
      centroidCount++;
    }
  }

  if (frameCount === 0) {
    throw new Error('Recording appears silent or too quiet. Please record clear speech (3–15 seconds).');
  }

  pitches.sort((a, b) => a - b);
  const medianF0 =
    pitches.length > 0 ? pitches[Math.floor(pitches.length / 2)] : 165;
  const pitchMin = pitches.length > 0 ? pitches[Math.floor(pitches.length * 0.1)] : medianF0;
  const pitchMax = pitches.length > 0 ? pitches[Math.floor(pitches.length * 0.9)] : medianF0;

  // Normalize 12-band spectrum to sum to 1 (L2-friendly shape vector)
  const normBase = Math.sqrt(bandSums.reduce((acc, v) => acc + v * v, 0)) || 1;
  const bandEnergies = bandSums.map((v) => Number((v / normBase).toFixed(4)));

  return {
    fundamentalFreqHz: Number(medianF0.toFixed(1)),
    pitchMinHz: Number(pitchMin.toFixed(1)),
    pitchMaxHz: Number(pitchMax.toFixed(1)),
    spectralCentroidHz: Number((centroidCount ? centroidSum / centroidCount : 1200).toFixed(0)),
    zeroCrossingRate: Number((zcrSum / frameCount).toFixed(4)),
    rmsEnergy: Number((rmsSum / frameCount).toFixed(4)),
    bandEnergies,
    voicedFrameCount: pitches.length,
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate,
  };
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 1e-8 ? dot / denom : 0;
}

/**
 * Compare an incoming recording's frequency signature against all enrolled trusted voices.
 */
export function matchAgainstVoiceprints(
  incoming: VoiceFrequencySignature,
  enrolled: EnrolledVoiceprint[]
): VoiceprintMatchResult[] {
  return enrolled
    .map((vp) => {
      const ref = vp.signature;
      const pitchDeltaHz = incoming.fundamentalFreqHz - ref.fundamentalFreqHz;
      const absDelta = Math.abs(pitchDeltaHz);
      // Smooth pitch similarity curve: 0 Hz diff = 100%, 25 Hz = ~78%, 60 Hz = ~45%, 100+ Hz = ~15%
      const pitchMatch = Math.max(0, Math.min(100, Math.round(100 * Math.exp(-absDelta / 68))));

      // Spectral formant similarity (12-band cosine mapped to readable 0..100%)
      const rawCos = cosineSimilarity(incoming.bandEnergies, ref.bandEnergies);
      const spectralMatch = Math.max(0, Math.min(100, Math.round(Math.pow(Math.max(0, rawCos), 2.2) * 100)));

      // Weighted centroid closeness
      const centroidDeltaHz = incoming.spectralCentroidHz - ref.spectralCentroidHz;
      const centroidScore = Math.max(
        0,
        Math.min(100, Math.round(100 * Math.exp(-Math.abs(centroidDeltaHz) / 680)))
      );

      const matchScore = Math.max(
        0,
        Math.min(100, Math.round(pitchMatch * 0.45 + spectralMatch * 0.35 + centroidScore * 0.2))
      );

      const verdict: VoiceprintMatchResult['verdict'] =
        matchScore >= 72
          ? 'Strong Frequency Match'
          : matchScore >= 48
            ? 'Partial Match (Noise/Codec)'
            : 'Low Match — Verify Caller';
      const tone: VoiceprintMatchResult['tone'] =
        matchScore >= 72 ? 'success' : matchScore >= 48 ? 'warning' : 'critical';

      return {
        voiceprintId: vp.id,
        name: vp.name,
        relationship: vp.relationship,
        matchScore,
        pitchMatch,
        spectralMatch,
        pitchDeltaHz: Number(pitchDeltaHz.toFixed(1)),
        centroidDeltaHz: Math.round(centroidDeltaHz),
        verdict,
        tone,
        enrolledF0: ref.fundamentalFreqHz,
        incomingF0: incoming.fundamentalFreqHz,
        enrolledBands: ref.bandEnergies,
        incomingBands: incoming.bandEnergies,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

