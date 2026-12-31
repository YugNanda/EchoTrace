"""Evidence hashing, safe file storage, and downloadable incident report generation."""

from __future__ import annotations

import hashlib
import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.config import EVIDENCE_DIR, MAX_UPLOAD_BYTES

SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def sanitize_filename(original_name: str) -> str:
    base = Path(original_name or "evidence.bin").name
    cleaned = SAFE_NAME_RE.sub("_", base).strip("._")
    if not cleaned:
        return "evidence.bin"
    return cleaned[:100]


def save_evidence_file(evidence_id: str, original_name: str, data: bytes) -> tuple[str, str, str]:
    """Persist uploaded bytes safely inside EVIDENCE_DIR.

    Returns (stored_filename, sha256_hex, safe_original_name).
    """
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError(f"File exceeds maximum allowed size ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")

    safe_orig = sanitize_filename(original_name)
    stored_name = f"{evidence_id}_{safe_orig}"
    target = (EVIDENCE_DIR / stored_name).resolve()

    # Path traversal guard
    if EVIDENCE_DIR.resolve() not in target.parents:
        raise ValueError("Invalid target file path.")

    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return stored_name, sha256_bytes(data), safe_orig


def resolve_evidence_path(stored_name: str) -> Path | None:
    if not stored_name:
        return None
    target = (EVIDENCE_DIR / Path(stored_name).name).resolve()
    if EVIDENCE_DIR.resolve() not in target.parents or not target.exists():
        return None
    return target


def build_incident_report_json(
    incident: dict[str, Any],
    linked_evidence: list[dict[str, Any]],
    related_links: list[dict[str, Any]],
) -> dict[str, Any]:
    """Generate a structured, hash-sealed JSON dossier for an incident."""
    generated_at = datetime.now(timezone.utc).isoformat()
    payload = {
        "schemaVersion": "1.0",
        "platform": "EchoTrace Risk Intelligence Platform",
        "generatedAt": generated_at,
        "filingGuidance": {
            "indiaHelpline": "1930",
            "portal": "https://cybercrime.gov.in",
            "note": "Preserve unmodified evidence files and quote this dossier SHA-256 digest when filing.",
        },
        "incident": incident,
        "evidenceArtifacts": linked_evidence,
        "correlatedIncidents": related_links,
    }
    seal = sha256_text(json.dumps(payload, sort_keys=True, default=str))
    payload["dossierIntegritySha256"] = seal
    return payload


def build_incident_report_html(
    incident: dict[str, Any],
    linked_evidence: list[dict[str, Any]],
    related_links: list[dict[str, Any]],
) -> str:
    """Generate a clean, printable HTML dossier (all user content strictly escaped)."""
    e = html.escape
    report_json = build_incident_report_json(incident, linked_evidence, related_links)
    seal = e(report_json["dossierIntegritySha256"])
    generated = e(report_json["generatedAt"])

    ev_rows = ""
    if linked_evidence:
        for ev in linked_evidence:
            ev_rows += (
                "<tr>"
                f"<td><code>{e(str(ev.get('id', '')))}</code></td>"
                f"<td>{e(str(ev.get('title', '')))}<br><small>{e(str(ev.get('fileName', '')))}</small></td>"
                f"<td>{e(str(ev.get('format', '')))} · {e(str(ev.get('sizeMB', '')))} MB</td>"
                f"<td>{e(str(ev.get('integrityStatus', '')))}</td>"
                f"<td style='word-break:break-all;font-family:monospace;font-size:11px'>{e(str(ev.get('sha256', '')))}</td>"
                "</tr>"
            )
    else:
        ev_rows = "<tr><td colspan='5'>No evidence artifacts attached yet.</td></tr>"

    link_rows = ""
    if related_links:
        for lnk in related_links:
            other = lnk["incidentB"] if lnk["incidentA"] == incident["id"] else lnk["incidentA"]
            reasons = ", ".join(lnk.get("reasons", []))
            link_rows += (
                "<tr>"
                f"<td><code>{e(str(other))}</code></td>"
                f"<td><strong>{e(str(lnk.get('similarityScore', 0)))}%</strong> ({e(str(lnk.get('strength', '')))})</td>"
                f"<td>{e(reasons)}</td>"
                "</tr>"
            )
    else:
        link_rows = "<tr><td colspan='3'>No correlated incidents detected yet.</td></tr>"

    tags = ", ".join(incident.get("modusOperandiTags") or []) or "None recorded"
    amount = f"₹{int(incident.get('amountINR', 0)):,}"

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>EchoTrace Incident Dossier — {e(str(incident.get('id', '')))}</title>
  <style>
    body {{ font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; margin: 32px auto; max-width: 900px; padding: 0 20px; line-height: 1.5; }}
    .header {{ display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; }}
    h1 {{ margin: 0; font-size: 22px; }}
    .meta {{ color: #475569; font-size: 13px; margin-top: 4px; }}
    .badge {{ display: inline-block; padding: 4px 10px; border-radius: 4px; font-size: 12px; font-weight: 600; background: #fee2e2; color: #991b1b; }}
    h2 {{ font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-top: 24px; }}
    .grid {{ display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }}
    .cell {{ background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; }}
    .label {{ font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }}
    .value {{ font-size: 14px; margin-top: 2px; font-weight: 500; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }}
    th, td {{ border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }}
    th {{ background: #f1f5f9; font-size: 11px; text-transform: uppercase; }}
    .seal {{ margin-top: 24px; padding: 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; font-family: monospace; font-size: 11.5px; word-break: break-all; }}
    .notice {{ margin-top: 18px; padding: 12px; background: #fef3c7; border: 1px solid #f59e0b; border-radius: 6px; font-size: 12.5px; }}
    @media print {{ .no-print {{ display: none; }} body {{ margin: 0; }} }}
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>EchoTrace Cyber Fraud Incident Dossier</h1>
      <div class="meta">Case Reference: <strong>{e(str(incident.get('id', '')))}</strong> · Generated: {generated}</div>
    </div>
    <span class="badge">{e(str(incident.get('priority', 'Medium')))} · {e(str(incident.get('status', 'Draft')))}</span>
  </div>

  <button class="no-print" onclick="window.print()" style="margin-bottom:16px;padding:8px 14px;cursor:pointer;background:#0f172a;color:#fff;border:none;border-radius:4px;">Print / Save as PDF</button>

  <h2>1. Incident Summary</h2>
  <div class="grid">
    <div class="cell"><div class="label">Victim / Affected Desk</div><div class="value">{e(str(incident.get('victimName', '')))}</div></div>
    <div class="cell"><div class="label">Fraud Category</div><div class="value">{e(str(incident.get('category', '')))}</div></div>
    <div class="cell"><div class="label">Impersonated Identity</div><div class="value">{e(str(incident.get('impersonatedIdentity', '')))}</div></div>
    <div class="cell"><div class="label">Financial Amount Involved</div><div class="value">{e(amount)}</div></div>
    <div class="cell"><div class="label">Reported Phone Number</div><div class="value">{e(str(incident.get('phoneReported', '')))}</div></div>
    <div class="cell"><div class="label">Suspect UPI / Bank Ref</div><div class="value">{e(str(incident.get('suspectUpiId') or incident.get('suspectBankAccount') or 'Not provided'))}</div></div>
    <div class="cell"><div class="label">Incident Date</div><div class="value">{e(str(incident.get('incidentDate', '')))}</div></div>
    <div class="cell"><div class="label">Assigned Fraud Ring Cluster</div><div class="value">{e(str(incident.get('clusterId') or 'Unclustered'))}</div></div>
  </div>

  <h2>2. Narrative &amp; Modus Operandi</h2>
  <p>{e(str(incident.get('description', '')))}</p>
  <p><strong>Detected MO Tags:</strong> {e(tags)}</p>

  <h2>3. Preserved Evidence Artifacts</h2>
  <table>
    <thead><tr><th>ID</th><th>Artifact</th><th>Spec</th><th>Integrity</th><th>SHA-256 Digest</th></tr></thead>
    <tbody>{ev_rows}</tbody>
  </table>

  <h2>4. NetworkX Correlated Incidents</h2>
  <table>
    <thead><tr><th>Linked Incident</th><th>Similarity</th><th>Shared Indicators &amp; Reasons</th></tr></thead>
    <tbody>{link_rows}</tbody>
  </table>

  <div class="seal">
    <strong>Dossier Integrity Seal (SHA-256):</strong><br>{seal}
  </div>

  <div class="notice">
    <strong>Official Reporting Guidance (India):</strong> EchoTrace prepares structured dossiers locally and does not auto-submit to law enforcement. For active financial fraud, call <strong>1930</strong> immediately or file at <strong>https://cybercrime.gov.in</strong>.
  </div>
</body>
</html>"""
