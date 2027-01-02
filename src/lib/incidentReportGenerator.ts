import type { ApiIncidentRecord } from '@/types/riskIntel';

const STORAGE_PREFIX = 'echotrace.incidents.v1.';

function storageKey(email: string): string {
  return `${STORAGE_PREFIX}${(email || 'anonymous').trim().toLowerCase()}`;
}

export function loadLocalIncidents(email: string): ApiIncidentRecord[] {
  try {
    const raw = window.localStorage.getItem(storageKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ApiIncidentRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalIncidents(email: string, items: ApiIncidentRecord[]): void {
  try {
    window.localStorage.setItem(storageKey(email), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function escapeHtml(raw: string | number | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateBankPoliceReportHtml(inc: ApiIncidentRecord): string {
  const generatedOn = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const amountText = `₹${Math.round(inc.amountINR || 0).toLocaleString('en-IN')}`;
  const timelineRows = (inc.timeline && inc.timeline.length > 0
    ? inc.timeline
    : [{ time: generatedOn, note: `Incident report recorded with status '${inc.status}'.` }]
  )
    .map(
      (entry) =>
        `<tr><td class="mono" style="width:190px;color:#475569">${escapeHtml(entry.time)}</td><td>${escapeHtml(entry.note)}</td></tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>EchoTrace Incident Report — ${escapeHtml(inc.id)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Arial, sans-serif;
    margin: 0; padding: 28px; color: #0f172a; background: #f8fafc; line-height: 1.5;
  }
  .sheet {
    max-width: 820px; margin: 0 auto; background: #ffffff;
    border: 1px solid #cbd5e1; border-radius: 6px; padding: 34px 38px;
  }
  .toolbar {
    max-width: 820px; margin: 0 auto 14px; display: flex; justify-content: space-between;
    align-items: center; gap: 10px;
  }
  .btn {
    border: 1px solid #0e7490; background: #0891b2; color: #fff; padding: 8px 14px;
    border-radius: 5px; font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .btn-secondary {
    border: 1px solid #cbd5e1; background: #fff; color: #334155;
  }
  .header {
    display: flex; justify-content: space-between; align-items: flex-start;
    border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px;
  }
  .brand { font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #0891b2; }
  h1 { margin: 4px 0 2px; font-size: 21px; color: #0f172a; }
  .sub { font-size: 12.5px; color: #475569; margin: 0; }
  .meta { text-align: right; font-size: 12px; color: #334155; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
  .badge {
    display: inline-block; padding: 2px 8px; border-radius: 3px; font-size: 11px;
    font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em;
    background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5;
  }
  h2 {
    font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #0f172a;
    background: #f1f5f9; border-left: 3px solid #0891b2; padding: 6px 10px;
    margin: 20px 0 10px;
  }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { width: 220px; background: #f8fafc; color: #334155; font-weight: 600; }
  .box {
    border: 1px solid #cbd5e1; border-radius: 4px; padding: 12px 14px;
    background: #f8fafc; font-size: 13px; white-space: pre-wrap;
  }
  .helpline {
    margin-top: 20px; border: 1px solid #0891b2; background: #ecfeff;
    padding: 12px 14px; border-radius: 4px; font-size: 12.5px; color: #0e7490;
  }
  .sig-row {
    display: flex; justify-content: space-between; margin-top: 34px; gap: 24px;
    font-size: 12px; color: #334155;
  }
  .sig-box { flex: 1; border-top: 1px solid #64748b; padding-top: 6px; }
  .foot {
    margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 10px;
    font-size: 11px; color: #64748b; display: flex; justify-content: space-between;
  }
  @media print {
    body { background: #fff; padding: 0; }
    .toolbar { display: none; }
    .sheet { border: none; border-radius: 0; padding: 12px 16px; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span class="sub">Prepared for Bank Fraud Desk / Local Police Station / cybercrime.gov.in</span>
    <div>
      <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    </div>
  </div>

  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">EchoTrace · Voice &amp; Digital Fraud Report</div>
        <h1>Formal Fraud Incident Report</h1>
        <p class="sub">Structured complaint summary prepared by the complainant for Bank &amp; Police submission</p>
      </div>
      <div class="meta">
        <div class="mono"><strong>Ref ID:</strong> ${escapeHtml(inc.id)}</div>
        <div><strong>Generated:</strong> ${escapeHtml(generatedOn)}</div>
        <div style="margin-top:4px"><span class="badge">${escapeHtml(inc.priority)} · ${escapeHtml(inc.status)}</span></div>
      </div>
    </div>

    <h2>1. Complainant / Victim Details</h2>
    <table>
      <tr><th>Full Name / Affected Desk</th><td>${escapeHtml(inc.victimName)}</td></tr>
      <tr><th>Location / Zone / Region</th><td>${escapeHtml(inc.maskedRegion || 'Not specified')}</td></tr>
      <tr><th>Date of Incident</th><td>${escapeHtml(inc.incidentDate)}</td></tr>
      <tr><th>Financial Amount Involved</th><td><strong>${escapeHtml(amountText)}</strong></td></tr>
    </table>

    <h2>2. Suspect / Fraudulent Caller Details</h2>
    <table>
      <tr><th>Fraud Category</th><td>${escapeHtml(inc.category)}</td></tr>
      <tr><th>Reported Caller Phone</th><td class="mono">${escapeHtml(inc.phoneReported || 'Not provided')}</td></tr>
      <tr><th>Impersonated Identity</th><td>${escapeHtml(inc.impersonatedIdentity)}</td></tr>
      <tr><th>Suspect UPI ID</th><td class="mono">${escapeHtml(inc.suspectUpiId || 'Not provided')}</td></tr>
      <tr><th>Suspect Bank Account</th><td class="mono">${escapeHtml(inc.suspectBankAccount || 'Not provided')}</td></tr>
    </table>

    <h2>3. Complainant's Written Incident Description</h2>
    <div class="box">${escapeHtml(inc.description)}</div>

    ${
      inc.transcriptSnapshot
        ? `<h2>4. Call / Message Transcript Evidence</h2><div class="box mono">${escapeHtml(inc.transcriptSnapshot)}</div>`
        : ''
    }

    ${
      inc.attachedAudio
        ? `<h2>${inc.transcriptSnapshot ? '5' : '4'}. Attached Call Recording Evidence</h2>
           <table>
             <tr><th>Audio File Name</th><td class="mono">${escapeHtml(inc.attachedAudio.fileName)}</td></tr>
             <tr><th>Format / Size</th><td>${escapeHtml(inc.attachedAudio.format)} · ${escapeHtml(inc.attachedAudio.sizeMB.toFixed(2))} MB</td></tr>
             <tr><th>SHA-256 Integrity Hash</th><td class="mono" style="word-break:break-all">${escapeHtml(inc.attachedAudio.sha256)}</td></tr>
           </table>`
        : ''
    }

    <h2>${4 + (inc.transcriptSnapshot ? 1 : 0) + (inc.attachedAudio ? 1 : 0)}. Report Timeline</h2>
    <table>${timelineRows}</table>

    <div class="helpline">
      <strong>Important Action Guidance (India):</strong><br />
      • Immediately call the <strong>National Cyber Crime Helpline: 1930</strong> to request an urgent fund freeze/lien.<br />
      • File this report online at <strong>https://cybercrime.gov.in</strong> and share a printed copy with your bank's branch/fraud desk and local police station.<br />
      • Keep original call recordings, SMS screenshots, UPI/UTR transaction IDs, and bank statements safely preserved.
    </div>

    <div class="sig-row">
      <div class="sig-box">Complainant Signature &amp; Name<br /><span style="color:#64748b">${escapeHtml(inc.victimName)}</span></div>
      <div class="sig-box">Date &amp; Place of Submission<br /><span style="color:#64748b">${escapeHtml(new Date().toLocaleDateString('en-IN'))}</span></div>
    </div>

    <div class="foot">
      <span>Generated via EchoTrace Voice Fraud Intelligence Platform</span>
      <span>Self-prepared complainant dossier — verify before official filing</span>
    </div>
  </div>
</body>
</html>`;
}

export function downloadIncidentHtml(inc: ApiIncidentRecord): void {
  const html = generateBankPoliceReportHtml(inc);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${inc.id}_Bank_Police_Report.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function openPrintableIncidentReport(inc: ApiIncidentRecord): void {
  const html = generateBankPoliceReportHtml(inc);
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    downloadIncidentHtml(inc);
  }
}

export function downloadIncidentJson(inc: ApiIncidentRecord): void {
  const payload = {
    documentType: 'EchoTrace Formal Fraud Incident Report',
    preparedFor: ['Bank Fraud Desk', 'Local Police Station', 'cybercrime.gov.in (1930)'],
    generatedAt: new Date().toISOString(),
    incident: inc,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${inc.id}_report.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

