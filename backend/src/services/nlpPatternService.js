/**
 * Conversation Fraud Pattern & Manipulation Analyzer
 * Supports English + Hinglish / Roman Hindi phrases commonly used in Indian voice-clone scams.
 */

const PATTERN_RULES = [
  {
    code: 'URGENCY_PRESSURE',
    label: 'Extreme Urgency / Time Pressure',
    weight: 22,
    description: 'Pressures the victim to act immediately without thinking or verifying.',
    keywords: [
      'urgent', 'immediately', 'right now', 'asap', 'hurry', 'emergency',
      'within 5 minutes', 'within 10 minutes', 'no time', 'last chance',
      'jaldi', 'turant', 'abhi ke abhi', 'abhi bhej', 'time nahi hai', 'bahut zaroori',
      'fauran', 'ekdam', 'minute mein',
    ],
  },
  {
    code: 'MONEY_TRANSFER_REQUEST',
    label: 'Direct Money / UPI / Bank Transfer Request',
    weight: 24,
    description: 'Explicitly asks for UPI, cash, or bank transfer.',
    keywords: [
      'send money', 'transfer money', 'upi', 'gpay', 'google pay', 'phonepe', 'paytm',
      'bank account', 'account number', 'ifsc', 'neft', 'imps', 'rtgs', 'qr code',
      'paise bhej', 'paise transfer', 'rupay', 'rupees', 'lakh', 'thousand',
      'paisa chahiye', 'cash chahiye', 'wallet', 'crypto', 'scan kar',
    ],
  },
  {
    code: 'EMOTIONAL_MANIPULATION',
    label: 'Emotional Manipulation / Distress Cue',
    weight: 20,
    description: 'Uses fear, panic, accident, hospital, or crying cues to bypass rational checks.',
    keywords: [
      'accident', 'hospital', 'icu', 'surgery', 'blood', 'bleeding', 'hurt', 'injured',
      'kidnap', 'danger', 'help me', 'save me', 'please bhai', 'crying', 'scared',
      'arrest', 'jail', 'bail', 'stuck', 'trouble', 'mushkil', 'madad', 'bachao',
      'zindagi', 'mar jaunga', 'darr', 'rora', 'doctor ne kaha', 'operation',
    ],
  },
  {
    code: 'SECRECY_ISOLATION',
    label: 'Secrecy / Do-Not-Call-Others Cue',
    weight: 22,
    description: 'Tells the victim not to hang up or not to tell parents, friends, or police.',
    keywords: [
      "don't tell", 'do not tell', 'keep it secret', 'nobody should know',
      "don't hang up", 'do not disconnect', 'stay on the line', 'call mat karo',
      'kisi ko mat batana', 'papa ko mat batana', 'mummy ko mat batana',
      'phone mat kaatna', 'chupchap', 'secret', 'alone', 'akele mein', 'disconnect mat',
    ],
  },
  {
    code: 'CREDENTIAL_OR_OTP_THEFT',
    label: 'OTP / PIN / Sensitive Credential Request',
    weight: 28,
    description: 'Attempts to extract OTP, UPI PIN, CVV, Aadhaar, or remote screen access.',
    keywords: [
      'otp', 'one time password', 'upi pin', 'mpin', 'cvv', 'atm pin', 'password',
      'anydesk', 'teamviewer', 'rustdesk', 'screen share', 'apk', 'verification code',
      'aadhaar', 'pan card', 'kyc update', 'code bhej', 'pin bata', 'link click',
    ],
  },
  {
    code: 'FAMILY_IMPERSONATION',
    label: 'Family / Close Friend Impersonation Cue',
    weight: 16,
    description: 'Claims to be a relative or friend calling from a new/unknown number.',
    keywords: [
      'new number', 'phone lost', 'phone broken', 'battery dead', 'borrowed phone',
      'friend phone', 'mera phone kharab', 'dusra number', 'naya number',
      'its me bhai', 'papa main hoon', 'mummy main hoon', 'beta main', 'dost ka phone',
      'recognize my voice', 'meri awaz', 'main tera bhai', 'bhatija', 'mama', 'chacha',
    ],
  },
  {
    code: 'AUTHORITY_COERCION',
    label: 'Police / CBI / Digital Arrest Threat',
    weight: 24,
    description: 'Impersonates law enforcement, customs, court, or RBI to coerce payment.',
    keywords: [
      'police', 'cbi', 'ed ', 'enforcement directorate', 'narcotics', 'customs',
      'court', 'warrant', 'fir', 'digital arrest', 'cyber cell', 'rbi', 'supreme court',
      'drugs parcel', 'fedex', 'money laundering', 'illegal parcel', 'arrest warrant',
      'thana', 'inspector', 'officer', 'legal action', 'case darj',
    ],
  },
  {
    code: 'NEW_BENEFICIARY_PRESSURE',
    label: 'Third-Party / Mule Account Excuse',
    weight: 14,
    description: 'Asks to send money to a stranger/friend/lawyer/doctor account instead of known account.',
    keywords: [
      'friend account', 'lawyer account', 'doctor account', 'hospital upi',
      'my account blocked', 'account frozen', 'limit exceeded', 'other account',
      'mera upi band', 'dost ke account', 'dusre account', 'is number pe bhej',
      'send to this upi', 'is upi pe',
    ],
  },
];

// Large amount regex (e.g., ₹25,000, Rs 50000, 1.5 lakh, 20k)
const AMOUNT_REGEX = /(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d+)?|\b\d+(?:\.\d+)?\s?(?:k|lakh|lac|crore|thousand)\b/gi;
const UPI_REGEX = /\b[a-zA-Z0-9.\-_]{2,}@(?:oksbi|okaxis|okicici|okhdfcbank|ybl|ibl|axl|paytm|upi|apl|fbl|kotak|sbi|hdfcbank|icici|barodampay)\b/gi;
const PHONE_REGEX = /(?:\+91[\s-]?)?[6-9]\d{9}\b/g;

export function analyzeTranscript(transcript = '') {
  const cleanText = String(transcript || '').trim();
  if (!cleanText) {
    return {
      manipulationScore: 0,
      detectedPatterns: [],
      modusOperandiTags: [],
      extractedEntities: { amounts: [], upiIds: [], phones: [] },
      explanations: [],
    };
  }

  const lower = ` ${cleanText.toLowerCase()} `;
  const detectedPatterns = [];
  let rawScore = 0;

  for (const rule of PATTERN_RULES) {
    const matchedKeywords = rule.keywords.filter((kw) => lower.includes(kw.toLowerCase()));
    if (matchedKeywords.length > 0) {
      // Base weight + small bonus for multiple hits inside same category (capped)
      const hitScore = Math.min(rule.weight + (matchedKeywords.length - 1) * 4, rule.weight + 10);
      rawScore += hitScore;
      detectedPatterns.push({
        code: rule.code,
        label: rule.label,
        severity: hitScore >= 24 ? 'HIGH' : hitScore >= 18 ? 'MEDIUM' : 'LOW',
        scoreContribution: hitScore,
        matchedKeywords: matchedKeywords.slice(0, 6),
        description: rule.description,
      });
    }
  }

  const amounts = [...new Set(cleanText.match(AMOUNT_REGEX) || [])];
  const upiIds = [...new Set((cleanText.match(UPI_REGEX) || []).map((u) => u.toLowerCase()))];
  const phones = [...new Set(cleanText.match(PHONE_REGEX) || [])];

  if (amounts.length > 0) rawScore += 6;
  if (upiIds.length > 0) rawScore += 8;

  // Compound escalation bonus when urgency + money + secrecy/emotion co-occur
  const codes = new Set(detectedPatterns.map((p) => p.code));
  let comboCount = 0;
  if (codes.has('URGENCY_PRESSURE')) comboCount++;
  if (codes.has('MONEY_TRANSFER_REQUEST')) comboCount++;
  if (codes.has('EMOTIONAL_MANIPULATION')) comboCount++;
  if (codes.has('SECRECY_ISOLATION')) comboCount++;
  if (codes.has('AUTHORITY_COERCION')) comboCount++;
  if (codes.has('FAMILY_IMPERSONATION')) comboCount++;
  if (comboCount >= 3) rawScore += 12;
  if (comboCount >= 4) rawScore += 8;

  const manipulationScore = Math.min(100, Math.round(rawScore));
  const modusOperandiTags = [...codes];
  const explanations = detectedPatterns.map(
    (p) => `${p.label} detected (matched: ${p.matchedKeywords.slice(0, 3).join(', ')}).`
  );
  if (upiIds.length > 0) {
    explanations.push(`Extracted UPI ID(s) from conversation: ${upiIds.join(', ')}.`);
  }
  if (amounts.length > 0) {
    explanations.push(`Mentioned money amount(s): ${amounts.join(', ')}.`);
  }

  return {
    manipulationScore,
    detectedPatterns,
    modusOperandiTags,
    extractedEntities: { amounts, upiIds, phones },
    explanations,
  };
}

/**
 * Computes Jaccard similarity (0..1) on normalized tokens and bigrams between two transcripts.
 * Used by Cyber Cell automated case linking engine.
 */
export function computeTranscriptSimilarity(textA, textB) {
  const tokenize = (str) => {
    const words = String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const stop = new Set([
      'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was',
      'one', 'our', 'out', 'has', 'have', 'this', 'that', 'with', 'from', 'they', 'been',
      'mein', 'hai', 'hoon', 'karo', 'kya', 'tha', 'thi', 'nahi', 'bhi', 'aur', 'par',
    ]);
    const filtered = words.filter((w) => !stop.has(w));
    const tokens = new Set(filtered);
    for (let i = 0; i < filtered.length - 1; i++) {
      tokens.add(`${filtered[i]}_${filtered[i + 1]}`);
    }
    return tokens;
  };

  const setA = tokenize(textA);
  const setB = tokenize(textB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(4));
}
