import bcrypt from 'bcryptjs';
import { getDb, closeDb } from '../src/config/db.js';
import { newId, nowIso, sha256Text } from '../src/utils/crypto.js';
import { analyzeTranscript } from '../src/services/nlpPatternService.js';
import { addEvidenceItem } from '../src/services/evidenceService.js';
import { rebuildAllCaseLinks, upsertWatchlistFromIncident } from '../src/services/caseLinker.js';

async function seed() {
  const db = getDb();

  // Check if already seeded
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('aarav@voiceguard.demo');
  if (existing) {
    console.log('Database already contains demo data. Skipping duplicate seed.');
    closeDb();
    return;
  }

  const now = nowIso();
  const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();
  const demoPassHash = await bcrypt.hash('Demo@12345', 10);
  const officerPassHash = await bcrypt.hash('Officer@12345', 10);

  // 1. Seed Users (Citizen + Cyber Cell Officer + Admin)
  const citizen1Id = 'usr_demo_aarav';
  const citizen2Id = 'usr_demo_priya';
  const officerId = 'usr_demo_officer';
  const adminId = 'usr_demo_admin';

  const insertUser = db.prepare(
    `INSERT INTO users
      (id, full_name, email, phone, password_hash, role, city, state, daily_safe_limit_inr,
       badge_number, unit_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertUser.run(citizen1Id, 'Aarav Sharma', 'aarav@voiceguard.demo', '+919820011223', demoPassHash, 'USER', 'Mumbai', 'Maharashtra', 10000, null, null, now, now);
  insertUser.run(citizen2Id, 'Priya Verma', 'priya@voiceguard.demo', '+919811223344', demoPassHash, 'USER', 'Delhi', 'Delhi', 15000, null, null, now, now);
  insertUser.run(officerId, 'Insp. Vikram Rao', 'officer@voiceguard.demo', '+919900112200', officerPassHash, 'CYBER_CELL_OFFICER', 'Mumbai', 'Maharashtra', 50000, 'CYB-MH-4021', 'Mumbai Cyber Crime Cell', now, now);
  insertUser.run(adminId, 'VoiceGuard Admin', 'admin@voiceguard.demo', '+919900000001', officerPassHash, 'ADMIN', 'Bengaluru', 'Karnataka', 100000, 'ADM-VG-001', 'National Risk Intelligence', now, now);

  // 2. Seed Trusted Family Contacts (for Aarav)
  const insertFamily = db.prepare(
    `INSERT INTO family_contacts
      (id, user_id, name, relationship, phone, email, safe_word_hash, challenge_question,
       challenge_answer_hash, voiceprint_status, is_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  );
  insertFamily.run(
    'fam_demo_rohan',
    citizen1Id,
    'Rohan Sharma',
    'Brother',
    '+919820099887',
    'rohan@example.com',
    sha256Text('bluemango'),
    'What was our first dog name?',
    sha256Text('bruno'),
    'ENROLLED',
    now,
    now
  );
  insertFamily.run(
    'fam_demo_meera',
    citizen1Id,
    'Meera Sharma',
    'Mother',
    '+919820077665',
    null,
    sha256Text('lotus42'),
    'Which city did we visit in Diwali 2022?',
    sha256Text('jaipur'),
    'PENDING',
    now,
    now
  );

  // 3. Seed Realistic Voice Analysis Sessions
  const insertSession = db.prepare(
    `INSERT INTO voice_sessions
      (id, user_id, mode, status, caller_phone, caller_label, claimed_identity,
       audio_sha256, audio_fingerprint, speaker_cluster_id, transcript, language,
       clone_probability, is_likely_cloned, manipulation_score, combined_risk_score,
       risk_level, recommended_action, detected_patterns, explanations,
       ml_engine, ml_model_version, ml_latency_ms, started_at, ended_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'hinglish', ?, ?, ?, ?, ?, ?, ?, ?, 'local_heuristic_fallback', 'heuristic-fallback-v1.0', ?, ?, ?, ?, ?)`
  );

  const t1 =
    'Bhai main Rohan bol raha hoon, mera phone lost ho gaya hai dusra number hai. Urgent accident ho gaya hai hospital mein hoon, turant Rs 45000 send money kar do doctor account UPI mulehelp99@okaxis pe. Papa ko mat batana phone mat kaatna!';
  const nlp1 = analyzeTranscript(t1);
  insertSession.run(
    'ses_demo_1', citizen1Id, 'RECORDING', 'FLAGGED', '+919898765432', 'Unknown Caller', 'Brother (Rohan)',
    sha256Text('demo-audio-ring-a-1'), 'afp_ring_alpha_01', 'spk_ring_alpha',
    t1, 0.91, 1, nlp1.manipulationScore, 93, 'CRITICAL', 'BLOCK',
    JSON.stringify(nlp1.detectedPatterns), JSON.stringify(nlp1.explanations),
    42, hoursAgo(36), hoursAgo(36), hoursAgo(36), hoursAgo(36)
  );

  const t2 =
    'Hello beta main tumhara bhai bol raha hoon naya number hai. Accident hua hai emergency hai hospital ICU mein, jaldi 30000 transfer money karo mulehelp99@okaxis pe, kisi ko mat batana!';
  const nlp2 = analyzeTranscript(t2);
  insertSession.run(
    'ses_demo_2', citizen2Id, 'LIVE', 'FLAGGED', '+919898765432', 'Unknown Mobile', 'Brother',
    sha256Text('demo-audio-ring-a-2'), 'afp_ring_alpha_01', 'spk_ring_alpha',
    t2, 0.87, 1, nlp2.manipulationScore, 89, 'CRITICAL', 'BLOCK',
    JSON.stringify(nlp2.detectedPatterns), JSON.stringify(nlp2.explanations),
    38, hoursAgo(18), hoursAgo(18), hoursAgo(18), hoursAgo(18)
  );

  const t3 =
    'This is Inspector Sharma from CBI cyber cell. An illegal drugs parcel in your Aadhaar name is seized. You are under digital arrest, do not disconnect the call and transfer Rs 1,20,000 immediately to RBI verification account.';
  const nlp3 = analyzeTranscript(t3);
  insertSession.run(
    'ses_demo_3', citizen1Id, 'TRANSCRIPT_ONLY', 'FLAGGED', '+917777001122', 'Spoofed CBI Officer', 'CBI Cyber Cell',
    null, null, 'spk_ring_cbi',
    t3, 0.72, 1, nlp3.manipulationScore, 86, 'CRITICAL', 'BLOCK',
    JSON.stringify(nlp3.detectedPatterns), JSON.stringify(nlp3.explanations),
    19, hoursAgo(10), hoursAgo(10), hoursAgo(10), hoursAgo(10)
  );

  // 4. Seed Linked Fraud Incidents (automatically clustered into Fraud Rings!)
  const incidentsSeed = [
    {
      id: 'inc_demo_1',
      caseNo: 'VG-20261229-A101',
      userId: citizen1Id,
      sessionId: 'ses_demo_1',
      title: 'Cloned brother voice requesting urgent hospital UPI transfer',
      desc: 'Caller mimicked my brother Rohan from an unknown number claiming road accident and pressured me to pay ₹45,000 to mulehelp99@okaxis.',
      type: 'VOICE_CLONE_IMPERSONATION',
      status: 'ESCALATED_1930',
      severity: 'CRITICAL',
      risk: 93,
      phone: '+919898765432',
      upi: 'mulehelp99@okaxis',
      bank: '50100442299123',
      ifsc: 'HDFC0001234',
      claimed: 'Brother',
      reqAmt: 45000,
      lostAmt: 0,
      savedAmt: 45000,
      city: 'Mumbai',
      state: 'Maharashtra',
      ts: hoursAgo(36),
      transcript: t1,
      tags: nlp1.modusOperandiTags,
      sha: sha256Text('demo-audio-ring-a-1'),
      fp: 'afp_ring_alpha_01',
      spk: 'spk_ring_alpha',
      ncrp: 'NCRP-2026-441092831',
    },
    {
      id: 'inc_demo_2',
      caseNo: 'VG-20261230-A102',
      userId: citizen2Id,
      sessionId: 'ses_demo_2',
      title: 'Emergency hospital scam using identical spoofed phone & UPI',
      desc: 'Received emotional crying call pretending to be brother from new number asking for ₹30,000 urgently to mulehelp99@okaxis.',
      type: 'FAMILY_EMERGENCY_SCAM',
      status: 'UNDER_REVIEW',
      severity: 'CRITICAL',
      risk: 89,
      phone: '+919898765432',
      upi: 'mulehelp99@okaxis',
      bank: '50100442299123',
      ifsc: 'HDFC0001234',
      claimed: 'Brother',
      reqAmt: 30000,
      lostAmt: 30000,
      savedAmt: 0,
      city: 'Delhi',
      state: 'Delhi',
      ts: hoursAgo(18),
      transcript: t2,
      tags: nlp2.modusOperandiTags,
      sha: sha256Text('demo-audio-ring-a-2'),
      fp: 'afp_ring_alpha_01',
      spk: 'spk_ring_alpha',
      ncrp: null,
    },
    {
      id: 'inc_demo_3',
      caseNo: 'VG-20261230-B201',
      userId: citizen1Id,
      sessionId: 'ses_demo_3',
      title: 'Digital arrest threat demanding RBI verification transfer',
      desc: 'Impersonated CBI inspector threatening FIR and drugs parcel arrest, forced me to stay on line and pay ₹1,20,000.',
      type: 'DIGITAL_ARREST_COERCION',
      status: 'OPEN',
      severity: 'CRITICAL',
      risk: 86,
      phone: '+917777001122',
      upi: 'rbi.verify.desk@ybl',
      bank: null,
      ifsc: null,
      claimed: 'CBI Officer',
      reqAmt: 120000,
      lostAmt: 0,
      savedAmt: 120000,
      city: 'Mumbai',
      state: 'Maharashtra',
      ts: hoursAgo(10),
      transcript: t3,
      tags: nlp3.modusOperandiTags,
      sha: null,
      fp: null,
      spk: 'spk_ring_cbi',
      ncrp: null,
    },
    {
      id: 'inc_demo_4',
      caseNo: 'VG-20261231-B202',
      userId: citizen2Id,
      sessionId: null,
      title: 'Fake customs parcel digital arrest call from CBI spoof',
      desc: 'Caller claiming customs and CBI cyber cell threatened arrest warrant for illegal drugs parcel and demanded urgent transfer to rbi.verify.desk@ybl.',
      type: 'DIGITAL_ARREST_COERCION',
      status: 'BANK_FREEZE_REQUESTED',
      severity: 'HIGH',
      risk: 84,
      phone: '+917777009988',
      upi: 'rbi.verify.desk@ybl',
      bank: null,
      ifsc: null,
      claimed: 'Customs / CBI Officer',
      reqAmt: 85000,
      lostAmt: 85000,
      savedAmt: 0,
      city: 'Pune',
      state: 'Maharashtra',
      ts: hoursAgo(5),
      transcript:
        'Customs narcotics officer speaking, illegal drugs parcel linked to your Aadhaar. Do not disconnect, transfer Rs 85000 to rbi.verify.desk@ybl immediately under digital arrest.',
      tags: ['AUTHORITY_COERCION', 'URGENCY_PRESSURE', 'MONEY_TRANSFER_REQUEST', 'SECRECY_ISOLATION'],
      sha: null,
      fp: null,
      spk: 'spk_ring_cbi',
      ncrp: 'NCRP-2026-559812340',
    },
  ];

  const insertInc = db.prepare(
    `INSERT INTO incidents
      (id, case_number, user_id, session_id, title, description, incident_type, status, severity,
       risk_score, suspect_phone, suspect_upi_id, suspect_bank_account, suspect_ifsc,
       claimed_relationship, amount_requested_inr, amount_lost_inr, money_saved_inr,
       city, state, call_timestamp, modus_operandi_tags, transcript_snapshot,
       audio_sha256, audio_fingerprint, speaker_cluster_id, ncrp_reference_no,
       escalated_1930_at, assigned_officer_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const inc of incidentsSeed) {
    insertInc.run(
      inc.id, inc.caseNo, inc.userId, inc.sessionId, inc.title, inc.desc, inc.type, inc.status,
      inc.severity, inc.risk, inc.phone, inc.upi, inc.bank, inc.ifsc, inc.claimed,
      inc.reqAmt, inc.lostAmt, inc.savedAmt, inc.city, inc.state, inc.ts,
      JSON.stringify(inc.tags), inc.transcript, inc.sha, inc.fp, inc.spk,
      inc.ncrp, inc.ncrp ? inc.ts : null, officerId, inc.ts, now
    );

    addEvidenceItem({
      incidentId: inc.id,
      uploadedBy: inc.userId,
      evidenceType: 'TRANSCRIPT',
      title: `Call Transcript (${inc.caseNo})`,
      payloadJson: { transcript: inc.transcript, tags: inc.tags },
    });

    const dbInc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(inc.id);
    upsertWatchlistFromIncident(dbInc);
  }

  // Build fraud ring case links automatically!
  const linkStats = rebuildAllCaseLinks();

  // 5. Seed AI/ML Model Evaluation Runs (Phase 3 sample metrics)
  const insertEval = db.prepare(
    `INSERT INTO ml_model_evaluations
      (id, model_name, model_version, architecture, dataset_name, sample_count,
       accuracy, precision_score, recall_score, f1_score, eer, roc_auc,
       avg_latency_ms, false_positive_rate, false_negative_rate, confusion_matrix,
       notes, is_production_active, submitted_by, evaluated_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertEval.run(
    newId('mlev'), 'AASIST-Lite', 'v1.0', 'Spectro-Temporal Graph Attention Network',
    'ASVspoof 2021 DF + Indian Accent Custom Eval', 4200,
    0.934, 0.928, 0.941, 0.934, 0.058, 0.976, 185.4, 0.064, 0.059,
    JSON.stringify({ tp: 1976, tn: 1947, fp: 133, fn: 124 }),
    'Baseline model ready for Phase 3 deployment benchmark.',
    0, 'ml-team@voiceguard.demo', hoursAgo(72), now
  );
  insertEval.run(
    newId('mlev'), 'RawNet3-HindiGuard', 'v1.2', 'RawNet3 + Wav2Vec2-XLSR Fine-tuned',
    'ASVspoof 2021 + Hinglish Cloned Voice Benchmark', 5600,
    0.961, 0.958, 0.965, 0.961, 0.036, 0.989, 210.0, 0.041, 0.035,
    JSON.stringify({ tp: 2702, tn: 2680, fp: 115, fn: 98 }),
    'Strong performance on low-bitrate phone calls and WhatsApp compressed voice notes.',
    1, 'ml-team@voiceguard.demo', hoursAgo(12), now
  );

  console.log('Seed completed successfully!');
  console.log('Demo Accounts:');
  console.log('  Citizen   : aarav@voiceguard.demo   / Demo@12345');
  console.log('  Citizen 2 : priya@voiceguard.demo   / Demo@12345');
  console.log('  Officer   : officer@voiceguard.demo / Officer@12345');
  console.log('  Admin     : admin@voiceguard.demo   / Officer@12345');
  console.log(`Case Link Graph: ${linkStats.totalLinks} links across ${linkStats.clusterCount} fraud rings.`);

  closeDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  closeDb();
  process.exit(1);
});
