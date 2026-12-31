/**
 * Automated End-to-End Verification Script for VoiceGuard AI Backend
 * Starts the app on an ephemeral port, exercises every major endpoint across
 * all 4 project phases (Auth, Voice Analysis + Live Chunks, Family Verification,
 * Pre-Payment Risk, Evidence SHA-256 Chain, 1930 Dossier, Cyber Cell Dashboard
 * + Fraud Ring Graph, and AI/ML Evaluation Registry), and prints PASS/FAIL.
 */

import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// Use a clean temporary DB inside tests so we don't pollute data/voiceguard.db
const tmpDb = path.join(os.tmpdir(), `voiceguard_verify_${Date.now()}.db`);
process.env.SQLITE_PATH = tmpDb;
process.env.NODE_ENV = 'test';

const { createApp } = await import('../src/app.js');
const { getDb, closeDb } = await import('../src/config/db.js');
const { attachWebSocketServer } = await import('../src/services/wsHub.js');

getDb();
const app = createApp();
const server = http.createServer(app);
attachWebSocketServer(server);

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const BASE = `http://127.0.0.1:${port}/api/v1`;

async function req(method, urlPath, { body, token, headers = {} } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`  PASS  ${name}`);
  passed++;
}

try {
  console.log('Running VoiceGuard AI Backend E2E verification...\n');

  let userToken, officerToken, familyId, sessionId, incidentId, incident2Id, paymentId;

  await test('Health & readiness endpoints', async () => {
    const h = await req('GET', '/health');
    assert.equal(h.status, 200);
    assert.equal(h.json.status, 'OK');
    const r = await req('GET', '/health/ready');
    assert.equal(r.status, 200);
    assert.equal(r.json.ready, true);
    const ml = await req('GET', '/health/ml-status');
    assert.equal(ml.status, 200);
    assert.equal(ml.json.data.activeEngine, 'local_heuristic_fallback');
  });

  await test('Register citizen & Cyber Cell officer + RBAC enforcement', async () => {
    const u = await req('POST', '/auth/register', {
      body: {
        fullName: 'Test Citizen',
        email: 'citizen@test.dev',
        phone: '9876543210',
        password: 'Password@123',
        city: 'Mumbai',
        state: 'Maharashtra',
        dailySafeLimitInr: 10000,
      },
    });
    assert.equal(u.status, 201);
    userToken = u.json.data.tokens.accessToken;

    const o = await req('POST', '/auth/register', {
      body: {
        fullName: 'Inspector Test',
        email: 'officer@test.dev',
        password: 'Password@123',
        role: 'CYBER_CELL_OFFICER',
        badgeNumber: 'CYB-001',
      },
    });
    assert.equal(o.status, 201);
    officerToken = o.json.data.tokens.accessToken;

    // Citizen MUST be blocked from Cyber Cell dashboard
    const denied = await req('GET', '/cyber-cell/dashboard/overview', { token: userToken });
    assert.equal(denied.status, 403);
  });

  await test('Family Identity Verification (safe word + failure + callback OTP)', async () => {
    const created = await req('POST', '/family', {
      token: userToken,
      body: {
        name: 'Brother Rohan',
        relationship: 'Brother',
        phone: '9820011223',
        safeWord: 'BlueMango',
        challengeQuestion: 'First pet name?',
        challengeAnswer: 'Bruno',
      },
    });
    assert.equal(created.status, 201);
    familyId = created.json.data.id;

    // Wrong safe word -> 403 impersonation alert
    const bad = await req('POST', `/family/${familyId}/verify`, {
      token: userToken,
      body: { safeWord: 'WrongWord' },
    });
    assert.equal(bad.status, 403);

    // Correct safe word (case-insensitive) -> 200
    const good = await req('POST', `/family/${familyId}/verify`, {
      token: userToken,
      body: { safeWord: 'bluemango' },
    });
    assert.equal(good.status, 200);
    assert.equal(good.json.data.verified, true);

    // Out-of-band OTP flow
    const otpReq = await req('POST', `/family/${familyId}/challenge/otp`, {
      token: userToken,
      body: {},
    });
    assert.equal(otpReq.status, 201);
    const confirm = await req('POST', `/family/${familyId}/challenge/confirm`, {
      token: userToken,
      body: { challengeId: otpReq.json.data.challengeId, otp: otpReq.json.data.demoOtp },
    });
    assert.equal(confirm.status, 200);
    assert.equal(confirm.json.data.verified, true);
  });

  await test('Upload suspicious voice recording + AI/NLP detection', async () => {
    const form = new FormData();
    const fakeWav = new Blob([Buffer.alloc(2048, 0x7f)], { type: 'audio/wav' });
    form.append('audio', fakeWav, 'fake_brother_clone_sample.wav');
    form.append('callerPhone', '9898765432');
    form.append('claimedIdentity', 'Brother');
    form.append(
      'transcript',
      'Bhai urgent accident ho gaya hai hospital mein hoon, turant Rs 40000 send money kar do fraudmule@okaxis pe. Papa ko mat batana phone mat kaatna!'
    );

    const res = await req('POST', '/analysis/upload', { token: userToken, body: form });
    assert.equal(res.status, 201);
    sessionId = res.json.data.id;
    assert.ok(res.json.data.cloneProbability >= 0.8);
    assert.ok(res.json.data.manipulationScore >= 70);
    assert.equal(res.json.data.riskLevel, 'CRITICAL');
    assert.equal(res.json.data.recommendedAction, 'BLOCK');
  });

  await test('Live streaming session start -> chunk -> end', async () => {
    const start = await req('POST', '/analysis/sessions/start', {
      token: userToken,
      body: { callerPhone: '9988776655', claimedIdentity: 'Friend' },
    });
    assert.equal(start.status, 201);
    const liveId = start.json.data.session.id;

    const chunk = await req('POST', `/analysis/sessions/${liveId}/chunk`, {
      token: userToken,
      body: {
        chunkIndex: 0,
        transcriptSegment: 'Urgent need Rs 25000 UPI transfer right now please do not tell anyone',
      },
    });
    assert.equal(chunk.status, 200);
    assert.ok(chunk.json.data.detectedPatterns.length >= 2);

    const end = await req('POST', `/analysis/sessions/${liveId}/end`, { token: userToken });
    assert.equal(end.status, 200);
    assert.ok(end.json.data.endedAt);
  });

  await test('Pre-Payment Risk Assessment flags high-risk payment as BLOCK', async () => {
    const pay = await req('POST', '/payments/assess', {
      token: userToken,
      body: {
        sessionId,
        payeeUpiId: 'fraudmule@okaxis',
        payeePhone: '9898765432',
        amountInr: 40000,
        isNewPayee: true,
        callerClaimedUrgency: true,
      },
    });
    assert.equal(pay.status, 201);
    paymentId = pay.json.data.id;
    assert.equal(pay.json.data.decision, 'BLOCK');
    assert.ok(pay.json.data.riskScore >= 80);
  });

  await test('Report linked incidents, verify SHA-256 evidence chain & 1930 dossier', async () => {
    const i1 = await req('POST', '/incidents', {
      token: userToken,
      body: {
        sessionId,
        paymentAssessmentId: paymentId,
        title: 'Voice clone brother accident scam',
        description: 'Fraudster cloned my brother voice and asked for Rs 40000 on fraudmule@okaxis urgently.',
        suspectPhone: '9898765432',
        suspectUpiId: 'fraudmule@okaxis',
        amountRequestedInr: 40000,
        amountLostInr: 0,
        city: 'Mumbai',
        state: 'Maharashtra',
      },
    });
    assert.equal(i1.status, 201);
    incidentId = i1.json.data.incident.id;

    // Report a second similar incident -> must auto-link into a Fraud Ring!
    const i2 = await req('POST', '/incidents', {
      token: userToken,
      body: {
        title: 'Same mule UPI emergency call',
        description: 'Another emergency hospital call requesting urgent transfer to fraudmule@okaxis.',
        suspectPhone: '9898765432',
        suspectUpiId: 'fraudmule@okaxis',
        amountRequestedInr: 25000,
        amountLostInr: 25000,
        city: 'Delhi',
        state: 'Delhi',
      },
    });
    assert.equal(i2.status, 201);
    incident2Id = i2.json.data.incident.id;
    assert.ok(i2.json.data.caseLinking.linksFound >= 1);
    assert.ok(i2.json.data.caseLinking.clusterId);

    // Verify tamper-evident SHA-256 evidence chain
    const verify = await req('GET', `/evidence/incident/${incidentId}/verify`, { token: userToken });
    assert.equal(verify.status, 200);
    assert.equal(verify.json.data.chainIntact, true);
    assert.ok(verify.json.data.totalItems >= 3); // audio + ml report + transcript

    // 1930 Dossier JSON & text + Escalate
    const dossierJson = await req('GET', `/incidents/${incidentId}/1930-dossier`, { token: userToken });
    assert.equal(dossierJson.status, 200);
    assert.equal(dossierJson.json.data.dossier.portal.helpline, '1930');

    const dossierTxt = await req('GET', `/incidents/${incidentId}/1930-dossier?format=text`, {
      token: userToken,
    });
    assert.equal(dossierTxt.status, 200);
    assert.ok(String(dossierTxt.json).includes('1930'));

    const esc = await req('POST', `/incidents/${incidentId}/escalate-1930`, { token: userToken });
    assert.equal(esc.status, 200);
    assert.equal(esc.json.data.incident.status, 'ESCALATED_1930');
    assert.ok(esc.json.data.incident.ncrpReferenceNo);
  });

  await test('Cyber Cell Dashboard KPIs, fraud ring graph, triage & watchlist', async () => {
    const ov = await req('GET', '/cyber-cell/dashboard/overview', { token: officerToken });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.data.kpis.totalIncidents, 2);
    assert.equal(ov.json.data.kpis.activeFraudRings, 1);

    const graph = await req('GET', '/cyber-cell/graph/links', { token: officerToken });
    assert.equal(graph.status, 200);
    assert.equal(graph.json.data.nodes.length, 2);
    assert.ok(graph.json.data.edges.length >= 1);

    const clusters = await req('GET', '/cyber-cell/clusters', { token: officerToken });
    assert.equal(clusters.status, 200);
    assert.equal(clusters.json.data.length, 1);
    assert.equal(clusters.json.data[0].caseCount, 2);

    const triage = await req('PATCH', `/cyber-cell/incidents/${incident2Id}`, {
      token: officerToken,
      body: { status: 'BANK_FREEZE_REQUESTED', assignToMe: true },
    });
    assert.equal(triage.status, 200);
    assert.equal(triage.json.data.status, 'BANK_FREEZE_REQUESTED');

    const note = await req('POST', `/cyber-cell/incidents/${incident2Id}/notes`, {
      token: officerToken,
      body: { note: 'Requested HDFC nodal officer to lien-mark mule account.' },
    });
    assert.equal(note.status, 201);

    // Watchlist lookup hits fraudmule@okaxis
    const wl = await req('GET', '/payments/watchlist-check?upiId=fraudmule@okaxis', {
      token: userToken,
    });
    assert.equal(wl.status, 200);
    assert.equal(wl.json.data.flagged, true);
  });

  await test('AI/ML Model Evaluation Registry & Webhook callback', async () => {
    const ev = await req('POST', '/ml/evaluations', {
      token: officerToken,
      body: {
        modelName: 'RawNet3-HindiGuard',
        modelVersion: 'v1.2',
        datasetName: 'ASVspoof 2021 + Hinglish Eval',
        sampleCount: 1000,
        accuracy: 0.96,
        f1Score: 0.958,
        eer: 0.036,
        rocAuc: 0.989,
        avgLatencyMs: 180,
        confusionMatrix: { tp: 480, tn: 480, fp: 20, fn: 20 },
        isProductionActive: true,
      },
    });
    assert.equal(ev.status, 201);
    assert.equal(ev.json.data.isProductionActive, true);

    const list = await req('GET', '/ml/evaluations', { token: officerToken });
    assert.equal(list.status, 200);
    assert.equal(list.json.data.length, 1);

    const wh = await req('POST', '/analysis/ml-webhook', {
      headers: { 'X-ML-Webhook-Secret': process.env.ML_WEBHOOK_SECRET || 'vg_dev_ml_webhook_secret_2026' },
      body: {
        sessionId,
        cloneProbability: 0.94,
        modelVersion: 'rawnet3-v1.2',
        explanations: ['Vocoder spectral artifact detected at 4-8kHz band.'],
      },
    });
    assert.equal(wh.status, 200);
    assert.equal(wh.json.data.mlEngine, 'ml_service');
    assert.equal(wh.json.data.cloneProbability, 0.94);
  });

  console.log(`\nALL ${passed} E2E TESTS PASSED SUCCESSFULLY!`);
} catch (err) {
  console.error('\nTEST FAILED:', err);
  process.exitCode = 1;
} finally {
  try {
    const db = getDb();
    const audioRows = db
      .prepare('SELECT audio_storage_path FROM voice_sessions WHERE audio_storage_path IS NOT NULL')
      .all();
    for (const r of audioRows) {
      if (r.audio_storage_path && fs.existsSync(r.audio_storage_path)) {
        fs.unlinkSync(r.audio_storage_path);
      }
    }
  } catch {}
  server.close();
  closeDb();
  if (fs.existsSync(tmpDb)) fs.rmSync(tmpDb, { force: true });
}
