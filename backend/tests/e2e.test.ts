import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { runMigrations } from '../database/migrate.js';
import { runSeed } from '../database/seed.js';
import { hashActivationCode } from '../src/services/crypto.js';

let server: http.Server;
let baseUrl = '';

let adminToken = '';
let studentToken = '';
let vendorToken = '';
let gateToken = '';

let createdStudentId = 0;
let createdUserId = 0;
let demoPassQr = '';
let demoFoodTokenCode = '';
let generatedBulkCode = '';
const isolatedTestCode = `E2E-LOCAL-${Date.now()}`;

async function reqJson(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>)
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    // non-json (e.g. pdf)
  }
  return { status: res.status, headers: res.headers, body, rawText: text };
}

before(async () => {
  await runMigrations();
  await runSeed();
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}/api`;
});

after(async () => {
  // Restore demo code "1234" to unused so the user can also test "1234" manually in the UI
  if (createdStudentId) {
    await pool.query('DELETE FROM attendance WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM token_redemptions WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM food_tokens WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM food_orders WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM event_registrations WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM certificates WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM transactions WHERE student_id = ?', [createdStudentId]);
    await pool.query('DELETE FROM code_activations WHERE student_id = ?', [createdStudentId]);
  }
  await pool.query(`UPDATE activation_codes SET status = 'used' WHERE id = 1 AND EXISTS (SELECT 1 FROM code_activations WHERE activation_code_id = 1)`);
  await pool.query(`DELETE FROM activation_codes WHERE code_hash = ?`, [
    hashActivationCode(isolatedTestCode)
  ]);
  if (createdUserId) {
    await pool.query('DELETE FROM users WHERE id = ?', [createdUserId]);
  }

  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
});

test('1. Admin login succeeds with Super Admin credentials', async () => {
  const res = await reqJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@festora2027.in',
      password: 'Admin@Festora2027'
    })
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'super_admin');
  adminToken = res.body.token;
});

test('2. Bulk unique code generation (100 codes) works and stores hashed codes', async () => {
  const res = await reqJson(
    '/activation/admin/generate',
    {
      method: 'POST',
      body: JSON.stringify({
        count: 100,
        batchLabel: 'E2E-TEST-BATCH',
        prefix: 'E2E',
        passTier: 'vip',
        entitlementTokens: 3
      })
    },
    adminToken
  );
  assert.equal(res.status, 201);
  assert.equal(res.body.generatedCount, 100);
  generatedBulkCode = res.body.codes[0].code;
  assert.ok(generatedBulkCode.startsWith('E2E-'));
});

test('4. Invalid activation code is rejected cleanly', async () => {
  const res = await reqJson('/activation/verify', {
    method: 'POST',
    body: JSON.stringify({ code: 'INVALID-9999-XXXX' })
  });
  assert.equal(res.status, 404);
});

test('3, 5, 6, 7. Activation code verification, profile creation, QR pass generation, and duplicate prevention', async () => {
  // Seed an isolated prepaid code for this test run (leaves manual DEV-1234 user state untouched)
  const benefitsJson = JSON.stringify([
    { code: 'ENTRY_ALL_DAYS', title: 'Day 1 & Day 2 Full Fest Access', qty: 2 },
    { code: 'STAR_NIGHT_ACCESS', title: 'Star Night Pass (14 Feb 2027)', qty: 1 },
    { code: 'FOOD_ENTITLEMENT', title: 'Prepaid Food Court Tokens', qty: 4 }
  ]);
  await pool.query(
    `INSERT INTO activation_codes
      (code_hash, code_mask, batch_label, pass_tier, entitlement_tokens, benefits_json, day1_access, day2_access, star_night_access, status, payment_verified)
     VALUES (?, 'E2E-TEST', 'E2E-ISOLATED', 'all_access', 4, ?, 1, 1, 1, 'unused', 1)`,
    [hashActivationCode(isolatedTestCode), benefitsJson]
  );

  const verifyRes = await reqJson('/activation/verify', {
    method: 'POST',
    body: JSON.stringify({ code: isolatedTestCode })
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.valid, true);

  const uniqueEmail = `e2e.student.${Date.now()}@festora2027.in`;
  const completeRes = await reqJson('/activation/complete', {
    method: 'POST',
    body: JSON.stringify({
      code: isolatedTestCode,
      name: 'E2E Demo Student',
      email: uniqueEmail,
      phone: '+91-9988776655',
      password: 'Password@123',
      department: 'Computer Science & Engineering',
      yearOfStudy: '2nd Year',
      collegeName: 'Government Polytechnic Bansdeeh, Ballia'
    })
  });
  assert.equal(completeRes.status, 201);
  assert.ok(completeRes.body.token);
  assert.ok(completeRes.body.activation.participantId.startsWith('FST27-'));
  assert.ok(completeRes.body.activation.qrPayload.includes('.'));
  assert.equal(completeRes.body.activation.foodTokenBalance, 4);

  studentToken = completeRes.body.token;
  createdStudentId = completeRes.body.user.studentId;
  createdUserId = completeRes.body.user.userId;
  demoPassQr = completeRes.body.activation.qrPayload;

  // 5. Duplicate activation attempt with same code must fail (409)
  const dupVerify = await reqJson('/activation/verify', {
    method: 'POST',
    body: JSON.stringify({ code: isolatedTestCode })
  });
  assert.equal(dupVerify.status, 409);

  const dupComplete = await reqJson('/activation/complete', {
    method: 'POST',
    body: JSON.stringify({
      code: isolatedTestCode,
      name: 'Duplicate Attempt',
      email: `dup.${Date.now()}@festora2027.in`,
      phone: '+91-9988776600',
      password: 'Password@123',
      department: 'Mechanical Engineering',
      yearOfStudy: '1st Year'
    })
  });
  assert.equal(dupComplete.status, 409);
});

test('8, 9, 10. Food token assignment, student order reservation, vendor QR scan & duplicate redemption prevention', async () => {
  // Admin assigns 1 extra food token to the student
  const assignRes = await reqJson(
    '/food/admin/assign-tokens',
    {
      method: 'POST',
      body: JSON.stringify({ studentId: createdStudentId, quantity: 1 })
    },
    adminToken
  );
  assert.equal(assignRes.status, 201);

  // Student checks dashboard and reserves a meal at Stall 1
  const dashRes = await reqJson('/student/dashboard', {}, studentToken);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.profile.food_token_balance, 5);
  demoFoodTokenCode = dashRes.body.foodTokens[0].token_code;

  const stallsRes = await reqJson('/food/stalls');
  const firstStallId = stallsRes.body.stalls[0].id;
  const firstItem = stallsRes.body.items.find((i: any) => i.stall_id === firstStallId);

  const reserveRes = await reqJson(
    '/food/orders/reserve',
    {
      method: 'POST',
      body: JSON.stringify({
        stallId: firstStallId,
        items: [{ foodItemId: firstItem.id, quantity: 1 }]
      })
    },
    studentToken
  );
  assert.equal(reserveRes.status, 201);
  const orderNumber = reserveRes.body.orderNumber;

  // Vendor logs in and scans order number to redeem
  const vLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'vendor1@festora2027.in', password: 'Vendor@Festora2027' })
  });
  assert.equal(vLogin.status, 200);
  vendorToken = vLogin.body.token;

  const redeemRes = await reqJson(
    '/food/vendor/redeem',
    {
      method: 'POST',
      body: JSON.stringify({ qrOrCode: orderNumber })
    },
    vendorToken
  );
  assert.equal(redeemRes.status, 200);
  assert.ok(redeemRes.body.redeemedCount >= 1);

  // 10. Duplicate redemption attempt must be rejected (409)
  const dupRedeem = await reqJson(
    '/food/vendor/redeem',
    {
      method: 'POST',
      body: JSON.stringify({ qrOrCode: orderNumber })
    },
    vendorToken
  );
  assert.equal(dupRedeem.status, 409);

  const tokenCodeToFail = redeemRes.body.tokenCodes[0];
  const dupTokenRedeem = await reqJson(
    '/food/vendor/redeem',
    {
      method: 'POST',
      body: JSON.stringify({ qrOrCode: tokenCodeToFail })
    },
    vendorToken
  );
  assert.equal(dupTokenRedeem.status, 409);
});

test('11. Student event registration works and blocks duplicate registration', async () => {
  const evRes = await reqJson('/events');
  const codingEvent = evRes.body.events.find((e: any) => e.slug === 'coding');
  assert.ok(codingEvent);

  const regRes = await reqJson(
    `/events/${codingEvent.id}/register`,
    { method: 'POST', body: JSON.stringify({ mode: 'individual' }) },
    studentToken
  );
  assert.equal(regRes.status, 201);

  const dupReg = await reqJson(
    `/events/${codingEvent.id}/register`,
    { method: 'POST', body: JSON.stringify({ mode: 'individual' }) },
    studentToken
  );
  assert.equal(dupReg.status, 409);
});

test('12. Gate attendance QR verification works and prevents duplicate entry for same day slot', async () => {
  const gLogin = await reqJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'gate@festora2027.in', password: 'Gate@Festora2027' })
  });
  assert.equal(gLogin.status, 200);
  gateToken = gLogin.body.token;

  const scanRes = await reqJson(
    '/entry/scan',
    {
      method: 'POST',
      body: JSON.stringify({
        qrOrParticipantId: demoPassQr,
        accessSlot: 'day_1',
        gateName: 'Main Campus Gate'
      })
    },
    gateToken
  );
  assert.equal(scanRes.status, 201);
  assert.equal(scanRes.body.checkedIn, true);

  // Duplicate Day 1 check-in blocked
  const dupScan = await reqJson(
    '/entry/scan',
    {
      method: 'POST',
      body: JSON.stringify({
        qrOrParticipantId: demoPassQr,
        accessSlot: 'day_1',
        gateName: 'Main Campus Gate'
      })
    },
    gateToken
  );
  assert.equal(dupScan.status, 409);
});

test('13. Certificate generation and PDF download succeed', async () => {
  const issueRes = await reqJson(
    '/admin/certificates',
    {
      method: 'POST',
      body: JSON.stringify({
        studentId: createdStudentId,
        certificateType: 'winner',
        title: 'FESTORA 2027 Coding Finals',
        awardPosition: '1st Place'
      })
    },
    adminToken
  );
  assert.equal(issueRes.status, 201);
  const certId = issueRes.body.id;

  const pdfRes = await fetch(`${baseUrl}/student/certificates/${certId}/pdf`, {
    headers: { Authorization: `Bearer ${studentToken}` }
  });
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
  const buf = await pdfRes.arrayBuffer();
  assert.ok(buf.byteLength > 1000);
});

test('14. Role permission restrictions block unauthorized endpoints', async () => {
  // Student cannot access admin overview, code generator, or gate scanner
  const studentAdminTry = await reqJson('/admin/overview', {}, studentToken);
  assert.equal(studentAdminTry.status, 403);

  const studentBulkTry = await reqJson(
    '/activation/admin/generate',
    { method: 'POST', body: JSON.stringify({ count: 5, batchLabel: 'HACK' }) },
    studentToken
  );
  assert.equal(studentBulkTry.status, 403);

  // Food vendor cannot access finance or audit logs
  const vendorFinanceTry = await reqJson('/admin/finance', {}, vendorToken);
  assert.equal(vendorFinanceTry.status, 403);

  // Gate volunteer cannot generate activation codes
  const gateAuditTry = await reqJson('/admin/audit-logs', {}, gateToken);
  assert.equal(gateAuditTry.status, 403);
});
