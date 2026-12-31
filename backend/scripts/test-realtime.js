/**
 * Comprehensive Real-Time, WebSocket, Security & Edge-Case Test Suite
 * Starts the actual VoiceGuard HTTP + WebSocket server on a random localhost port
 * and verifies every critical real-time industry workflow end-to-end.
 */

import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { WebSocket } from 'ws';

const tmpDb = path.join(os.tmpdir(), `voiceguard_rt_${Date.now()}.db`);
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
const BASE_URL = `http://127.0.0.1:${port}`;
const API = `${BASE_URL}/api/v1`;
const WS_BASE = `ws://127.0.0.1:${port}`;

async function req(method, urlPath, { body, token, headers = {}, rawUrl = false } = {}) {
  const url = rawUrl ? `${BASE_URL}${urlPath}` : `${API}${urlPath}`;
  const res = await fetch(url, {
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

function openWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const events = [];
    ws.on('message', (data) => {
      try {
        events.push(JSON.parse(data.toString()));
      } catch {
        events.push(data.toString());
      }
    });
    ws.once('open', () => resolve({ ws, events }));
    ws.once('error', reject);
  });
}

async function waitForEvent(events, name, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const found = events.find((e) => e && e.event === name);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for WebSocket event "${name}". Received: ${JSON.stringify(events)}`);
}

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err.message}`);
    failed++;
  }
}

let uploadedEvidencePath = null;

try {
  console.log('=== VoiceGuard AI - Real-Time, WebSocket & Security Verification ===\n');

  let userToken, userRefresh, officerToken, familyId, uploadSessionId, incidentId, evidenceId;

  await test('Root info, Swagger UI HTML & OpenAPI JSON spec load', async () => {
    const root = await req('GET', '/', { rawUrl: true });
    assert.equal(root.status, 200);
    assert.equal(root.json.docsUrl, '/api-docs');

    const docs = await req('GET', '/api-docs/', { rawUrl: true });
    assert.equal(docs.status, 200);
    assert.ok(String(docs.json).toLowerCase().includes('swagger'));

    const spec = await req('GET', '/api-docs.json', { rawUrl: true });
    assert.equal(spec.status, 200);
    assert.equal(spec.json.openapi, '3.0.3');
    assert.ok(Object.keys(spec.json.paths).length >= 30);
  });

  await test('Validation rejects bad payloads & 404 returns structured JSON', async () => {
    const bad = await req('POST', '/auth/register', { body: { email: 'not-an-email' } });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, 'VALIDATION_ERROR');

    const nf = await req('GET', '/non-existent-route');
    assert.equal(nf.status, 404);
    assert.equal(nf.json.error.code, 'NOT_FOUND');

    const unauth = await req('GET', '/users/profile');
    assert.equal(unauth.status, 401);
  });

  await test('Auth flow: register -> login -> refresh rotation -> logout revocation', async () => {
    const reg = await req('POST', '/auth/register', {
      body: {
        fullName: 'Realtime User',
        email: 'rtuser@test.dev',
        phone: '9820012345',
        password: 'StrongPassword@1',
        city: 'Bengaluru',
        state: 'Karnataka',
      },
    });
    assert.equal(reg.status, 201);
    const oldRefresh = reg.json.data.tokens.refreshToken;

    const refreshed = await req('POST', '/auth/refresh', { body: { refreshToken: oldRefresh } });
    assert.equal(refreshed.status, 200);
    const newAccess = refreshed.json.data.tokens.accessToken;
    const newRefresh = refreshed.json.data.tokens.refreshToken;

    // Reusing rotated old refresh token MUST fail!
    const reused = await req('POST', '/auth/refresh', { body: { refreshToken: oldRefresh } });
    assert.equal(reused.status, 401);

    // Logout revokes new refresh token
    const out = await req('POST', '/auth/logout', { token: newAccess, body: { refreshToken: newRefresh } });
    assert.equal(out.status, 200);
    const afterLogout = await req('POST', '/auth/refresh', { body: { refreshToken: newRefresh } });
    assert.equal(afterLogout.status, 401);

    // Fresh login for remaining tests
    const login = await req('POST', '/auth/login', {
      body: { email: 'rtuser@test.dev', password: 'StrongPassword@1' },
    });
    assert.equal(login.status, 200);
    userToken = login.json.data.tokens.accessToken;
    userRefresh = login.json.data.tokens.refreshToken;

    const offReg = await req('POST', '/auth/register', {
      body: {
        fullName: 'Cyber Officer',
        email: 'rtofficer@test.dev',
        password: 'OfficerPassword@1',
        role: 'CYBER_CELL_OFFICER',
        badgeNumber: 'CYB-RT-99',
      },
    });
    assert.equal(offReg.status, 201);
    officerToken = offReg.json.data.tokens.accessToken;
  });

  await test('Family safe-word brute-force lockout after 5 failed attempts', async () => {
    const fam = await req('POST', '/family', {
      token: userToken,
      body: {
        name: 'Dad',
        relationship: 'Father',
        phone: '9820099999',
        safeWord: 'SaffronSky',
        challengeQuestion: 'Hometown school name?',
        challengeAnswer: 'StXavier',
      },
    });
    assert.equal(fam.status, 201);
    familyId = fam.json.data.id;

    for (let i = 0; i < 5; i++) {
      const fail = await req('POST', `/family/${familyId}/verify`, {
        token: userToken,
        body: { safeWord: `wrong_${i}` },
      });
      assert.equal(fail.status, 403);
    }

    // 6th attempt must be HTTP 423 Locked even with correct secret!
    const locked = await req('POST', `/family/${familyId}/verify`, {
      token: userToken,
      body: { safeWord: 'SaffronSky' },
    });
    assert.equal(locked.status, 423);
    assert.equal(locked.json.error.code, 'VERIFICATION_LOCKED');
  });

  await test('WebSocket RBAC blocks citizen from /ws/cyber-cell', async () => {
    await assert.rejects(
      () => openWs(`${WS_BASE}/ws/cyber-cell?token=${userToken}`),
      /403/
    );
  });

  await test('Live WebSocket streaming: /ws/live receives CHUNK_ANALYZED & FRAUD_ALERT', async () => {
    const start = await req('POST', '/analysis/sessions/start', {
      token: userToken,
      body: { callerPhone: '9876500001', claimedIdentity: 'Brother' },
    });
    assert.equal(start.status, 201);
    const liveSessionId = start.json.data.session.id;

    const { ws, events } = await openWs(`${WS_BASE}/ws/live?sessionId=${liveSessionId}&token=${userToken}`);
    await waitForEvent(events, 'CONNECTED');

    // Ping/Pong heartbeat
    ws.send(JSON.stringify({ type: 'PING' }));
    await waitForEvent(events, 'PONG');

    // Stream high-risk chunk via REST -> must trigger WS events in real time!
    const chunk = await req('POST', `/analysis/sessions/${liveSessionId}/chunk`, {
      token: userToken,
      body: {
        chunkIndex: 0,
        transcriptSegment:
          'Bhai urgent accident hospital emergency! Transfer Rs 50000 send money to scammer@okaxis right now, papa ko mat batana phone mat kaatna!',
        hintCloneProbability: 0.92,
      },
    });
    assert.equal(chunk.status, 200);
    assert.equal(chunk.json.data.riskLevel, 'CRITICAL');

    const wsChunk = await waitForEvent(events, 'CHUNK_ANALYZED');
    assert.equal(wsChunk.payload.riskLevel, 'CRITICAL');
    const wsAlert = await waitForEvent(events, 'FRAUD_ALERT');
    assert.equal(wsAlert.payload.recommendedAction, 'BLOCK');

    await req('POST', `/analysis/sessions/${liveSessionId}/end`, { token: userToken });
    await waitForEvent(events, 'SESSION_ENDED');
    ws.close();
  });

  await test('Live Cyber Cell WebSocket receives NEW_INCIDENT in real time', async () => {
    const { ws, events } = await openWs(`${WS_BASE}/ws/cyber-cell?token=${officerToken}`);
    await waitForEvent(events, 'CONNECTED');

    // Upload real audio sample first
    const form = new FormData();
    form.append('audio', new Blob([Buffer.alloc(3072, 0x6a)], { type: 'audio/wav' }), 'fake_dad_voice.wav');
    form.append('callerPhone', '9898111222');
    form.append('claimedIdentity', 'Father');
    form.append('transcript', 'Beta urgent hospital ICU transfer Rs 60000 UPI mule99@ybl do not tell mom.');

    const upload = await req('POST', '/analysis/upload', { token: userToken, body: form });
    assert.equal(upload.status, 201);
    uploadSessionId = upload.json.data.id;
    const expectedSha = upload.json.data.audio.sha256;

    // Verify audio download returns matching SHA-256 header
    const dl = await fetch(`${API}/analysis/sessions/${uploadSessionId}/audio`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get('x-content-sha256'), expectedSha);

    // File incident -> officer WS MUST receive NEW_INCIDENT live!
    const inc = await req('POST', '/incidents', {
      token: userToken,
      body: {
        sessionId: uploadSessionId,
        title: 'Realtime cloned father emergency scam',
        description: 'Cloned father voice urgently asked Rs 60000 to mule99@ybl claiming ICU admission.',
        suspectPhone: '9898111222',
        suspectUpiId: 'mule99@ybl',
        amountRequestedInr: 60000,
        amountLostInr: 0,
      },
    });
    assert.equal(inc.status, 201);
    incidentId = inc.json.data.incident.id;

    const wsNewInc = await waitForEvent(events, 'NEW_INCIDENT');
    assert.equal(wsNewInc.payload.incident.id, incidentId);
    ws.close();
  });

  await test('Evidence Vault detects file tampering on disk cryptographically!', async () => {
    const list = await req('GET', `/evidence/incident/${incidentId}`, { token: userToken });
    assert.equal(list.status, 200);
    const audioEv = list.json.data.find((e) => e.evidenceType === 'AUDIO');
    assert.ok(audioEv);
    evidenceId = audioEv.id;

    // Intact check first
    const intact = await req('GET', `/evidence/incident/${incidentId}/verify`, { token: userToken });
    assert.equal(intact.status, 200);
    assert.equal(intact.json.data.chainIntact, true);

    // Simulate attacker tampering 1 byte inside stored audio file
    const row = getDb().prepare('SELECT storage_path FROM evidence_items WHERE id = ?').get(evidenceId);
    uploadedEvidencePath = row.storage_path;
    const orig = fs.readFileSync(uploadedEvidencePath);
    const tampered = Buffer.from(orig);
    tampered[0] = tampered[0] ^ 0xff;
    fs.writeFileSync(uploadedEvidencePath, tampered);

    const checkTamper = await req('GET', `/evidence/incident/${incidentId}/verify`, { token: userToken });
    assert.equal(checkTamper.status, 200);
    assert.equal(checkTamper.json.data.chainIntact, false);
    const badItem = checkTamper.json.data.items.find((i) => i.evidenceId === evidenceId);
    assert.equal(badItem.fileStatus, 'MODIFIED_ON_DISK');

    // Restore original file & clean up test artifact from storage/evidence
    fs.unlinkSync(uploadedEvidencePath);
    uploadedEvidencePath = null;
  });

  await test('Invalid ML webhook secret rejected with 401', async () => {
    const bad = await req('POST', '/analysis/ml-webhook', {
      headers: { 'X-ML-Webhook-Secret': 'wrong_secret' },
      body: { sessionId: uploadSessionId, cloneProbability: 0.9 },
    });
    assert.equal(bad.status, 401);
  });

  await test('Cyber Cell audit logs & full graph rebuild work', async () => {
    const rebuild = await req('POST', '/cyber-cell/graph/rebuild', { token: officerToken });
    assert.equal(rebuild.status, 200);
    assert.ok(rebuild.json.data.incidentsScanned >= 1);

    const logs = await req('GET', '/cyber-cell/audit-logs?limit=20', { token: officerToken });
    assert.equal(logs.status, 200);
    assert.ok(logs.json.data.length >= 5);

    const profile = await req('GET', '/users/profile', { token: userToken });
    assert.equal(profile.status, 200);
    assert.ok(profile.json.data.stats.voiceScansCount >= 2);
  });

  await test('Forgot Password single 6-digit OTP flow + session revocation + /auth-demo UI', async () => {
    // 1. Demo page loads and invokes NO raw browser alert() popups
    const demo = await req('GET', '/auth-demo', { rawUrl: true });
    assert.equal(demo.status, 200);
    const html = String(demo.json);
    assert.ok(html.includes('toast-container'));
    const scriptBody = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] || '';
    const scriptNoComments = scriptBody.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(!/\b(?:window\.)?alert\s*\(/.test(scriptNoComments));

    // 2. Unknown email returns generic 200 (no account enumeration)
    const unknown = await req('POST', '/auth/forgot-password', { body: { email: 'ghost@nobody.dev' } });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.json.data.devOtp, undefined);

    // 3. Request OTP #1, then OTP #2 -> OTP #1 MUST be invalidated (single active OTP!)
    const r1 = await req('POST', '/auth/forgot-password', { body: { email: 'rtuser@test.dev' } });
    assert.equal(r1.status, 200);
    assert.match(r1.json.data.devOtp, /^\d{6}$/);
    const otp1 = r1.json.data.devOtp;

    const r2 = await req('POST', '/auth/forgot-password', { body: { email: 'rtuser@test.dev' } });
    assert.equal(r2.status, 200);
    const otp2 = r2.json.data.devOtp;
    assert.match(otp2, /^\d{6}$/);

    if (otp1 !== otp2) {
      const oldTry = await req('POST', '/auth/verify-reset-otp', {
        body: { email: 'rtuser@test.dev', otp: otp1 },
      });
      assert.equal(oldTry.status, 400);
    }

    // 4. Verify active 6-digit OTP
    const ver = await req('POST', '/auth/verify-reset-otp', {
      body: { email: 'rtuser@test.dev', otp: otp2 },
    });
    assert.equal(ver.status, 200);
    assert.equal(ver.json.data.verified, true);

    // 5. Reset password -> consumes OTP & revokes old refresh token
    const rst = await req('POST', '/auth/reset-password', {
      body: { email: 'rtuser@test.dev', otp: otp2, newPassword: 'BrandNewPassword@99' },
    });
    assert.equal(rst.status, 200);
    assert.equal(rst.json.data.reset, true);

    // 6. OTP cannot be reused
    const reuse = await req('POST', '/auth/reset-password', {
      body: { email: 'rtuser@test.dev', otp: otp2, newPassword: 'AnotherPassword@88' },
    });
    assert.equal(reuse.status, 400);

    // 7. Old refresh token MUST be revoked
    const oldRefreshTry = await req('POST', '/auth/refresh', { body: { refreshToken: userRefresh } });
    assert.equal(oldRefreshTry.status, 401);

    // 8. Old password fails, new password issues fresh JWT tokens
    const oldLogin = await req('POST', '/auth/login', {
      body: { email: 'rtuser@test.dev', password: 'StrongPassword@1' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await req('POST', '/auth/login', {
      body: { email: 'rtuser@test.dev', password: 'BrandNewPassword@99' },
    });
    assert.equal(newLogin.status, 200);
    assert.ok(newLogin.json.data.tokens.accessToken);
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
} finally {
  if (uploadedEvidencePath && fs.existsSync(uploadedEvidencePath)) {
    fs.unlinkSync(uploadedEvidencePath);
  }
  server.close();
  closeDb();
  if (fs.existsSync(tmpDb)) fs.rmSync(tmpDb, { force: true });
}
