import { getDb } from '../config/db.js';
import { env } from '../config/env.js';
import { normalizePhone, normalizeUpi } from '../utils/crypto.js';

export function classifyRisk(score) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  let riskLevel = 'LOW';
  let decision = 'ALLOW';

  if (s >= env.RISK_BLOCK_THRESHOLD) {
    riskLevel = 'CRITICAL';
    decision = 'BLOCK';
  } else if (s >= env.RISK_HOLD_THRESHOLD) {
    riskLevel = 'HIGH';
    decision = 'HOLD';
  } else if (s >= 35) {
    riskLevel = 'MEDIUM';
    decision = 'WARN';
  }

  return { score: s, riskLevel, decision };
}

export function combineVoiceAndTextRisk({
  cloneProbability = 0,
  manipulationScore = 0,
  familyVerified = false,
  mode = 'RECORDING',
}) {
  const voiceComponent = Math.round(cloneProbability * 100);
  const textComponent = Math.round(manipulationScore);

  let raw =
    mode === 'TRANSCRIPT_ONLY'
      ? textComponent * 0.78 + voiceComponent * 0.22
      : voiceComponent * 0.58 + textComponent * 0.42;

  // Family safe-word / OTP verification reduces impersonation risk significantly
  if (familyVerified) {
    raw = Math.max(0, raw - 28);
  }

  return classifyRisk(raw);
}

export function lookupWatchlist({ phone, upiId, bankAccount, audioSha256, speakerClusterId }) {
  const db = getDb();
  const checks = [];

  const normPhone = normalizePhone(phone);
  const normUpi = normalizeUpi(upiId);
  const normBank = bankAccount ? String(bankAccount).trim() : null;

  if (normPhone) checks.push(['PHONE', normPhone]);
  if (normUpi) checks.push(['UPI_ID', normUpi]);
  if (normBank) checks.push(['BANK_ACCOUNT', normBank]);
  if (audioSha256) checks.push(['AUDIO_SHA256', audioSha256]);
  if (speakerClusterId) checks.push(['SPEAKER_CLUSTER', speakerClusterId]);

  const stmt = db.prepare(
    `SELECT * FROM fraud_watchlist
     WHERE indicator_type = ? AND indicator_value = ? AND status = 'ACTIVE'`
  );

  const hits = [];
  for (const [type, value] of checks) {
    const row = stmt.get(type, value);
    if (row) {
      hits.push({
        type: row.indicator_type,
        value: row.indicator_value,
        riskWeight: row.risk_weight,
        reportCount: row.report_count,
        source: row.source,
        notes: row.notes,
        lastSeenAt: row.last_seen_at,
      });
    }
  }
  return hits;
}

export function assessPrePaymentRisk({
  user,
  session = null,
  payeePhone = null,
  payeeUpiId = null,
  payeeBankAccount = null,
  amountInr,
  isNewPayee = true,
  callerClaimedUrgency = false,
}) {
  const reasons = [];
  const recommendedSteps = [];
  const breakdown = {
    voiceSpoofComponent: 0,
    conversationManipulationComponent: 0,
    watchlistComponent: 0,
    amountAnomalyComponent: 0,
    newPayeeAndUrgencyComponent: 0,
    familyVerificationAdjustment: 0,
  };

  // 1) Voice clone score from active/linked call session
  if (session) {
    const voicePts = Math.round((Number(session.clone_probability) || 0) * 35);
    const manipPts = Math.round(((Number(session.manipulation_score) || 0) / 100) * 25);
    breakdown.voiceSpoofComponent = voicePts;
    breakdown.conversationManipulationComponent = manipPts;

    if (session.clone_probability >= 0.6) {
      reasons.push(`AI voice analysis flagged high cloning probability (${Math.round(session.clone_probability * 100)}%).`);
    }
    if (session.manipulation_score >= 40) {
      reasons.push(`Suspicious conversation manipulation score (${Math.round(session.manipulation_score)}/100).`);
    }
  }

  // 2) Cyber Cell Watchlist reputation check (repeat mule UPI / phone / bank / audio)
  const watchlistHits = lookupWatchlist({
    phone: payeePhone || session?.caller_phone,
    upiId: payeeUpiId,
    bankAccount: payeeBankAccount,
    audioSha256: session?.audio_sha256,
    speakerClusterId: session?.speaker_cluster_id,
  });

  if (watchlistHits.length > 0) {
    const maxWeight = Math.max(...watchlistHits.map((h) => Number(h.riskWeight) || 70));
    breakdown.watchlistComponent = Math.min(45, Math.round(maxWeight * 0.55));
    for (const hit of watchlistHits) {
      reasons.push(
        `FLAGGED ${hit.type} (${hit.value}) appears in ${hit.reportCount} prior fraud report(s).`
      );
    }
  }

  // 3) Amount anomaly vs user's safe daily limit
  const safeLimit = Number(user?.daily_safe_limit_inr) || 10000;
  if (amountInr >= safeLimit * 3) {
    breakdown.amountAnomalyComponent = 16;
    reasons.push(`Amount ₹${amountInr.toLocaleString('en-IN')} is 3x+ above your safe limit (₹${safeLimit.toLocaleString('en-IN')}).`);
  } else if (amountInr >= safeLimit) {
    breakdown.amountAnomalyComponent = 10;
    reasons.push(`Amount ₹${amountInr.toLocaleString('en-IN')} exceeds your configured safe limit (₹${safeLimit.toLocaleString('en-IN')}).`);
  }

  // 4) New payee + urgency pressure
  if (isNewPayee) {
    breakdown.newPayeeAndUrgencyComponent += 8;
    reasons.push('Recipient is a new/unverified payee.');
  }
  if (callerClaimedUrgency) {
    breakdown.newPayeeAndUrgencyComponent += 10;
    reasons.push('Urgent payment pressure reported during call.');
  }

  // 5) Family verification trust discount (does NOT override confirmed watchlist hit!)
  if (session?.family_verified && watchlistHits.length === 0) {
    breakdown.familyVerificationAdjustment = -22;
    reasons.push('Caller passed family identity verification challenge.');
  } else if (session && !session.family_verified && session.claimed_identity) {
    reasons.push('Claimed family identity has NOT been verified via safe word or callback OTP.');
  }

  const rawScore =
    breakdown.voiceSpoofComponent +
    breakdown.conversationManipulationComponent +
    breakdown.watchlistComponent +
    breakdown.amountAnomalyComponent +
    breakdown.newPayeeAndUrgencyComponent +
    breakdown.familyVerificationAdjustment;

  const { score, riskLevel, decision } = classifyRisk(rawScore);

  if (decision === 'BLOCK') {
    recommendedSteps.push('STOP: Do NOT transfer money right now.');
    recommendedSteps.push('Hang up and call the real family member directly on their saved number.');
    recommendedSteps.push('Preserve call recording/UPI details as evidence and report to 1930 / cybercrime.gov.in.');
  } else if (decision === 'HOLD') {
    recommendedSteps.push('Pause this payment for at least 15 minutes (cooling-off period).');
    recommendedSteps.push('Trigger Family Identity Verification (safe word or out-of-band callback OTP).');
    recommendedSteps.push('Double-check the UPI beneficiary name before approving.');
  } else if (decision === 'WARN') {
    recommendedSteps.push('Confirm recipient identity through a separate phone call before paying.');
    recommendedSteps.push('Never share OTP, UPI PIN, or install screen-sharing apps.');
  } else {
    recommendedSteps.push('No major voice fraud signals detected. Standard payment vigilance still applies.');
  }

  return {
    riskScore: score,
    riskLevel,
    decision,
    scoreBreakdown: breakdown,
    reasons,
    recommendedSteps,
    watchlistHits,
  };
}
