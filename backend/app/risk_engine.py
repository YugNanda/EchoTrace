"""Pre-payment transaction risk scoring engine."""

from __future__ import annotations

import re
from typing import Any

from app.config import RISK_BLOCK_THRESHOLD, RISK_HOLD_THRESHOLD, RISK_WARN_THRESHOLD

INDICATOR_WEIGHTS: dict[str, tuple[str, int]] = {
    "secrecy": ("Asked to keep the request confidential", 18),
    "new-bank": ("Requested transfer to a new/unseen account", 22),
    "otp": ("Requested OTP, PIN, or remote-access app", 28),
    "emotional": ("Used fear, distress, or threat of penalty", 16),
    "no-video": ("Refused callback on a known number", 20),
    "odd-voice": ("Unusual cadence, echo, or clipped pauses", 15),
}


def normalize_phone(value: str | None) -> str | None:
    if not value:
        return None
    digits = re.sub(r"\D", "", value)
    if len(digits) < 6:
        return None
    return digits[-10:] if len(digits) >= 10 else digits


def normalize_upi(value: str | None) -> str | None:
    if not value:
        return None
    clean = value.strip().lower()
    return clean if "@" in clean else None


def normalize_bank(value: str | None) -> str | None:
    if not value:
        return None
    digits = re.sub(r"\s+", "", value.strip())
    return digits if len(digits) >= 6 else None


def assess_transaction_risk(
    *,
    amount_inr: float,
    recipient: str,
    relationship: str,
    urgency: str,
    verified_out_of_band: bool,
    selected_flags: list[str],
    conversation_risk_score: int | None = None,
    payee_phone: str | None = None,
    payee_upi_id: str | None = None,
    payee_bank_account: str | None = None,
    watchlist_entries: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute an explainable 0..100 pre-payment risk score and decision."""
    warning_signals: list[str] = []
    breakdown = {
        "amountExposure": 0,
        "relationshipRisk": 0,
        "urgencyPressure": 0,
        "coercionIndicators": 0,
        "conversationNlp": 0,
        "watchlistMatch": 0,
        "verificationAdjustment": 0,
    }

    amt = max(0.0, float(amount_inr or 0.0))
    if amt >= 500000:
        breakdown["amountExposure"] = 22
        warning_signals.append(f"High financial exposure (₹{amt:,.0f} ≥ ₹5,00,000)")
    elif amt >= 100000:
        breakdown["amountExposure"] = 14
        warning_signals.append(f"Elevated transaction amount (₹{amt:,.0f} ≥ ₹1,00,000)")
    elif amt >= 25000:
        breakdown["amountExposure"] = 7

    rel_lower = (relationship or "").lower()
    if "unknown" in rel_lower:
        breakdown["relationshipRisk"] = 20
        warning_signals.append("Recipient has no verified relationship history")
    elif "new vendor" in rel_lower:
        breakdown["relationshipRisk"] = 12
        warning_signals.append("New vendor relationship elevates payment rerouting risk")
    elif "known" in rel_lower:
        breakdown["relationshipRisk"] = 4

    urg_lower = (urgency or "").lower()
    if "immediate" in urg_lower:
        breakdown["urgencyPressure"] = 18
        warning_signals.append("Extreme time pressure applied before transfer")
    elif "same day" in urg_lower:
        breakdown["urgencyPressure"] = 9
        warning_signals.append("Same-day cutoff pressure reported")

    flag_pts = 0
    for fid in selected_flags or []:
        meta = INDICATOR_WEIGHTS.get(fid)
        if meta:
            label, weight = meta
            flag_pts += weight
            warning_signals.append(label)
    breakdown["coercionIndicators"] = min(40, flag_pts)

    if conversation_risk_score is not None and conversation_risk_score > 0:
        nlp_pts = int(round(min(100, max(0, conversation_risk_score)) * 0.32))
        breakdown["conversationNlp"] = nlp_pts
        if conversation_risk_score >= 60:
            warning_signals.append(
                f"Linked conversation NLP engine flagged high risk ({conversation_risk_score}/100)"
            )
        elif conversation_risk_score >= 30:
            warning_signals.append(
                f"Linked conversation NLP engine noted elevated cues ({conversation_risk_score}/100)"
            )

    # Watchlist lookup against known fraud indicators
    norm_phone = normalize_phone(payee_phone)
    norm_upi = normalize_upi(payee_upi_id)
    norm_bank = normalize_bank(payee_bank_account)
    watchlist_hits: list[dict[str, Any]] = []

    for entry in watchlist_entries or []:
        if entry.get("status", "ACTIVE") != "ACTIVE":
            continue
        etype = entry.get("indicatorType", "")
        eval_raw = str(entry.get("indicatorValue", ""))
        matched = False
        if etype == "PHONE" and norm_phone and normalize_phone(eval_raw) == norm_phone:
            matched = True
        elif etype == "UPI_ID" and norm_upi and normalize_upi(eval_raw) == norm_upi:
            matched = True
        elif etype == "BANK_ACCOUNT" and norm_bank and normalize_bank(eval_raw) == norm_bank:
            matched = True
        if matched:
            watchlist_hits.append({
                "indicatorType": etype,
                "indicatorValue": eval_raw,
                "riskWeight": entry.get("riskWeight", 80),
                "reportCount": entry.get("reportCount", 1),
                "source": entry.get("source", "INCIDENT_REPORT"),
                "notes": entry.get("notes", ""),
            })
            warning_signals.append(
                f"WATCHLIST HIT: {etype} {eval_raw} linked to {entry.get('reportCount', 1)} reported case(s)"
            )

    if watchlist_hits:
        max_weight = max(int(h["riskWeight"]) for h in watchlist_hits)
        breakdown["watchlistMatch"] = min(48, int(round(max_weight * 0.52)))

    # Verification adjustment (never overrides a confirmed watchlist match)
    if verified_out_of_band and not watchlist_hits:
        breakdown["verificationAdjustment"] = -28
    elif verified_out_of_band and watchlist_hits:
        warning_signals.append("Callback verification does not override a confirmed watchlist hit")
    else:
        breakdown["verificationAdjustment"] = 10
        warning_signals.append("Out-of-band identity verification not completed")

    raw_total = sum(breakdown.values())
    score = int(min(99, max(2, raw_total)))

    if score >= RISK_BLOCK_THRESHOLD:
        level = "Critical"
        decision = "BLOCK"
        action_heading = "Stop and Block — Do Not Transfer"
        action_tone = "critical"
        recommended_steps = [
            "Pause the transaction immediately — do not rush payment release.",
            "Hang up and call the recipient back using an independently saved phone number.",
            "Require dual authorization before any payment to a new beneficiary.",
            "Preserve call recording/transcript in Evidence Vault and call 1930 if funds moved.",
        ]
    elif score >= RISK_HOLD_THRESHOLD:
        level = "High"
        decision = "HOLD"
        action_heading = "Hold and Verify Out-of-Band"
        action_tone = "warning"
        recommended_steps = [
            "Impose a 15-minute cooling-off pause before executing this payment.",
            "Confirm beneficiary account details through a separate trusted channel.",
            "Escalate why standard approval procedures were bypassed.",
        ]
    elif score >= RISK_WARN_THRESHOLD:
        level = "Elevated"
        decision = "WARN"
        action_heading = "Proceed with Caution"
        action_tone = "warning"
        recommended_steps = [
            "Double-check the beneficiary name, UPI VPA, and amount before approving.",
            "Log the verification confirmation reference for audit tracking.",
        ]
    else:
        level = "Low"
        decision = "ALLOW"
        action_heading = "Proceed with Standard Checks"
        action_tone = "success"
        recommended_steps = [
            "Continue standard bank confirmation before finalizing payment.",
        ]

    return {
        "score": score,
        "level": level,
        "decision": decision,
        "actionHeading": action_heading,
        "actionTone": action_tone,
        "recipient": recipient.strip() or "Unspecified",
        "amountInr": amt,
        "breakdown": breakdown,
        "watchlistHits": watchlist_hits,
        "warningSignals": warning_signals or ["No major social-engineering signals detected"],
        "recommendedSteps": recommended_steps,
    }
