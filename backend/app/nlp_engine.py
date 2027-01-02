"""Rule-based + NLP conversation fraud pattern detection engine.

Supports English and Hinglish / Roman Hindi phrases commonly seen in
Indian voice-cloning, digital arrest, KYC, executive impersonation, and
family emergency payment scams.
"""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any

# Each rule has exact phrases (word-boundary or substring aware) and a risk weight.
PATTERN_RULES: list[dict[str, Any]] = [
    {
        "code": "URGENCY_PRESSURE",
        "label": "Urgent Money / Time Pressure",
        "category": "urgency",
        "weight": 22,
        "description": "Applies extreme time pressure to stop the listener from thinking or verifying.",
        "phrases": [
            "urgent", "urgently", "immediately", "right now", "asap", "hurry up",
            "emergency", "within 5 minutes", "within 10 minutes", "within 15 minutes",
            "within 20 minutes", "within 30 minutes", "before cutoff", "no time",
            "last chance", "account will be blocked", "will be frozen", "right away",
            "jaldi", "turant", "abhi ke abhi", "abhi bhej", "abhi transfer",
            "time nahi hai", "bahut zaroori", "fauran", "ekdam", "minute mein",
            "जल्दी", "तुरंत", "अभी भेजो", "अभी भेज", "समय नहीं", "फौरन",
            "তাড়াতাড়ি", "এখনই", "জরুরি", "এখুনি পাঠাও",
            "உடனே", "அவசரம்", "சீக்கிரம்", "இப்போதே அனுப்பு",
            "ਜਲਦੀ", "ਤੁਰੰਤ", "ਹੁਣੇ ਭੇਜੋ", "ਐਮਰਜੈਂਸੀ",
        ],
    },
    {
        "code": "MONEY_TRANSFER_REQUEST",
        "label": "Direct Money / Payment Request",
        "category": "financial",
        "weight": 24,
        "description": "Requests an immediate UPI, wire, QR, cash, or bank transfer.",
        "phrases": [
            "send money", "transfer money", "transfer funds", "wire transfer",
            "rtgs", "neft", "imps", "upi", "upi kar", "upi kar do", "gpay", "google pay", "phonepe", "paytm",
            "bank account", "account number", "ifsc", "qr code", "scan qr",
            "release payment", "clear the invoice", "escrow account", "pay now",
            "paise bhej", "paise transfer", "paisa chahiye", "cash chahiye",
            "scan kar", "bhej do", "bhejo", "transfer kar do", "crypto", "bitcoin", "usdt",
            "rupee", "rupees", "ruppe", "ruppes", "rupiya", "get rid of",
            "deposit", "deposit to", "deposit on", "deposit into", "my upi", "upi id",
            "on my upi", "to my upi", "send to my", "pay to my", "transfer to my",
            "settle the matter", "settle this matter", "close this case",
            "clear your name", "drop the case", "pay fine", "pay penalty",
            "pay to release", "bribe", "send cash", "wire me", "free you from",
            "free u from", "save you from", "clear you from",
            "पैसे भेजो", "पैसे भेज", "भेज दो", "भेजो", "ट्रांसफर", "यूपीआई", "रुपये", "रुपए", "खाता",
            "টাকা পাঠাও", "পাঠিয়ে দাও", "টাকা", "ট্রান্সফার", "ইউপিআই", "রুপি",
            "பணம் அனுப்பு", "ரூபாய்", "பணம்", "அனுப்பு", "யூபிஐ",
            "ਪੈਸੇ ਭੇਜੋ", "ਭੇਜ ਦਿਓ", "ਰੁਪਏ", "ਟ੍ਰਾਂਸਫਰ", "ਯੂਪੀਆਈ",
        ],
    },
    {
        "code": "THREATS_AND_COERCION",
        "label": "Threats / Digital Arrest / Authority Coercion",
        "category": "threats",
        "weight": 26,
        "description": "Uses legal threats, arrest claims, law-enforcement impersonation, or penalty intimidation.",
        "phrases": [
            "arrest warrant", "digital arrest", "police", "cbi", "enforcement directorate",
            "narcotics", "narcotic", "customs", "supreme court", "cyber cell",
            "cyber help", "cyber crime", "cyber police", "cyber dept", "cyber department",
            "calling from cyber", "fir registered", "money laundering", "illegal parcel",
            "drugs parcel", "fedex parcel", "drug", "drugs", "contraband", "cocaine",
            "mdma", "heroin", "airport", "parcel", "seized", "caught", "pakda", "pakda gaya", "detained",
            "confiscated", "warrant issued", "legal action", "penalty", "jail", "prison",
            "court order", "audit escalation", "falls on you", "freeze your account",
            "suspend your account", "case darj", "thana", "inspector", "giraftar",
            "notice bhej", "rbi compliance", "income tax", "raid",
            "illegal", "illegal foreign", "foreign money", "black money", "hawala",
            "money managment", "money management", "illegal transaction", "illegal activity",
            "found in illegal", "linked with", "linked wth", "involved in", "suspicious activity",
            "investigation", "criminal case", "police case", "bank fraud", "terror funding",
            "free you from this", "free u from this", "clear your record", "release you",
            "पार्सल", "एयरपोर्ट", "पकड़ा", "ड्रग्स", "ड्रग", "सीबीआई", "साइबर सेल", "पुलिस", "गिरफ्तार", "वारंट", "जेल",
            "পার্সেল", "বিমানবন্দর", "মাদক", "পুলিশ", "সিবিআই", "গ্রেপ্তার", "সাইবার সেল", "ধরা পড়েছে",
            "பார்சல்", "விமான நிலையம்", "போதை", "போலீஸ்", "சிபிஐ", "கைது", "சைபர்", "பிடிபட்டது",
            "ਪਾਰਸਲ", "ਏਅਰਪੋਰਟ", "ਡਰੱਗ", "ਪੁਲਿਸ", "ਸੀਬੀਆਈ", "ਗ੍ਰਿਫ਼ਤਾਰ", "ਸਾਈਬਰ ਸੈੱਲ", "ਫੜਿਆ",
        ],
    },
    {
        "code": "EMOTIONAL_MANIPULATION",
        "label": "Emotional Manipulation / Distress",
        "category": "emotional",
        "weight": 21,
        "description": "Triggers fear, panic, guilt, or sympathy (accident, ICU, kidnapping, crying).",
        "phrases": [
            "accident", "hospital", "icu", "surgery", "operation", "bleeding", "blood",
            "injured", "kidnap", "kidnapped", "in danger", "help me", "save me",
            "crying", "scared", "terrible trouble", "stranded", "bail", "hurt badly",
            "please don't panic", "trust me", "begging you", "life is at risk",
            "mushkil", "madad karo", "bachao", "zindagi", "mar jaunga", "darr lag",
            "doctor ne kaha", "please bhai", "ro raha", "ro rahi",
            "डर", "डर लग", "बचाओ", "मदद", "अस्पताल", "एक्सीडेंट", "खतरा",
            "ভয়", "বাঁচাও", "সাহায্য", "হাসপাতাল", "দুর্ঘটনা",
            "பயம்", "காப்பாற்று", "உதவி", "மருத்துவமனை", "விபத்து",
            "ਡਰ", "ਬਚਾਓ", "ਮਦਦ", "ਹਸਪਤਾਲ", "ਐਕਸੀਡੈਂਟ",
        ],
    },
    {
        "code": "SECRECY_ISOLATION",
        "label": "Secrecy & Isolation Tactic",
        "category": "secrecy",
        "weight": 22,
        "description": "Discourages calling others, hanging up, or consulting family/colleagues.",
        "phrases": [
            "don't tell anyone", "do not tell", "keep this confidential",
            "dont tell anyone", "dont tell", "do not tell anyone", "dont inform",
            "keep it secret", "nobody should know", "do not loop in",
            "private conversation", "private call", "private matter", "strictly private",
            "keep this private", "keep it private", "keep quiet", "dont share this",
            "do not share this", "tell nobody", "secret matter",
            "don't hang up", "do not disconnect", "stay on the line",
            "stay on video call", "don't tell finance", "between us",
            "kisi ko mat batana", "papa ko mat batana", "mummy ko mat batana",
            "phone mat kaatna", "call mat karo", "chupchap", "akele mein",
            "disconnect mat", "confidential matter",
        ],
    },
    {
        "code": "CREDENTIAL_OR_OTP_THEFT",
        "label": "OTP / PIN / Remote Access Theft",
        "category": "credential",
        "weight": 28,
        "description": "Requests OTP, UPI PIN, CVV, Aadhaar, or screen-sharing / remote-access tools.",
        "phrases": [
            "otp", "one time password", "upi pin", "mpin", "cvv", "atm pin",
            "card number", "password", "anydesk", "teamviewer", "rustdesk",
            "quicksupport", "screen share", "share your screen", "download apk",
            "install app", "verification code", "kyc update", "click the link",
            "aadhaar number", "pan card", "code bhej", "pin bata", "link click",
            "ओटीपी", "पिन", "पासवर्ड", "कोड बता", "बता देना",
            "ওটিপি", "পিন", "পাসওয়ার্ড", "কোড বলো",
            "ஓடிபி", "பின்", "கடவுச்சொல்", "குறியீடு சொல்",
            "ਓਟੀਪੀ", "ਪਿੰਨ", "ਪਾਸਵਰਡ", "ਕੋਡ ਦੱਸ",
        ],
    },
    {
        "code": "FAMILY_OR_EXEC_IMPERSONATION",
        "label": "Identity / Impersonation Cue",
        "category": "impersonation",
        "weight": 17,
        "description": "Claims to be a relative, friend, or executive using a new or borrowed number.",
        "phrases": [
            "new number", "phone lost", "phone broken", "battery dead",
            "borrowed phone", "friend's phone", "recognize my voice", "it's me",
            "this is your cfo", "this is the ceo", "speaking from board meeting",
            "in a meeting can't take calls", "don't call my old number",
            "bank manager", "bank officer", "from bank", "calling from bank",
            "fraud department", "security department", "compliance officer", "kyc officer",
            "rbi officer", "account ending with", "account ending in", "bank account",
            "mera phone kharab", "dusra number", "naya number", "papa main hoon",
            "mummy main hoon", "main tera bhai", "dost ka phone", "meri awaz",
            "bhaiya", "भैया", "पापा", "मम्मी",
            "দাদা", "ভাই", "দিদি", "বোন",
            "அண்ணா", "அக்கா", "தம்பி", "தங்கை",
            "ਵੀਰੇ", "ਭਾਈ", "ਭੈਣ", "ਪੁੱਤ",
        ],
    },
    {
        "code": "NEW_BENEFICIARY_EXCUSE",
        "label": "Mule / Third-Party Account Excuse",
        "category": "beneficiary",
        "weight": 16,
        "description": "Directs funds to an unfamiliar third-party UPI or bank account instead of verified records.",
        "phrases": [
            "friend's account", "lawyer account", "doctor account", "hospital upi",
            "updated escrow", "new bank details", "vendor bank changed",
            "my account is blocked", "account frozen", "limit exceeded",
            "different account", "other account", "safe account", "rbi safe account",
            "mera upi band", "dost ke account", "dusre account", "is number pe bhej",
            "send to this upi", "is upi pe",
        ],
    },
]

AMOUNT_REGEX = re.compile(
    r"(?:₹|rs\.?|inr)\s?[\d,]+(?:\.\d+)?(?:\s?(?:k|lakh|lac|crore|cr|thousand))?"
    r"|\b[\d,]+(?:\.\d+)?\s?(?:lakh|lac|crore|thousand|rupees?|ruppes?|rupiya|rs\.?|inr)\b"
    r"|\b[\d,]+(?:\.\d+)?\s?(?:रुपये|रुपए|हज़ार|हजार|लाख|करोड़|টাকা|রুপি|রুপী|হাজার|লাখ|ரூபாய்|ஆயிரம்|லட்சம்|ਰੁਪਏ|ਹਜ਼ਾਰ|ਲੱਖ)"
    r"|\b(?:send|pay|transfer|deposit|remit|wire|give)\s+(?:₹|rs\.?|inr|amount\s+of\s+)?\s?[\d,]{3,}\b"
    r"|\b[\d,]{4,}(?:\.\d+)?\s+(?:on|to|in|into|via)\s+(?:my\s+|this\s+|the\s+)?(?:upi|account|bank|gpay|paytm|phonepe)\b",
    re.IGNORECASE,
)
UPI_REGEX = re.compile(
    r"\b[a-zA-Z0-9.\-_]{2,64}@(?:oksbi|okaxis|okicici|okhdfcbank|ybl|ibl|axl|paytm|"
    r"upi|apl|fbl|kotak|sbi|hdfcbank|icici|barodampay|pnb|boi|federal|indus|airtel|jio)\b",
    re.IGNORECASE,
)
PHONE_REGEX = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b")
IFSC_REGEX = re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b")
BANK_ACCT_REGEX = re.compile(r"\b(?:acct?|account|a/c)[:\s#-]*(\d{9,18})\b|\b(\d{11,18})\b", re.IGNORECASE)
URL_REGEX = re.compile(r"https?://[^\s<>\"')]+", re.IGNORECASE)

STOP_WORDS = {
    "the", "and", "for", "are", "but", "not", "you", "all", "can", "had", "her",
    "was", "one", "our", "out", "has", "have", "this", "that", "with", "from",
    "they", "been", "will", "would", "there", "their", "what", "about", "which",
    "when", "make", "like", "just", "know", "take", "into", "your", "some", "them",
    "please", "need", "call", "today", "mein", "hai", "hoon", "karo", "kya", "tha",
    "thi", "nahi", "bhi", "aur", "par", "koi", "yeh", "woh", "abhi", "ko", "ka", "ki",
}

CONVERSATION_PRESETS: list[dict[str, str]] = [
    {
        "id": "digital-arrest",
        "title": "Digital Arrest / CBI Threat",
        "channel": "WhatsApp Video Call",
        "transcript": (
            "This is Inspector Verma from CBI Cyber Cell. An illegal parcel with drugs "
            "and money laundering links was seized in your name with an arrest warrant issued. "
            "Do not disconnect or stay on video call, and don't tell anyone. You are under "
            "digital arrest. To avoid jail, transfer ₹2,50,000 immediately within 15 minutes "
            "to the RBI safe account verify.cyberdesk@okaxis or share your OTP for verification. "
            "Call +91 9820411822 if cut."
        ),
    },
    {
        "id": "family-hospital",
        "title": "Family Emergency (Hinglish)",
        "channel": "Unknown Mobile Call",
        "transcript": (
            "Papa main hoon, mera phone kharab ho gaya hai, yeh dost ka phone hai. "
            "Mera bahut bada accident ho gaya hai, hospital mein hoon aur doctor ne kaha "
            "surgery abhi karni padegi, bahut bleeding ho rahi hai. Please bhai kisi ko mat "
            "batana, mummy ko mat batana. Turant ₹45,000 bhej do doctor account pe "
            "care.aid99@ybl, mera upi band hai. Abhi ke abhi paise transfer kar do, time nahi hai!"
        ),
    },
    {
        "id": "cfo-wire",
        "title": "Executive Voice Clone Wire",
        "channel": "Inbound Phone Call",
        "transcript": (
            "This is your CFO speaking from a board meeting, I can't take calls on my old number. "
            "Please keep this confidential and do not loop in finance yet. We need an urgent "
            "RTGS wire transfer of ₹8,50,000 released immediately within 20 minutes before cutoff. "
            "Use the updated escrow account ending in 440199882112 with IFSC HDFC0001234. "
            "If this misses cutoff, our audit escalation falls on you."
        ),
    },
    {
        "id": "bank-kyc",
        "title": "Bank KYC / OTP Scam",
        "channel": "Phone Call + SMS",
        "transcript": (
            "Urgent alert from bank compliance team! Your account will be blocked right now "
            "due to pending KYC update. Install AnyDesk or TeamViewer to share your screen "
            "and read out the OTP verification code immediately. Visit http://kyc-fix-secure.example "
            "within 10 minutes or penalty legal action will apply."
        ),
    },
    {
        "id": "benign-vendor",
        "title": "Routine Vendor Check (Low Risk)",
        "channel": "Verified Office Line",
        "transcript": (
            "Good morning, this is the quarterly invoice reconciliation from Apex Logistics. "
            "Please confirm our scheduled payment of ₹75,000 matches your purchase order #4412 "
            "on your regular review cycle next Tuesday. Feel free to call back on our listed "
            "office number whenever convenient. Thank you."
        ),
    },
]


def _find_phrase_spans(text: str, phrase: str) -> list[tuple[int, int, str]]:
    """Find non-overlapping case-insensitive matches for a phrase with word boundaries."""
    escaped = re.escape(phrase)
    # Only enforce leading/trailing word boundary when phrase starts/ends with word char
    prefix = r"(?<!\w)" if phrase and phrase[0].isascii() and phrase[0].isalnum() else ""
    suffix = r"(?!\w)" if phrase and phrase[-1].isascii() and phrase[-1].isalnum() else ""
    pattern = re.compile(f"{prefix}{escaped}{suffix}", re.IGNORECASE)
    return [(m.start(), m.end(), m.group(0)) for m in pattern.finditer(text)]


def _merge_spans(spans: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Deduplicate overlapping highlight spans, preferring higher-weight matches."""
    if not spans:
        return []
    ordered = sorted(spans, key=lambda s: (-s["weight"], s["start"], -(s["end"] - s["start"])))
    accepted: list[dict[str, Any]] = []
    for cand in ordered:
        overlaps = any(
            not (cand["end"] <= existing["start"] or cand["start"] >= existing["end"])
            for existing in accepted
        )
        if not overlaps:
            accepted.append(cand)
    return sorted(accepted, key=lambda s: s["start"])


def extract_entities(text: str) -> dict[str, list[str]]:
    """Extract structured financial & telecom indicators from conversation text."""
    amounts = sorted({m.group(0).strip() for m in AMOUNT_REGEX.finditer(text)})
    upi_ids = sorted({m.group(0).lower().strip() for m in UPI_REGEX.finditer(text)})
    phones = sorted({re.sub(r"[\s-]", "", m.group(0)) for m in PHONE_REGEX.finditer(text)})
    ifsc_codes = sorted({m.group(0).upper() for m in IFSC_REGEX.finditer(text)})
    urls = sorted({m.group(0).rstrip(".,;:") for m in URL_REGEX.finditer(text)})

    bank_accounts_set: set[str] = set()
    phone_digits = {re.sub(r"\D", "", p)[-10:] for p in phones}
    for m in BANK_ACCT_REGEX.finditer(text):
        val = (m.group(1) or m.group(2) or "").strip()
        if not val:
            continue
        # Avoid classifying 10-digit phone numbers as bank accounts
        if val[-10:] in phone_digits and len(val) <= 12:
            continue
        bank_accounts_set.add(val)

    return {
        "amounts": amounts,
        "upiIds": upi_ids,
        "phones": phones,
        "ifscCodes": ifsc_codes,
        "bankAccounts": sorted(bank_accounts_set),
        "urls": urls,
    }


def analyze_conversation(transcript: str) -> dict[str, Any]:
    """Analyze a conversation transcript and return risk score, spans, patterns, and entities."""
    clean_text = (transcript or "").strip()
    if not clean_text:
        return {
            "riskScore": 0,
            "riskLevel": "Low",
            "verdict": "No transcript content provided",
            "categoryScores": {
                "urgency": 0,
                "financial": 0,
                "threats": 0,
                "emotional": 0,
                "secrecy": 0,
                "credential": 0,
                "impersonation": 0,
                "beneficiary": 0,
            },
            "detectedPatterns": [],
            "highlightedSpans": [],
            "modusOperandiTags": [],
            "extractedEntities": {
                "amounts": [],
                "upiIds": [],
                "phones": [],
                "ifscCodes": [],
                "bankAccounts": [],
                "urls": [],
            },
            "explanations": [],
            "recommendedActions": ["Paste or record a conversation transcript to begin risk screening."],
        }

    detected_patterns: list[dict[str, Any]] = []
    raw_spans: list[dict[str, Any]] = []
    category_scores: dict[str, int] = {
        "urgency": 0,
        "financial": 0,
        "threats": 0,
        "emotional": 0,
        "secrecy": 0,
        "credential": 0,
        "impersonation": 0,
        "beneficiary": 0,
    }

    raw_score = 0
    for rule in PATTERN_RULES:
        matched_keywords: list[str] = []
        for phrase in rule["phrases"]:
            hits = _find_phrase_spans(clean_text, phrase)
            if hits:
                matched_keywords.append(phrase)
                for start, end, matched_text in hits:
                    raw_spans.append({
                        "start": start,
                        "end": end,
                        "text": matched_text,
                        "code": rule["code"],
                        "label": rule["label"],
                        "category": rule["category"],
                        "weight": rule["weight"],
                    })

        if matched_keywords:
            unique_hits = len(matched_keywords)
            contribution = min(rule["weight"] + (unique_hits - 1) * 5, rule["weight"] + 16)
            cat_pct = min(100, int(round((contribution / (rule["weight"] + 16)) * 68 + 30)))
            category_scores[rule["category"]] = cat_pct
            raw_score += contribution
            severity = "High" if contribution >= 25 else "Medium" if contribution >= 18 else "Low"
            detected_patterns.append({
                "code": rule["code"],
                "label": rule["label"],
                "category": rule["category"],
                "severity": severity,
                "scoreContribution": contribution,
                "matchedPhrases": matched_keywords[:8],
                "matchCount": unique_hits,
                "description": rule["description"],
            })

    entities = extract_entities(clean_text)

    if entities["amounts"]:
        raw_score += 7
    if entities["upiIds"]:
        raw_score += 9
    if entities["bankAccounts"]:
        raw_score += 7
    if entities["urls"]:
        raw_score += 8

    codes = {p["code"] for p in detected_patterns}
    # Classic extortion / digital-arrest / bank-impersonation / customs-parcel combo boosts:
    if "THREATS_AND_COERCION" in codes and "MONEY_TRANSFER_REQUEST" in codes:
        raw_score += 24
    if "SECRECY_ISOLATION" in codes and "MONEY_TRANSFER_REQUEST" in codes:
        raw_score += 18
    if "THREATS_AND_COERCION" in codes and "SECRECY_ISOLATION" in codes:
        raw_score += 16
    if "FAMILY_OR_EXEC_IMPERSONATION" in codes and "SECRECY_ISOLATION" in codes:
        raw_score += 12
    if "THREATS_AND_COERCION" in codes and entities["amounts"]:
        raw_score += 12

    # Compound manipulation multiplier when multiple coercive tactics appear together
    combo_signals = len(
        codes.intersection({
            "URGENCY_PRESSURE",
            "MONEY_TRANSFER_REQUEST",
            "THREATS_AND_COERCION",
            "EMOTIONAL_MANIPULATION",
            "SECRECY_ISOLATION",
            "CREDENTIAL_OR_OTP_THEFT",
            "NEW_BENEFICIARY_EXCUSE",
        })
    )
    if combo_signals >= 4:
        raw_score += 18
    elif combo_signals >= 3:
        raw_score += 11
    elif combo_signals == 2:
        raw_score += 5

    # Normalizing score to 0..99 (with graceful low baseline)
    risk_score = int(min(99, max(0, round(raw_score * 0.78 if raw_score > 65 else raw_score))))
    if combo_signals >= 4 and risk_score < 84:
        risk_score = min(99, max(risk_score, 84))

    if risk_score >= 75:
        risk_level = "Critical"
        verdict = "High-Confidence Social Engineering / Scam Pattern"
    elif risk_score >= 50:
        risk_level = "High"
        verdict = "Strong Suspicious Manipulation Signals Detected"
    elif risk_score >= 25:
        risk_level = "Elevated"
        verdict = "Caution Advised — Verify Caller Independently"
    else:
        risk_level = "Low"
        verdict = "No Major Coercion or Scam Phrases Detected"

    detected_patterns.sort(key=lambda p: p["scoreContribution"], reverse=True)
    highlighted_spans = _merge_spans(raw_spans)

    explanations = [
        f"{p['label']}: matched {', '.join(repr(k) for k in p['matchedPhrases'][:4])}"
        for p in detected_patterns
    ]
    if entities["upiIds"]:
        explanations.append(f"Extracted UPI handle(s): {', '.join(entities['upiIds'])}")
    if entities["amounts"]:
        explanations.append(f"Extracted monetary figure(s): {', '.join(entities['amounts'])}")
    if entities["bankAccounts"]:
        explanations.append(f"Extracted bank account reference(s): {', '.join(entities['bankAccounts'])}")
    if entities["urls"]:
        explanations.append(f"Extracted external link(s): {', '.join(entities['urls'])}")
    if combo_signals >= 3:
        explanations.append(
            f"Compound escalation triggered: {combo_signals} distinct coercion tactics co-occur."
        )

    recommended_actions: list[str] = []
    if risk_score >= 75:
        recommended_actions = [
            "STOP immediately — do not send money, scan QR codes, or share OTP/PIN.",
            "Disconnect the call and verify via an independently stored phone number.",
            "Run a Pre-Payment Risk Assessment with the extracted UPI/phone/account.",
            "Preserve the transcript/audio in Evidence Vault and file on 1930 / cybercrime.gov.in if impacted.",
        ]
    elif risk_score >= 50:
        recommended_actions = [
            "Pause any requested transfer until out-of-band callback verification succeeds.",
            "Cross-check extracted beneficiary identifiers against the Cyber Cell watchlist.",
            "Do not install remote-access apps (AnyDesk / TeamViewer) under caller pressure.",
        ]
    elif risk_score >= 25:
        recommended_actions = [
            "Confirm caller identity on a second trusted channel before acting.",
            "Verify beneficiary bank/UPI details match prior approved records.",
        ]
    else:
        recommended_actions = [
            "Standard vigilance applies. Never disclose OTP, UPI PIN, or passwords.",
        ]

    # Build deterministic sentence-level semantic breakdown (fallback when Gemini key unavailable)
    semantic_analysis = build_heuristic_semantic_analysis(
        clean_text, risk_score, risk_level, detected_patterns, entities
    )

    return {
        "riskScore": risk_score,
        "riskLevel": risk_level,
        "verdict": verdict,
        "categoryScores": category_scores,
        "detectedPatterns": detected_patterns,
        "highlightedSpans": highlighted_spans,
        "modusOperandiTags": sorted(codes),
        "extractedEntities": entities,
        "explanations": explanations,
        "recommendedActions": recommended_actions,
        "semanticAnalysis": semantic_analysis,
    }


def build_heuristic_semantic_analysis(
    text: str,
    risk_score: int,
    risk_level: str,
    detected_patterns: list[dict[str, Any]],
    entities: dict[str, list[str]],
) -> dict[str, Any]:
    """Produce a structured sentence-by-sentence legitimacy check without an external LLM."""
    raw_sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?।])\s+|\n+|(?<=,)\s+(?=(?:deposit|send|pay|transfer|dont|don't|do not|i will free|otherwise|immediately))", text, flags=re.IGNORECASE)
        if s.strip()
    ]
    if not raw_sentences:
        raw_sentences = [text.strip()] if text.strip() else []

    suspicious_sentences: list[dict[str, str]] = []
    for sent in raw_sentences:
        reasons: list[str] = []
        sent_low = sent.lower()
        for rule in PATTERN_RULES:
            hits = [p for p in rule["phrases"] if _find_phrase_spans(sent, p)]
            if hits:
                reasons.append(f"{rule['label']} ({', '.join(hits[:2])})")
        if not reasons and re.search(r"\b(illegal|extort|bribe|free u|free you|private conversation|dont tell|deposit\s+[\d,]+)\b", sent_low):
            reasons.append("Potential coercive, secretive, or payment-pressure phrasing")
        if reasons:
            suspicious_sentences.append({
                "sentence": sent[:220],
                "reason": " · ".join(reasons[:2]),
                "severity": "High" if len(reasons) >= 2 else "Medium",
            })

    codes = {p["code"] for p in detected_patterns}
    if "THREATS_AND_COERCION" in codes and "MONEY_TRANSFER_REQUEST" in codes:
        intent = "Authority / Bank Impersonation & Extortion Scam"
    elif "CREDENTIAL_OR_OTP_THEFT" in codes:
        intent = "Credential / OTP / Remote-Access Takeover Scam"
    elif "EMOTIONAL_MANIPULATION" in codes and "MONEY_TRANSFER_REQUEST" in codes:
        intent = "Family Emergency / Emotional Manipulation Scam"
    elif "SECRECY_ISOLATION" in codes and "MONEY_TRANSFER_REQUEST" in codes:
        intent = "Secretive Payment Coercion Attempt"
    elif detected_patterns:
        intent = detected_patterns[0]["label"]
    else:
        intent = "Routine / Informational Message"

    if risk_score >= 65:
        legitimacy = "FRAUDULENT"
        reasoning = (
            f"Message combines {len(detected_patterns)} fraud indicator(s)"
            + (f" and {len(entities['amounts'])} monetary demand(s)" if entities["amounts"] else "")
            + " matching known social-engineering or extortion intent. Do not comply or send funds."
        )
    elif risk_score >= 30:
        legitimacy = "SUSPICIOUS"
        reasoning = (
            "Contains caution signals such as payment, secrecy, or identity claims that require independent verification before acting."
        )
    else:
        legitimacy = "LEGITIMATE"
        reasoning = (
            "No coercive threat, secrecy pressure, or unverified payment-extortion intent was detected in the sentence structure."
        )

    return {
        "engine": "heuristic-sentence-nlp",
        "legitimacy": legitimacy,
        "semanticScore": risk_score,
        "intent": intent,
        "reasoning": reasoning,
        "suspiciousSentences": suspicious_sentences[:5],
        "redFlags": [p["label"] for p in detected_patterns[:5]],
    }


def _tokenize_with_bigrams(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())
    words = [w for w in cleaned.split() if len(w) >= 3 and w not in STOP_WORDS]
    tokens = list(words)
    for idx in range(len(words) - 1):
        tokens.append(f"{words[idx]}_{words[idx + 1]}")
    return tokens


def compute_script_similarity(text_a: str, text_b: str) -> float:
    """Blended Jaccard + Cosine n-gram similarity (0.0 .. 1.0) between two transcripts."""
    tokens_a = _tokenize_with_bigrams(text_a)
    tokens_b = _tokenize_with_bigrams(text_b)
    if not tokens_a or not tokens_b:
        return 0.0

    set_a = set(tokens_a)
    set_b = set(tokens_b)
    union = len(set_a | set_b)
    jaccard = (len(set_a & set_b) / union) if union else 0.0

    freq_a = Counter(tokens_a)
    freq_b = Counter(tokens_b)
    shared = set(freq_a) & set(freq_b)
    dot = sum(freq_a[t] * freq_b[t] for t in shared)
    mag_a = math.sqrt(sum(v * v for v in freq_a.values()))
    mag_b = math.sqrt(sum(v * v for v in freq_b.values()))
    cosine = (dot / (mag_a * mag_b)) if (mag_a and mag_b) else 0.0

    return round(min(1.0, jaccard * 0.45 + cosine * 0.55), 4)
