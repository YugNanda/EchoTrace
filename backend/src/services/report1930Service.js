import { parseJsonSafe } from '../config/db.js';
import { nowIso } from '../utils/crypto.js';

/**
 * Generates an official-format India 1930 / NCRP (cybercrime.gov.in) Incident Reporting Dossier.
 * Includes Golden Hour action checklist, suspect mule identifiers, AI detection findings,
 * and SHA-256 tamper-evident evidence hashes.
 */
export function build1930Dossier({ incident, reporter, session = null, evidenceItems = [], linkedCount = 0 }) {
  const moTags = parseJsonSafe(incident.modus_operandi_tags, []);
  const generatedAt = nowIso();

  const dossierJson = {
    schemaVersion: '1.0',
    generatedAt,
    portal: {
      helpline: '1930',
      portalName: 'National Cyber Crime Reporting Portal (NCRP)',
      officialUrl: 'https://cybercrime.gov.in',
      category: 'Online Financial Fraud',
      subCategory: 'Voice Cloning / Impersonation / UPI Fraud',
    },
    caseSummary: {
      voiceGuardCaseNumber: incident.case_number,
      ncrpReferenceNo: incident.ncrp_reference_no || 'NOT_YET_FILED',
      status: incident.status,
      severity: incident.severity,
      riskScore: incident.risk_score,
      fraudRingClusterId: incident.cluster_id || null,
      linkedSimilarCasesCount: linkedCount,
      reportedAt: incident.created_at,
      callTimestamp: incident.call_timestamp || incident.created_at,
    },
    complainant: {
      name: reporter?.full_name || 'N/A',
      phone: reporter?.phone || 'N/A',
      email: reporter?.email || 'N/A',
      city: incident.city || reporter?.city || 'N/A',
      state: incident.state || reporter?.state || 'N/A',
    },
    suspectDetails: {
      suspectedNameOrAlias: incident.suspect_name || 'Unknown Caller',
      claimedRelationship: incident.claimed_relationship || 'Not specified',
      phoneNumber: incident.suspect_phone || 'Not provided',
      upiId: incident.suspect_upi_id || 'Not provided',
      bankAccountNumber: incident.suspect_bank_account || 'Not provided',
      ifscCode: incident.suspect_ifsc || 'Not provided',
    },
    financialImpact: {
      currency: 'INR',
      amountRequested: incident.amount_requested_inr ?? 0,
      amountLost: incident.amount_lost_inr ?? 0,
      amountPreventedSaved: incident.money_saved_inr ?? 0,
    },
    aiDetectionSummary: {
      cloneProbability: session ? session.clone_probability : null,
      isLikelyCloned: session ? Boolean(session.is_likely_cloned) : null,
      manipulationScore: session ? session.manipulation_score : null,
      mlEngine: session?.ml_engine || 'N/A',
      mlModelVersion: session?.ml_model_version || 'N/A',
      modusOperandiTags: moTags,
      transcriptExcerpt: (incident.transcript_snapshot || '').slice(0, 1500),
    },
    evidenceManifest: evidenceItems.map((ev) => ({
      sequenceNo: ev.sequence_no,
      evidenceId: ev.id,
      type: ev.evidence_type,
      title: ev.title,
      filename: ev.original_filename || null,
      sizeBytes: ev.size_bytes || null,
      sha256Hash: ev.sha256_hash,
      chainHash: ev.chain_hash,
      capturedAt: ev.captured_at,
    })),
    goldenHourChecklist: [
      'Dial 1930 immediately if money has already been debited (Golden Hour freeze window).',
      'File formal complaint on https://cybercrime.gov.in under Report Financial Fraud.',
      'Share Suspect UPI ID, Bank Account, UTR/Transaction ID, and Call Recording SHA-256 hash.',
      'Contact your bank fraud helpline to place an immediate lien/hold on the beneficiary account.',
      'Do NOT delete the original call recording, WhatsApp messages, SMS alerts, or UPI screenshots.',
    ],
    disclaimer:
      'Prepared by VoiceGuard AI to assist citizens and law enforcement. Final complaint submission and acknowledgement are issued directly by NCRP / 1930.',
  };

  const lines = [
    '====================================================================',
    '  VOICEGUARD AI - 1930 / CYBERCRIME.GOV.IN INCIDENT REPORT DOSSIER  ',
    '====================================================================',
    `Generated At       : ${generatedAt}`,
    `Case Number        : ${dossierJson.caseSummary.voiceGuardCaseNumber}`,
    `NCRP Reference     : ${dossierJson.caseSummary.ncrpReferenceNo}`,
    `Status / Severity  : ${dossierJson.caseSummary.status} / ${dossierJson.caseSummary.severity} (Risk: ${dossierJson.caseSummary.riskScore}/100)`,
    `Fraud Ring Cluster : ${dossierJson.caseSummary.fraudRingClusterId || 'None'} (${linkedCount} linked case(s))`,
    '',
    '--- 1. OFFICIAL REPORTING CHANNELS ---',
    'National Cyber Crime Helpline : 1930 (Toll-Free, 24x7)',
    'Official Portal               : https://cybercrime.gov.in',
    'Suggested Category            : Online Financial Fraud -> Voice Cloning / UPI Fraud',
    '',
    '--- 2. COMPLAINANT DETAILS ---',
    `Name     : ${dossierJson.complainant.name}`,
    `Phone    : ${dossierJson.complainant.phone}`,
    `Email    : ${dossierJson.complainant.email}`,
    `Location : ${dossierJson.complainant.city}, ${dossierJson.complainant.state}`,
    '',
    '--- 3. SUSPECT DETAILS ---',
    `Suspect Phone   : ${dossierJson.suspectDetails.phoneNumber}`,
    `Suspect UPI ID  : ${dossierJson.suspectDetails.upiId}`,
    `Bank Account    : ${dossierJson.suspectDetails.bankAccountNumber}`,
    `IFSC Code       : ${dossierJson.suspectDetails.ifscCode}`,
    `Claimed Identity: ${dossierJson.suspectDetails.claimedRelationship}`,
    '',
    '--- 4. FINANCIAL IMPACT ---',
    `Amount Requested : INR ${dossierJson.financialImpact.amountRequested}`,
    `Amount Lost      : INR ${dossierJson.financialImpact.amountLost}`,
    `Amount Saved     : INR ${dossierJson.financialImpact.amountPreventedSaved}`,
    '',
    '--- 5. AI DETECTION SUMMARY ---',
    `Clone Probability : ${session ? `${Math.round(session.clone_probability * 100)}%` : 'N/A'}`,
    `Manipulation Score: ${session ? `${Math.round(session.manipulation_score)}/100` : 'N/A'}`,
    `Modus Operandi    : ${moTags.length ? moTags.join(', ') : 'None tagged'}`,
    `Description       : ${incident.description}`,
    '',
    '--- 6. TAMPER-EVIDENT EVIDENCE MANIFEST ---',
  ];

  if (dossierJson.evidenceManifest.length === 0) {
    lines.push('No evidence artifacts attached yet.');
  } else {
    for (const ev of dossierJson.evidenceManifest) {
      lines.push(`#${ev.sequenceNo} [${ev.type}] ${ev.title}`);
      lines.push(`   SHA-256    : ${ev.sha256Hash}`);
      lines.push(`   Chain Hash : ${ev.chainHash}`);
    }
  }

  lines.push('');
  lines.push('--- 7. GOLDEN HOUR ACTION CHECKLIST ---');
  dossierJson.goldenHourChecklist.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
  lines.push('====================================================================');

  return {
    dossierJson,
    printableText: lines.join('\n'),
  };
}
