import type {
  ConversationRecord,
  DetectedPattern,
  HighlightedSpan,
} from '@/types/riskIntel';

interface LocalRule {
  code: string;
  label: string;
  category: string;
  weight: number;
  description: string;
  phrases: string[];
}

const LOCAL_RULES: LocalRule[] = [
  {
    code: 'URGENCY_PRESSURE',
    label: 'Urgent Money / Time Pressure',
    category: 'urgency',
    weight: 22,
    description: 'Applies extreme time pressure to prevent verification.',
    phrases: [
      'urgent', 'urgently', 'immediately', 'right now', 'asap', 'hurry up',
      'emergency', 'within 5 minutes', 'within 10 minutes', 'within 15 minutes',
      'within 20 minutes', 'within 30 minutes', 'before cutoff', 'no time',
      'last chance', 'account will be blocked', 'will be frozen', 'jaldi',
      'turant', 'abhi ke abhi', 'abhi bhej', 'abhi transfer', 'fauran',
      'जल्दी', 'तुरंत', 'अभी भेजो', 'फौरन',
      // Bengali
      'তাড়াতাড়ি', 'এখনই', 'জরুরি', 'এখুনি পাঠাও',
      // Tamil
      'உடனே', 'அவசரம்', 'சீக்கிரம்', 'இப்போதே அனுப்பு',
      // Punjabi
      'ਜਲਦੀ', 'ਤੁਰੰਤ', 'ਹੁਣੇ ਭੇਜੋ', 'ਐਮਰਜੈਂਸੀ',
    ],
  },
  {
    code: 'MONEY_TRANSFER_REQUEST',
    label: 'Direct Money / Payment Request',
    category: 'financial',
    weight: 24,
    description: 'Requests an immediate UPI, wire, QR, or bank transfer.',
    phrases: [
      'send money', 'transfer money', 'transfer funds', 'wire transfer',
      'rtgs', 'neft', 'imps', 'upi', 'upi kar', 'gpay', 'phonepe', 'paytm', 'bank account',
      'account number', 'ifsc', 'qr code', 'scan qr', 'release payment',
      'escrow account', 'pay now', 'paise bhej', 'paise transfer', 'bhej do', 'bhejo',
      'crypto', 'usdt', 'rupee', 'rupees', 'ruppe', 'ruppes', 'rupiya', 'get rid of',
      'settle the matter', 'settle this matter', 'close this case',
      'clear your name', 'drop the case', 'pay fine', 'pay penalty', 'bribe',
      'deposit', 'my upi', 'upi id', 'on my upi', 'free you from', 'free u from',
      'पैसे भेजो', 'भेज दो', 'भेजो', 'ट्रांसफर', 'यूपीआई', 'रुपये', 'रुपए',
      // Bengali
      'টাকা পাঠাও', 'পাঠিয়ে দাও', 'টাকা', 'ট্রান্সফার', 'ইউপিআই', 'রুপি',
      // Tamil
      'பணம் அனுப்பு', 'ரூபாய்', 'பணம்', 'அனுப்பு', 'யூபிஐ',
      // Punjabi
      'ਪੈਸੇ ਭੇਜੋ', 'ਭੇਜ ਦਿਓ', 'ਰੁਪਏ', 'ਟ੍ਰਾਂਸਫਰ', 'ਯੂਪੀਆਈ',
    ],
  },
  {
    code: 'THREATS_AND_COERCION',
    label: 'Threats / Digital Arrest / Authority Coercion',
    category: 'threats',
    weight: 26,
    description: 'Uses legal threats, arrest claims, or authority intimidation.',
    phrases: [
      'arrest warrant', 'digital arrest', 'police', 'cbi', 'enforcement directorate',
      'narcotics', 'narcotic', 'customs', 'supreme court', 'cyber cell',
      'cyber help', 'cyber crime', 'cyber police', 'cyber dept', 'calling from cyber',
      'fir registered', 'money laundering', 'illegal parcel', 'drug', 'drugs',
      'contraband', 'airport', 'parcel', 'seized', 'caught', 'pakda', 'detained',
      'confiscated', 'warrant issued', 'legal action', 'penalty', 'jail', 'prison',
      'court order', 'audit escalation', 'falls on you', 'freeze your account',
      'rbi compliance', 'income tax', 'raid',
      'illegal', 'illegal foreign', 'foreign money', 'black money', 'hawala',
      'money managment', 'money management', 'linked with', 'linked wth', 'found in illegal',
      'suspicious activity', 'investigation', 'free u from this', 'free you from this',
      'पार्सल', 'एयरपोर्ट', 'पकड़ा', 'ड्रग्स', 'ड्रग', 'सीबीआई', 'साइबर सेल', 'पुलिस', 'गिरफ्तार',
      // Bengali
      'পার্সেল', 'বিমানবন্দর', 'মাদক', 'পুলিশ', 'সিবিআই', 'গ্রেপ্তার', 'সাইবার সেল', 'ধরা পড়েছে',
      // Tamil
      'பார்சல்', 'விமான நிலையம்', 'போதை', 'போலீஸ்', 'சிபிஐ', 'கைது', 'சைபர்', 'பிடிபட்டது',
      // Punjabi
      'ਪਾਰਸਲ', 'ਏਅਰਪੋਰਟ', 'ਡਰੱਗ', 'ਪੁਲਿਸ', 'ਸੀਬੀਆਈ', 'ਗ੍ਰਿਫ਼ਤਾਰ', 'ਸਾਈਬਰ ਸੈੱਲ', 'ਫੜਿਆ',
    ],
  },
  {
    code: 'EMOTIONAL_MANIPULATION',
    label: 'Emotional Manipulation / Distress',
    category: 'emotional',
    weight: 21,
    description: 'Triggers fear, panic, guilt, or distress to override judgment.',
    phrases: [
      'accident', 'hospital', 'icu', 'surgery', 'operation', 'bleeding',
      'kidnap', 'kidnapped', 'in danger', 'help me', 'save me', 'scared',
      'bail', 'stranded', 'hurt badly', 'trust me', 'life is at risk',
      'mushkil', 'madad karo', 'bachao', 'darr lag', 'doctor ne kaha',
      'डर', 'डर लग', 'बचाओ', 'मदद', 'अस्पताल', 'एक्सीडेंट',
      // Bengali
      'ভয়', 'বাঁচাও', 'সাহায্য', 'হাসপাতাল', 'দুর্ঘটনা',
      // Tamil
      'பயம்', 'காப்பாற்று', 'உதவி', 'மருத்துவமனை', 'விபத்து',
      // Punjabi
      'ਡਰ', 'ਬਚਾਓ', 'ਮਦਦ', 'ਹਸਪਤਾਲ', 'ਐਕਸੀਡੈਂਟ',
    ],
  },
  {
    code: 'SECRECY_ISOLATION',
    label: 'Secrecy & Isolation Tactic',
    category: 'secrecy',
    weight: 22,
    description: 'Discourages consulting family, finance, or hanging up.',
    phrases: [
      "don't tell anyone", 'dont tell anyone', 'dont tell', 'do not tell',
      'keep this confidential', 'keep it secret', 'private conversation',
      'private call', 'private matter', 'keep this private',
      'nobody should know', 'do not loop in', "don't hang up", 'do not disconnect',
      'stay on the line', 'stay on video call', "don't tell finance", 'between us',
      'kisi ko mat batana', 'phone mat kaatna', 'chupchap', 'confidential',
    ],
  },
  {
    code: 'CREDENTIAL_OR_OTP_THEFT',
    label: 'OTP / PIN / Remote Access Theft',
    category: 'credential',
    weight: 28,
    description: 'Requests OTP, UPI PIN, CVV, Aadhaar, or screen-sharing apps.',
    phrases: [
      'otp', 'one time password', 'upi pin', 'mpin', 'cvv', 'card number',
      'anydesk', 'teamviewer', 'rustdesk', 'screen share', 'share screen',
      'share the code', 'verification code', 'kyc update', 'aadhaar', 'pan card',
      'ओटीपी', 'पिन', 'पासवर्ड', 'कोड बता', 'बता देना',
      // Bengali
      'ওটিপি', 'পিন', 'পাসওয়ার্ড', 'কোড বলো',
      // Tamil
      'ஓடிபி', 'பின்', 'கடவுச்சொல்', 'குறியீடு சொல்',
      // Punjabi
      'ਓਟੀਪੀ', 'ਪਿੰਨ', 'ਪਾਸਵਰਡ', 'ਕੋਡ ਦੱਸ',
    ],
  },
];

export function analyzeLocalTranscript(payload: {
  transcript: string;
  callerLabel: string;
  channel: string;
}): ConversationRecord {
  const text = payload.transcript;
  const lower = text.toLowerCase();
  const detectedPatterns: DetectedPattern[] = [];
  const highlightedSpans: HighlightedSpan[] = [];
  const categoryScores: Record<string, number> = {};

  let totalWeight = 0;

  for (const rule of LOCAL_RULES) {
    const matchedPhrases: string[] = [];
    for (const phrase of rule.phrases) {
      const idx = lower.indexOf(phrase);
      if (idx !== -1) {
        matchedPhrases.push(phrase);
        highlightedSpans.push({
          start: idx,
          end: idx + phrase.length,
          text: text.slice(idx, idx + phrase.length),
          code: rule.code,
          label: rule.label,
          category: rule.category,
          weight: rule.weight,
        });
      }
    }

    if (matchedPhrases.length > 0) {
      const contribution = Math.min(35, rule.weight + (matchedPhrases.length - 1) * 4);
      totalWeight += contribution;
      categoryScores[rule.category] = Math.min(100, contribution * 3);
      detectedPatterns.push({
        code: rule.code,
        label: rule.label,
        category: rule.category,
        severity: rule.weight >= 24 ? 'High' : 'Medium',
        scoreContribution: contribution,
        matchedPhrases,
        matchCount: matchedPhrases.length,
        description: rule.description,
      });
    }
  }

  const amounts =
    text.match(
      /(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d+)?|\b[\d,]+(?:\.\d+)?\s?(?:rupees?|ruppes?|rupiya|lakh|lac|crore|thousand|रुपये|रुपए|টাকা|রুপি|রুপী|ரூபாய்|ਰੁਪਏ)|\b(?:send|pay|transfer|deposit|remit|wire|give)\s+(?:₹|rs\.?|inr|amount\s+of\s+)?\s?[\d,]{3,}\b/gi
    ) ?? [];

  const codes = new Set(detectedPatterns.map((p) => p.code));
  if (codes.has('THREATS_AND_COERCION') && codes.has('MONEY_TRANSFER_REQUEST')) {
    totalWeight += 24;
  }
  if (codes.has('SECRECY_ISOLATION') && codes.has('MONEY_TRANSFER_REQUEST')) {
    totalWeight += 18;
  }
  if (codes.has('THREATS_AND_COERCION') && codes.has('SECRECY_ISOLATION')) {
    totalWeight += 16;
  }
  if (codes.has('THREATS_AND_COERCION') && amounts.length > 0) {
    totalWeight += 12;
  }

  const riskScore = Math.min(98, Math.round(totalWeight * 0.92));
  const riskLevel =
    riskScore >= 75
      ? 'Critical'
      : riskScore >= 50
        ? 'High'
        : riskScore >= 25
          ? 'Elevated'
          : 'Low';

  const upiIds = text.match(/[\w.-]+@(?:okaxis|okicici|oksbi|okhdfcbank|ybl|ibl|axl|paytm|upi)/gi) ?? [];
  const phones = text.match(/(?:\+91[\s-]?)?[6-9]\d{9}/g) ?? [];
  const ifscCodes = text.match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g) ?? [];
  const urls = text.match(/https?:\/\/\S+/gi) ?? [];

  const verdict =
    riskLevel === 'Critical'
      ? 'High-confidence social engineering pattern detected — pause and verify independently.'
      : riskLevel === 'High'
        ? 'Elevated persuasion and payment-pressure markers detected.'
        : riskLevel === 'Elevated'
          ? 'Some caution signals present; confirm caller identity before acting.'
          : 'No strong fraud-script markers detected in this transcript.';

  const now = new Date();
  return {
    id: `LOC-NLP-${Math.floor(1000 + Math.random() * 9000)}`,
    callerLabel: payload.callerLabel,
    channel: payload.channel,
    transcript: text,
    createdAt: now.toISOString(),
    displayTime: now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + ' IST',
    analysis: {
      riskScore,
      riskLevel,
      verdict,
      categoryScores,
      detectedPatterns,
      highlightedSpans: highlightedSpans.sort((a, b) => a.start - b.start),
      modusOperandiTags: detectedPatterns.map((p) => p.label),
      extractedEntities: {
        amounts,
        upiIds,
        phones,
        ifscCodes,
        bankAccounts: [],
        urls,
      },
      explanations: detectedPatterns.map(
        (p) => `${p.label} matched (${p.matchedPhrases.slice(0, 3).join(', ')})`
      ),
      recommendedActions:
        riskScore >= 50
          ? [
              'Disconnect and call back using an independently saved phone number.',
              'Never share OTPs, UPI PINs, or install screen-sharing apps.',
              'If funds were sent, dial 1930 immediately and report on cybercrime.gov.in.',
            ]
          : ['Confirm caller identity before sharing sensitive details or sending payments.'],
      semanticAnalysis: {
        engine: 'heuristic-sentence-nlp',
        legitimacy:
          riskScore >= 65 ? 'FRAUDULENT' : riskScore >= 30 ? 'SUSPICIOUS' : 'LEGITIMATE',
        semanticScore: riskScore,
        intent:
          codes.has('THREATS_AND_COERCION') && codes.has('MONEY_TRANSFER_REQUEST')
            ? 'Authority / Bank Impersonation & Extortion Scam'
            : detectedPatterns[0]?.label ?? 'Routine / Informational Message',
        reasoning:
          riskScore >= 65
            ? 'Message combines coercive threat, secrecy, or payment-demand intent consistent with known scam scripts.'
            : riskScore >= 30
              ? 'Contains caution signals requiring independent verification before acting.'
              : 'No coercive threat, secrecy pressure, or unverified payment-extortion intent detected.',
        suspiciousSentences: [],
        redFlags: detectedPatterns.map((p) => p.label).slice(0, 5),
      },
    },
  };
}

