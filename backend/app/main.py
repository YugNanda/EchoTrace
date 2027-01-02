"""EchoTrace Risk Intelligence FastAPI application."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

from app.config import CORS_ORIGINS, MAX_UPLOAD_BYTES
from app.db import DataRepository, create_repository, display_timestamp, utc_now_iso
from app.evidence_service import (
    build_incident_report_html,
    build_incident_report_json,
    resolve_evidence_path,
    save_evidence_file,
    sha256_text,
)
from app.graph_engine import build_correlation_graph
from app.nlp_engine import CONVERSATION_PRESETS, analyze_conversation
from app.risk_engine import assess_transaction_risk, normalize_bank, normalize_phone, normalize_upi
from app.schemas import (
    ConversationAnalyzeRequest,
    EvidenceCreateRequest,
    IncidentCreateRequest,
    IncidentUpdateRequest,
    RiskAssessRequest,
    WatchlistCreateRequest,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")
logger = logging.getLogger("echotrace.api")

app = FastAPI(
    title="EchoTrace Risk Intelligence API",
    version="1.0.0",
    description=(
        "Voice-fraud conversation pattern detection (NLP), pre-payment transaction risk scoring, "
        "SHA-256 evidence vault, incident dossier generation, and NetworkX Cyber Cell correlation engine."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lazily replaceable repository (convenient for isolated automated tests)
repo: DataRepository = create_repository()


def get_repo() -> DataRepository:
    return repo


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled API error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error while processing request."},
    )


def _priority_for_amount_and_risk(amount_inr: float, nlp_score: int) -> str:
    if amount_inr >= 300000 or nlp_score >= 80:
        return "Critical"
    if amount_inr >= 50000 or nlp_score >= 45:
        return "High"
    return "Medium"


def _sort_key_now() -> int:
    return int(datetime.now().strftime("%Y%m%d%H%M"))


# ---------------------------------------------------------------------------
# Health & Overview
# ---------------------------------------------------------------------------

@app.get("/api/health", tags=["System"])
def health_check() -> dict[str, Any]:
    r = get_repo()
    return {
        "status": "ok",
        "service": "EchoTrace Risk Intelligence API",
        "version": "1.0.0",
        "storageMode": r.storage_mode,
        "database": r.db_name,
        "capabilities": [
            "conversation-nlp-engine",
            "pre-payment-risk-engine",
            "sha256-evidence-vault",
            "incident-dossier-generator",
            "networkx-fraud-ring-correlation",
        ],
        "counts": {
            "incidents": len(r.list_all("incidents")),
            "evidence": len(r.list_all("evidence")),
            "watchlist": len(r.list_all("watchlist")),
            "conversations": len(r.list_all("conversations")),
            "assessments": len(r.list_all("assessments")),
        },
        "timestamp": utc_now_iso(),
    }


@app.get("/api/overview", tags=["System"])
def get_overview() -> dict[str, Any]:
    r = get_repo()
    incidents = r.list_all("incidents")
    evidence = r.list_all("evidence")
    conversations = r.list_all("conversations")
    assessments = r.list_all("assessments")
    watchlist = r.list_all("watchlist")

    graph = build_correlation_graph(incidents)
    flagged_convs = sum(1 for c in conversations if c.get("analysis", {}).get("riskScore", 0) >= 50)
    blocked_value = sum(
        float(a.get("amountInr", 0)) for a in assessments if a.get("decision") in ("BLOCK", "HOLD")
    )
    total_incident_value = sum(float(i.get("amountINR", 0)) for i in incidents)
    critical_cases = sum(1 for i in incidents if i.get("priority") == "Critical")

    # Category counts for threat distribution chart
    cat_map: dict[str, int] = {
        "Executive Voice Cloning": 0,
        "Family Emergency Impersonation": 0,
        "Bank / KYC Impersonation": 0,
        "Vendor Payment Reroute": 0,
    }
    for inc in incidents:
        cat = inc.get("category", "")
        if cat in cat_map:
            cat_map[cat] += 1

    threat_distribution = [
        {"category": "Executive Clone", "count": cat_map["Executive Voice Cloning"], "severity": "critical"},
        {"category": "Family Emergency", "count": cat_map["Family Emergency Impersonation"], "severity": "critical"},
        {"category": "Bank / KYC", "count": cat_map["Bank / KYC Impersonation"], "severity": "warning"},
        {"category": "Vendor Reroute", "count": cat_map["Vendor Payment Reroute"], "severity": "cyan"},
    ]

    # Build alerts from latest critical items
    alerts: list[dict[str, str]] = []
    for inc in sorted(incidents, key=lambda x: x.get("createdAt", ""), reverse=True)[:3]:
        alerts.append({
            "id": f"al-{inc['id']}",
            "title": f"{inc.get('priority', 'High')} incident: {inc.get('category', '')}",
            "detail": f"{inc['id']} · ₹{int(inc.get('amountINR', 0)):,} ({inc.get('status', '')})",
            "time": inc.get("incidentDate", ""),
            "severity": "critical" if inc.get("priority") == "Critical" else "warning",
            "module": "Cyber Cell",
        })

    # Format currency compactly
    protected_lakhs = blocked_value / 100000.0
    protected_display = f"₹{protected_lakhs:.1f}L" if protected_lakhs >= 1 else f"₹{int(blocked_value):,}"

    return {
        "storageMode": r.storage_mode,
        "kpis": [
            {
                "id": "total-analyses",
                "label": "Reported Incidents",
                "value": str(len(incidents)),
                "change": f"{critical_cases} critical",
                "trend": "up",
                "period": f"{len(evidence)} evidence items preserved",
                "info": "Total structured fraud dossiers stored in the active EchoTrace backend repository.",
            },
            {
                "id": "threats-detected",
                "label": "Fraud Rings (NetworkX)",
                "value": str(graph["stats"]["fraudRingsDetected"]),
                "change": f"{graph['stats']['strongLinks']} strong links",
                "trend": "up",
                "period": f"{len(watchlist)} watchlist indicators",
                "info": "Connected-component fraud rings automatically detected from shared phones, UPIs, bank accounts, and scam script overlap.",
            },
            {
                "id": "high-risk",
                "label": "High-Risk Transcripts",
                "value": str(flagged_convs),
                "change": f"{len(conversations)} scanned",
                "trend": "up",
                "period": "NLP score ≥ 50/100",
                "info": "Analyzed conversations exhibiting urgency, threats, secrecy, or emotional manipulation cues.",
            },
            {
                "id": "protected-tx",
                "label": "Blocked / Held Value",
                "value": protected_display,
                "change": f"{len(assessments)} checks",
                "trend": "up",
                "period": f"₹{total_incident_value / 100000.0:.1f}L reported exposure",
                "info": "Total transaction value flagged HOLD or BLOCK by the pre-payment risk engine.",
            },
        ],
        "threatDistribution": threat_distribution,
        "recentAlerts": alerts,
        "graphStats": graph["stats"],
    }


# ---------------------------------------------------------------------------
# Conversation Risk Engine (NLP)
# ---------------------------------------------------------------------------

@app.get("/api/conversation/presets", tags=["Conversation Risk Engine"])
def get_conversation_presets() -> dict[str, Any]:
    return {"presets": CONVERSATION_PRESETS}


async def _analyze_semantics_with_gemini(transcript: str) -> dict[str, Any] | None:
    """Use Gemini 2.5 Flash to understand the true semantic meaning & intent of sentences
    in English, Hinglish, Hindi, Bengali, Tamil, or Punjabi — catching typos, paraphrasing,
    extortion, bank impersonation, and genuinely legitimate messages."""
    import json
    import os
    import httpx

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not gemini_key or not transcript.strip():
        return None

    system_prompt = (
        "You are an expert Indian cybersecurity & voice-fraud NLP analyst. "
        "Analyze the MEANING, INTENT, and LEGITIMACY of the message/transcript below, "
        "even if it has spelling mistakes, shorthand ('ur', 'wth', 'dont', 'u'), Hinglish, "
        "Hindi, Bengali, Tamil, or Punjabi. "
        "Distinguish carefully between REAL fraud/extortion/impersonation/secrecy scams "
        "(e.g., fake bank/police/CBI claims, accusations of illegal money/parcels, asking to deposit "
        "to a personal UPI ID to 'free' someone, demanding secrecy/'private conversation', OTP/PIN requests, "
        "family emergency money pleas) vs genuinely LEGITIMATE routine conversations "
        "(normal greetings, scheduled invoice checks, harmless reminders). "
        "Return ONLY valid JSON matching this exact schema:\n"
        "{\n"
        '  "semanticScore": <integer 0 to 99>,\n'
        '  "legitimacy": "<FRAUDULENT | SUSPICIOUS | LEGITIMATE>",\n'
        '  "intent": "<short 3-7 word intent label>",\n'
        '  "reasoning": "<clear 1-2 sentence explanation of why this message is fraud, suspicious, or legitimate>",\n'
        '  "suspiciousSentences": [\n'
        '    {"sentence": "<exact phrase/clause>", "reason": "<why it is risky>", "severity": "<High | Medium>"}\n'
        "  ],\n"
        '  "redFlags": ["<concise red flag>"],\n'
        '  "recommendedAction": "<1 clear action sentence>"\n'
        "}"
    )

    payload = {
        "contents": [
            {
                "parts": [
                    {"text": f"{system_prompt}\n\nMESSAGE TO ANALYZE:\n\"\"\"\n{transcript.strip()[:3000]}\n\"\"\""}
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}",
                json=payload,
            )
        if resp.status_code != 200:
            logger.warning("Gemini semantic NLP returned HTTP %s", resp.status_code)
            return None

        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            return None
        parts = (candidates[0].get("content") or {}).get("parts") or []
        raw_json = "".join(p.get("text", "") for p in parts).strip()
        parsed = json.loads(raw_json)
        if not isinstance(parsed, dict):
            return None

        score = int(max(0, min(99, int(parsed.get("semanticScore", 0)))))
        legit = str(parsed.get("legitimacy", "SUSPICIOUS")).upper()
        if legit not in ("FRAUDULENT", "SUSPICIOUS", "LEGITIMATE"):
            legit = "FRAUDULENT" if score >= 65 else "SUSPICIOUS" if score >= 30 else "LEGITIMATE"

        return {
            "engine": "gemini-2.5-flash",
            "legitimacy": legit,
            "semanticScore": score,
            "intent": str(parsed.get("intent", "Conversation Intent Check"))[:120],
            "reasoning": str(parsed.get("reasoning", "")).strip()[:500],
            "suspiciousSentences": [
                {
                    "sentence": str(item.get("sentence", ""))[:240],
                    "reason": str(item.get("reason", ""))[:220],
                    "severity": "High" if str(item.get("severity", "Medium")).lower() == "high" else "Medium",
                }
                for item in (parsed.get("suspiciousSentences") or [])[:6]
                if isinstance(item, dict) and item.get("sentence")
            ],
            "redFlags": [str(f)[:100] for f in (parsed.get("redFlags") or [])[:6]],
            "recommendedAction": str(parsed.get("recommendedAction", "")).strip()[:240],
        }
    except Exception as exc:
        logger.warning("Gemini semantic NLP failed: %s", exc)
        return None


@app.post("/api/conversation/analyze", tags=["Conversation Risk Engine"])
async def analyze_conversation_endpoint(body: ConversationAnalyzeRequest) -> dict[str, Any]:
    analysis = analyze_conversation(body.transcript)
    semantic = await _analyze_semantics_with_gemini(body.transcript)

    if semantic is not None:
        analysis["semanticAnalysis"] = semantic
        # Fuse deterministic rule score + Gemini semantic meaning score:
        # Never let a paraphrased scam slip past the rules with a low score!
        rule_score = int(analysis.get("riskScore", 0))
        sem_score = int(semantic["semanticScore"])
        if sem_score >= 55 or semantic["legitimacy"] == "FRAUDULENT":
            fused_score = max(rule_score, sem_score)
        elif semantic["legitimacy"] == "LEGITIMATE" and rule_score < 45:
            fused_score = min(rule_score, max(sem_score, int(round((rule_score + sem_score) / 2))))
        else:
            fused_score = max(rule_score, sem_score)

        analysis["riskScore"] = int(max(0, min(99, fused_score)))
        if analysis["riskScore"] >= 75:
            analysis["riskLevel"] = "Critical"
            analysis["verdict"] = f"Fraudulent — {semantic['intent']}"
        elif analysis["riskScore"] >= 50:
            analysis["riskLevel"] = "High"
            analysis["verdict"] = f"High Fraud Risk — {semantic['intent']}"
        elif analysis["riskScore"] >= 25:
            analysis["riskLevel"] = "Elevated"
            analysis["verdict"] = f"Suspicious — {semantic['intent']}"
        else:
            analysis["riskLevel"] = "Low"
            analysis["verdict"] = f"Likely Legitimate — {semantic['intent']}"

        if semantic.get("reasoning"):
            analysis["explanations"] = [semantic["reasoning"], *analysis.get("explanations", [])]
        if semantic.get("recommendedAction"):
            analysis["recommendedActions"] = [
                semantic["recommendedAction"],
                *[a for a in analysis.get("recommendedActions", []) if a != semantic["recommendedAction"]],
            ][:4]

    record: dict[str, Any] = {
        "id": f"CONV-{datetime.now().strftime('%Y')}-{uuid.uuid4().hex[:5].upper()}",
        "callerLabel": body.callerLabel.strip() or "Unknown Caller",
        "channel": body.channel.strip() or "Inbound Call",
        "transcript": body.transcript.strip(),
        "createdAt": utc_now_iso(),
        "displayTime": display_timestamp(),
        "analysis": analysis,
    }
    if body.persist:
        get_repo().insert("conversations", record)
    return record


@app.get("/api/conversation/history", tags=["Conversation Risk Engine"])
def get_conversation_history(limit: int = Query(default=20, ge=1, le=100)) -> dict[str, Any]:
    items = get_repo().list_all("conversations")
    items.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": items[:limit], "total": len(items)}


# ---------------------------------------------------------------------------
# Pre-Payment Transaction Risk Engine
# ---------------------------------------------------------------------------

@app.post("/api/risk/assess", tags=["Pre-Payment Risk"])
def assess_risk_endpoint(body: RiskAssessRequest) -> dict[str, Any]:
    r = get_repo()
    watchlist = r.list_all("watchlist")
    result = assess_transaction_risk(
        amount_inr=body.amountINR,
        recipient=body.recipient,
        relationship=body.relationship,
        urgency=body.urgency,
        verified_out_of_band=body.verifiedOutOfBand,
        selected_flags=body.selectedFlags,
        conversation_risk_score=body.conversationRiskScore,
        payee_phone=body.payeePhone,
        payee_upi_id=body.payeeUpiId,
        payee_bank_account=body.payeeBankAccount,
        watchlist_entries=watchlist,
    )
    history_entry = {
        "id": f"TXA-{datetime.now().strftime('%Y')}-{uuid.uuid4().hex[:5].upper()}",
        "createdAt": utc_now_iso(),
        "displayTime": display_timestamp(),
        "recipient": result["recipient"],
        "amountInr": result["amountInr"],
        "payeeUpiId": normalize_upi(body.payeeUpiId),
        "payeePhone": normalize_phone(body.payeePhone),
        "score": result["score"],
        "level": result["level"],
        "decision": result["decision"],
        "watchlistHitCount": len(result["watchlistHits"]),
    }
    r.insert("assessments", history_entry)
    return {**result, "assessmentId": history_entry["id"], "displayTime": history_entry["displayTime"]}


@app.get("/api/risk/history", tags=["Pre-Payment Risk"])
def get_risk_history(limit: int = Query(default=20, ge=1, le=100)) -> dict[str, Any]:
    items = get_repo().list_all("assessments")
    items.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": items[:limit], "total": len(items)}


# ---------------------------------------------------------------------------
# Evidence Vault
# ---------------------------------------------------------------------------

@app.get("/api/evidence", tags=["Evidence Vault"])
def list_evidence(
    status: str | None = Query(default=None),
    q: str | None = Query(default=None),
) -> dict[str, Any]:
    items = get_repo().list_all("evidence")
    if status and status != "All":
        items = [x for x in items if x.get("integrityStatus") == status]
    if q:
        needle = q.strip().lower()
        items = [
            x
            for x in items
            if needle in str(x.get("id", "")).lower()
            or needle in str(x.get("title", "")).lower()
            or needle in str(x.get("fileName", "")).lower()
            or needle in str(x.get("relatedIncidentId", "")).lower()
        ]
    items.sort(key=lambda x: int(x.get("uploadedSortKey", 0)), reverse=True)
    return {"items": items, "total": len(items)}


@app.post("/api/evidence", tags=["Evidence Vault"])
def create_evidence_metadata(body: EvidenceCreateRequest) -> dict[str, Any]:
    ev_id = f"EV-{datetime.now().strftime('%Y')}-{uuid.uuid4().hex[:4].upper()}"
    digest_source = f"{ev_id}:{body.fileName}:{body.title}:{body.notes}:{body.transcriptExcerpt}"
    doc = {
        "id": ev_id,
        "fileName": body.fileName.strip(),
        "title": body.title.strip(),
        "format": body.format.strip().upper() or "TXT",
        "duration": body.duration.strip() or "00:00",
        "sizeMB": round(float(body.sizeMB), 2),
        "sampleRate": body.sampleRate.strip() or "N/A",
        "uploadedAt": display_timestamp(),
        "uploadedSortKey": _sort_key_now(),
        "integrityStatus": body.integrityStatus,
        "relatedIncidentId": body.relatedIncidentId.strip() or "UNASSIGNED",
        "sha256": sha256_text(digest_source),
        "sourceChannel": body.sourceChannel.strip() or "Manual Entry",
        "notes": body.notes.strip(),
        "transcriptExcerpt": body.transcriptExcerpt.strip(),
        "hasFile": False,
        "storedFileName": None,
    }
    return get_repo().insert("evidence", doc)


@app.post("/api/evidence/upload", tags=["Evidence Vault"])
async def upload_evidence_file(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    relatedIncidentId: str = Form(default="UNASSIGNED"),
    sourceChannel: str = Form(default="Direct File Upload"),
    integrityStatus: str = Form(default="Warning"),
    notes: str = Form(default=""),
) -> dict[str, Any]:
    if integrityStatus not in ("Verified", "Warning", "Flagged"):
        integrityStatus = "Warning"

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 25 MB limit.")

    ev_id = f"EV-{datetime.now().strftime('%Y')}-{uuid.uuid4().hex[:4].upper()}"
    try:
        stored_name, file_hash, safe_orig = save_evidence_file(ev_id, file.filename or "evidence.bin", data)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ext = safe_orig.rsplit(".", 1)[-1].upper() if "." in safe_orig else "BIN"
    size_mb = round(max(0.01, len(data) / (1024 * 1024)), 2)

    doc = {
        "id": ev_id,
        "fileName": safe_orig,
        "title": title.strip() or safe_orig,
        "format": ext[:10],
        "duration": "—",
        "sizeMB": size_mb,
        "sampleRate": "Binary File",
        "uploadedAt": display_timestamp(),
        "uploadedSortKey": _sort_key_now(),
        "integrityStatus": integrityStatus,
        "relatedIncidentId": relatedIncidentId.strip() or "UNASSIGNED",
        "sha256": file_hash,
        "sourceChannel": sourceChannel.strip() or "Direct File Upload",
        "notes": notes.strip() or "Uploaded directly and sealed with SHA-256 digest.",
        "hasFile": True,
        "storedFileName": stored_name,
    }
    return get_repo().insert("evidence", doc)


@app.get("/api/evidence/{evidence_id}/download", tags=["Evidence Vault"])
def download_evidence(evidence_id: str):
    item = get_repo().get_by_id("evidence", evidence_id)
    if not item:
        raise HTTPException(status_code=404, detail="Evidence item not found.")

    if item.get("hasFile") and item.get("storedFileName"):
        path = resolve_evidence_path(item["storedFileName"])
        if path is not None:
            return FileResponse(path=path, filename=item["fileName"])

    # Fallback: export tamper-evident metadata certificate JSON
    return JSONResponse(
        content={
            "certificate": "EchoTrace Evidence Metadata Snapshot",
            "downloadedAt": utc_now_iso(),
            "evidence": item,
        },
        headers={"Content-Disposition": f'attachment; filename="{evidence_id}_manifest.json"'},
    )


@app.delete("/api/evidence/{evidence_id}", tags=["Evidence Vault"])
def delete_evidence(evidence_id: str) -> dict[str, Any]:
    r = get_repo()
    item = r.get_by_id("evidence", evidence_id)
    if not item:
        raise HTTPException(status_code=404, detail="Evidence item not found.")
    if item.get("storedFileName"):
        path = resolve_evidence_path(item["storedFileName"])
        if path is not None:
            path.unlink(missing_ok=True)
    r.delete("evidence", evidence_id)
    return {"ok": True, "deletedId": evidence_id}


# ---------------------------------------------------------------------------
# Incident Reports & Dossier Generation
# ---------------------------------------------------------------------------

def _enrich_incidents_with_clusters(incidents: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    graph = build_correlation_graph(incidents)
    case_to_cluster = graph["caseToCluster"]
    enriched = []
    for inc in incidents:
        enriched.append({**inc, "clusterId": case_to_cluster.get(inc["id"])})
    return enriched, graph


@app.get("/api/incidents", tags=["Incidents"])
def list_incidents(status: str | None = Query(default=None)) -> dict[str, Any]:
    raw_items = get_repo().list_all("incidents")
    enriched, _ = _enrich_incidents_with_clusters(raw_items)
    if status and status != "All":
        enriched = [x for x in enriched if x.get("status") == status]
    enriched.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"items": enriched, "total": len(enriched)}


@app.get("/api/incidents/{incident_id}", tags=["Incidents"])
def get_incident(incident_id: str) -> dict[str, Any]:
    all_inc = get_repo().list_all("incidents")
    enriched, graph = _enrich_incidents_with_clusters(all_inc)
    match = next((x for x in enriched if x["id"] == incident_id), None)
    if not match:
        raise HTTPException(status_code=404, detail="Incident not found.")
    related = [
        lnk
        for lnk in graph["similarPairs"]
        if lnk["incidentA"] == incident_id or lnk["incidentB"] == incident_id
    ]
    return {**match, "relatedLinks": related}


@app.post("/api/incidents", tags=["Incidents"])
def create_incident(body: IncidentCreateRequest) -> dict[str, Any]:
    r = get_repo()
    combined_text = f"{body.description} {body.transcriptSnapshot}".strip()
    nlp_result = analyze_conversation(combined_text) if combined_text else {"modusOperandiTags": [], "riskScore": 0}
    inc_id = f"INC-{datetime.now().strftime('%Y')}-{uuid.uuid4().hex[:4].upper()}"
    inc_date = body.incidentDate.strip() or datetime.now().strftime("%Y-%m-%d")
    priority = _priority_for_amount_and_risk(body.amountINR, nlp_result.get("riskScore", 0))

    doc: dict[str, Any] = {
        "id": inc_id,
        "victimName": body.victimName.strip() or "Account Holder",
        "phoneReported": body.phoneReported.strip() or "+91 9800000000",
        "suspectUpiId": normalize_upi(body.suspectUpiId),
        "suspectBankAccount": normalize_bank(body.suspectBankAccount),
        "impersonatedIdentity": body.impersonatedIdentity.strip() or "Unspecified",
        "amountINR": float(body.amountINR),
        "incidentDate": inc_date,
        "category": body.category,
        "maskedRegion": body.maskedRegion.strip() or "West Zone · MH",
        "description": body.description.strip() or "Incident dossier captured via EchoTrace platform.",
        "transcriptSnapshot": body.transcriptSnapshot.strip(),
        "evidenceIds": list(dict.fromkeys(body.evidenceIds)),
        "modusOperandiTags": nlp_result.get("modusOperandiTags", []),
        "status": body.status,
        "priority": priority,
        "timeline": [
            {"time": display_timestamp(), "note": f"Incident dossier created with status '{body.status}'."},
        ],
        "createdAt": utc_now_iso(),
    }

    r.insert("incidents", doc)
    watchlist_updates = r.upsert_watchlist_from_incident(doc)

    # Recompute NetworkX correlation immediately so caller sees fraud ring matches
    all_inc = r.list_all("incidents")
    _, graph = _enrich_incidents_with_clusters(all_inc)
    cluster_id = graph["caseToCluster"].get(inc_id)
    related_links = [
        lnk
        for lnk in graph["similarPairs"]
        if lnk["incidentA"] == inc_id or lnk["incidentB"] == inc_id
    ]
    if related_links:
        doc["timeline"].append({
            "time": display_timestamp(),
            "note": f"NetworkX correlated {len(related_links)} similar incident(s)"
            + (f" — assigned to {cluster_id}." if cluster_id else "."),
        })
        r.update("incidents", inc_id, {"timeline": doc["timeline"]})

    return {
        **doc,
        "clusterId": cluster_id,
        "watchlistIndicatorsUpdated": watchlist_updates,
        "relatedLinksCount": len(related_links),
        "nlpRiskScore": nlp_result.get("riskScore", 0),
    }


@app.patch("/api/incidents/{incident_id}", tags=["Incidents"])
def update_incident(incident_id: str, body: IncidentUpdateRequest) -> dict[str, Any]:
    r = get_repo()
    existing = r.get_by_id("incidents", incident_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Incident not found.")
    updates: dict[str, Any] = {}
    timeline = list(existing.get("timeline") or [])
    if body.status is not None and body.status != existing.get("status"):
        updates["status"] = body.status
        timeline.append({"time": display_timestamp(), "note": f"Status updated to '{body.status}'."})
    if body.priority is not None:
        updates["priority"] = body.priority
    if body.description is not None:
        updates["description"] = body.description.strip()
    if body.evidenceIds is not None:
        updates["evidenceIds"] = list(dict.fromkeys(body.evidenceIds))
    updates["timeline"] = timeline
    updated = r.update("incidents", incident_id, updates)
    return updated or existing


@app.delete("/api/incidents/{incident_id}", tags=["Incidents"])
def delete_incident(incident_id: str) -> dict[str, Any]:
    deleted = get_repo().delete("incidents", incident_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Incident not found.")
    return {"ok": True, "deletedId": incident_id}


@app.get("/api/incidents/{incident_id}/report", tags=["Incidents"])
def generate_incident_report(
    incident_id: str,
    format: str = Query(default="html", pattern="^(html|json)$"),
):
    r = get_repo()
    all_inc = r.list_all("incidents")
    enriched, graph = _enrich_incidents_with_clusters(all_inc)
    incident = next((x for x in enriched if x["id"] == incident_id), None)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found.")

    ev_ids = set(incident.get("evidenceIds") or [])
    linked_evidence = [e for e in r.list_all("evidence") if e.get("id") in ev_ids]
    related_links = [
        lnk
        for lnk in graph["similarPairs"]
        if lnk["incidentA"] == incident_id or lnk["incidentB"] == incident_id
    ]

    if format == "json":
        report = build_incident_report_json(incident, linked_evidence, related_links)
        return JSONResponse(
            content=report,
            headers={"Content-Disposition": f'attachment; filename="{incident_id}_dossier.json"'},
        )

    html_doc = build_incident_report_html(incident, linked_evidence, related_links)
    return HTMLResponse(
        content=html_doc,
        headers={"Content-Disposition": f'attachment; filename="{incident_id}_dossier.html"'},
    )


# ---------------------------------------------------------------------------
# Cyber Cell Dashboard & NetworkX Correlation Graph
# ---------------------------------------------------------------------------

@app.get("/api/cyber-cell/cases", tags=["Cyber Cell"])
def get_cyber_cell_cases() -> dict[str, Any]:
    raw_inc = get_repo().list_all("incidents")
    enriched, graph = _enrich_incidents_with_clusters(raw_inc)
    cases = []
    for inc in enriched:
        status_map = {
            "Under Review": "Active Investigation",
            "Submitted": "Correlating",
            "Draft": "Triage",
            "Resolved": "Closed",
        }
        cases.append({
            "id": inc["id"],
            "clusterId": inc.get("clusterId") or "UNCLUSTERED",
            "priority": inc.get("priority", "Medium"),
            "status": status_map.get(inc.get("status", "Draft"), "Triage"),
            "pattern": inc.get("category", "Unknown"),
            "maskedRegion": inc.get("maskedRegion", "IN"),
            "reportedLossINR": int(inc.get("amountINR", 0)),
            "evidenceRefs": inc.get("evidenceIds", []),
            "suspectUpiId": inc.get("suspectUpiId"),
            "phoneReported": inc.get("phoneReported"),
            "modusOperandiTags": inc.get("modusOperandiTags", []),
            "timeline": inc.get("timeline", []),
        })
    cases.sort(
        key=lambda c: (
            {"Critical": 0, "High": 1, "Medium": 2}.get(c["priority"], 3),
            -c["reportedLossINR"],
        )
    )
    return {"cases": cases, "stats": graph["stats"], "clusters": graph["clusters"]}


@app.get("/api/cyber-cell/network", tags=["Cyber Cell"])
def get_cyber_cell_network() -> dict[str, Any]:
    incidents = get_repo().list_all("incidents")
    return build_correlation_graph(incidents)


@app.post("/api/cyber-cell/reindex", tags=["Cyber Cell"])
def reindex_cyber_cell_network() -> dict[str, Any]:
    incidents = get_repo().list_all("incidents")
    graph = build_correlation_graph(incidents)
    return {
        "ok": True,
        "reindexedAt": utc_now_iso(),
        **graph,
    }


@app.get("/api/cyber-cell/watchlist", tags=["Cyber Cell"])
def list_watchlist() -> dict[str, Any]:
    items = get_repo().list_all("watchlist")
    items.sort(key=lambda x: (-int(x.get("riskWeight", 0)), -int(x.get("reportCount", 0))))
    return {"items": items, "total": len(items)}


@app.post("/api/cyber-cell/watchlist", tags=["Cyber Cell"])
def add_watchlist_indicator(body: WatchlistCreateRequest) -> dict[str, Any]:
    r = get_repo()
    val = body.indicatorValue.strip()
    if body.indicatorType == "PHONE":
        norm = normalize_phone(val)
        if not norm:
            raise HTTPException(status_code=400, detail="Invalid phone number format.")
        val = norm
    elif body.indicatorType == "UPI_ID":
        norm = normalize_upi(val)
        if not norm:
            raise HTTPException(status_code=400, detail="Invalid UPI ID format (must include '@').")
        val = norm
    elif body.indicatorType == "BANK_ACCOUNT":
        norm = normalize_bank(val)
        if not norm:
            raise HTTPException(status_code=400, detail="Invalid bank account number.")
        val = norm

    doc = {
        "id": f"WL-{uuid.uuid4().hex[:6].upper()}",
        "indicatorType": body.indicatorType,
        "indicatorValue": val,
        "riskWeight": body.riskWeight,
        "reportCount": 1,
        "source": "ANALYST_ENTRY",
        "status": "ACTIVE",
        "notes": body.notes.strip(),
        "lastSeenAt": utc_now_iso(),
    }
    return r.insert("watchlist", doc)


@app.post("/api/audio/transcribe-and-analyze", tags=["Audio Intelligence"])
async def transcribe_and_analyze_audio(
    file: UploadFile = File(...),
    transcript: str = Form(""),
    language: str = Form("auto"),
) -> dict[str, Any]:
    """Extract speech text from an uploaded recording (via Gemini or OpenAI Whisper if configured)
    and classify it through the multilingual English/Hinglish/Hindi fraud NLP engine."""
    import base64
    import os
    import httpx

    raw = await file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Audio file exceeds 25 MB limit.")

    mime = file.content_type or "audio/mpeg"
    ext = (file.filename or "").lower().rsplit(".", 1)[-1] if "." in (file.filename or "") else ""
    if mime == "application/octet-stream" or not mime.startswith("audio/"):
        mime_map = {
            "wav": "audio/wav",
            "mp3": "audio/mpeg",
            "ogg": "audio/ogg",
            "opus": "audio/ogg",
            "m4a": "audio/mp4",
            "aac": "audio/aac",
            "flac": "audio/flac",
            "webm": "audio/webm",
        }
        mime = mime_map.get(ext, "audio/mpeg")

    extracted = (transcript or "").strip()
    transcription_status = "manual" if extracted else "needs_api_key"
    stt_engine = "manual" if extracted else "none"
    stt_note = ""

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()

    if not extracted and gemini_key:
        try:
            b64_audio = base64.b64encode(raw).decode("ascii")
            lang_names = {
                "en": "English",
                "hi": "Hindi (Devanagari script)",
                "bn": "Bengali (বাংলা script)",
                "ta": "Tamil (தமிழ் script)",
                "pa": "Punjabi (Gurmukhi ਪੰਜਾਬੀ script)",
            }
            lang_hint = (
                "Transcribe accurately in the spoken Indian language (English, Hindi, Bengali, Tamil, Punjabi, or Hinglish) preserving its native script."
                if language == "auto"
                else f"Transcribe accurately in {lang_names.get(language, language)} preserving its native script."
            )
            payload = {
                "contents": [
                    {
                        "parts": [
                            {
                                "text": (
                                    f"{lang_hint} Return ONLY the plain verbatim transcript text, "
                                    "no commentary, no markdown, no timestamps."
                                )
                            },
                            {"inline_data": {"mime_type": mime, "data": b64_audio}},
                        ]
                    }
                ],
                "generationConfig": {"temperature": 0},
            }
            async with httpx.AsyncClient(timeout=28.0) as client:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}",
                    json=payload,
                )
            if resp.status_code == 200:
                data = resp.json()
                candidates = data.get("candidates") or []
                if candidates:
                    parts = (candidates[0].get("content") or {}).get("parts") or []
                    text_out = " ".join(p.get("text", "") for p in parts).strip()
                    if text_out:
                        extracted = text_out
                        transcription_status = "transcribed"
                        stt_engine = "gemini-2.5-flash"
            else:
                stt_note = f"Gemini STT returned HTTP {resp.status_code}"
        except Exception as exc:
            logger.warning("Gemini transcription failed: %s", exc)
            stt_note = str(exc)

    if not extracted and openai_key:
        try:
            async with httpx.AsyncClient(timeout=28.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    files={"file": (file.filename or "audio.mp3", raw, mime)},
                    data={"model": "whisper-1"},
                )
            if resp.status_code == 200:
                text_out = (resp.json().get("text") or "").strip()
                if text_out:
                    extracted = text_out
                    transcription_status = "transcribed"
                    stt_engine = "openai-whisper-1"
            else:
                stt_note = f"Whisper STT returned HTTP {resp.status_code}"
        except Exception as exc:
            logger.warning("Whisper transcription failed: %s", exc)
            stt_note = str(exc)

    analysis = analyze_conversation(extracted) if extracted else None
    return {
        "fileName": file.filename or "recording",
        "sizeBytes": len(raw),
        "mimeType": mime,
        "transcript": extracted,
        "transcriptionStatus": transcription_status,
        "sttEngine": stt_engine,
        "sttNote": stt_note,
        "analysis": analysis,
    }
