const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const testPassword = `test-${crypto.randomBytes(24).toString('base64url')}`;
const testSalt = crypto.randomBytes(16);
process.env.ADMIN_USERNAME = 'test-admin';
process.env.ADMIN_PASSWORD_HASH = `scrypt$${testSalt.toString('hex')}$${crypto.scryptSync(testPassword, testSalt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString('hex')}`;
process.env.ADMIN_SESSION_TTL_SECONDS = '900';
const db = require('../config/database');
const app = require('../server');
const adminAuth = require('../middleware/admin-auth');

test('SQLite seed, internship and application REST API', async (t) => {
  const testId = `TEST-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const testEmail = `${testId.toLowerCase()}@example.test`;
  const publicStudentEmail = `${testId.toLowerCase()}-public@example.test`;
  const validStudentEmail = `${testId.toLowerCase()}-valid@example.test`;
  const rateLimitEmail = `${testId.toLowerCase()}-rl@example.test`;
  let adminCookie = '';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (url, options = {}) => {
    const response = await fetch(`${base}${url}`, {
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(adminCookie ? { Cookie: adminCookie } : {}), ...(options.headers || {}) }
    });
    return { status: response.status, body: await response.json(), headers: response.headers };
  };
  const send = (url, method, value) => request(url, { method, body: JSON.stringify(value) });

  try {
    await t.test('health, schema constraints, repeatable seed, and official/source records', async () => {
      assert.deepEqual((await request('/api/health')).body.data, { status: 'ok', database: 'sqlite' });
      assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
      assert.deepEqual(db.pragma('foreign_key_check'), []);
      const before = db.prepare('SELECT COUNT(*) AS n FROM internships').get().n;
      db.exec(fs.readFileSync(path.join(__dirname, '..', 'database', 'seed.sql'), 'utf8'));
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM internships').get().n, before);
      assert.ok(before >= 9);
      const ids = db.prepare("SELECT id FROM internships WHERE id IN ('INT-001','INT-002','INT-003','INT-004') ORDER BY id").all().map((r) => r.id);
      assert.deepEqual(ids, ['INT-001', 'INT-002', 'INT-003', 'INT-004']);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM internships WHERE id BETWEEN ? AND ?').get('INT-101', 'INT-105').n, 5);
      const applicationTable = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='applications'").get().sql;
      assert.match(applicationTable, /UNIQUE\s*\(internship_id,\s*applicant_email\)/i);
      assert.match(applicationTable, /FOREIGN KEY\s*\(internship_id\)\s*REFERENCES\s+internships\(id\)/i);
    });

    await t.test('admin self-registration is blocked and existing login remains available', async () => {
      const signupPage = await fetch(`${base}/admin-signup.html`, { redirect: 'manual' });
      assert.equal(signupPage.status, 302);
      assert.equal(signupPage.headers.get('location'), '/admin-login.html');
      const publicSetup = await send('/api/admin/setup', 'POST', {
        username: 'attacker-admin', password: 'Unapproved-Password-2026!', confirm_password: 'Unapproved-Password-2026!'
      });
      assert.equal(publicSetup.status, 401);
      assert.equal(process.env.ADMIN_USERNAME, 'test-admin', 'public setup must not change configured credentials');

      const { token } = adminAuth.createSession('test-admin', 'admin');
      try {
        const authenticatedSetup = await request('/api/admin/setup', {
          method: 'POST',
          headers: { Cookie: `${adminAuth.COOKIE_NAME}=${token}` }
        });
        assert.equal(authenticatedSetup.status, 403, 'admin self-registration remains disabled after sign-in');
      } finally {
        adminAuth.revokeSession(token);
      }

      const validLogin = await send('/api/admin/login', 'POST', { username: 'test-admin', password: testPassword });
      assert.equal(validLogin.status, 200, 'environment-configured admin login remains functional');
    });

    await t.test('admin login, auth guards, public student application, logout, and expiry', async () => {
      const dashboard = await fetch(`${base}/admin.html`, { redirect: 'manual' });
      assert.equal(dashboard.status, 302);
      assert.equal(dashboard.headers.get('location'), '/admin-login.html');

      const payload = { id: testId, title: 'Protected Test Internship', domain: 'Testing', mode: 'Online', location: 'Remote', duration_weeks: 4, openings: 1 };
      assert.equal((await send('/api/internships', 'POST', payload)).status, 401);
      assert.equal((await send('/api/internships/INT-101', 'PUT', { ...payload, id: undefined })).status, 401);
      assert.equal((await request('/api/internships/INT-101', { method: 'DELETE' })).status, 401);
      assert.equal((await request('/api/applications')).status, 401);
      assert.equal((await request('/api/applications/7')).status, 401);
      assert.equal((await send('/api/applications/7', 'PUT', { internship_id: 'INT-001', applicant_name: 'Not allowed', applicant_email: 'nope@example.test' })).status, 401);
      assert.equal((await request('/api/applications/7', { method: 'DELETE' })).status, 401);

      const studentApplication = await send('/api/applications', 'POST', {
        internship_id: 'INT-001', applicant_name: 'Unauthenticated Student', applicant_email: publicStudentEmail
      });
      assert.equal(studentApplication.status, 201, 'student submission must remain public');

      const invalidLogin = await send('/api/admin/login', 'POST', { username: 'test-admin', password: 'wrong-password' });
      assert.equal(invalidLogin.status, 401);
      assert.equal((await send('/api/admin/login', 'POST', { username: '', password: '' })).status, 400);

      const { token: studentToken } = adminAuth.createSession('student', 'student');
      const forbidden = await request('/api/internships', { method: 'POST', body: JSON.stringify(payload), headers: { Cookie: `${adminAuth.COOKIE_NAME}=${studentToken}` } });
      assert.equal(forbidden.status, 403);
      adminAuth.revokeSession(studentToken);

      const login = await send('/api/admin/login', 'POST', { username: 'test-admin', password: testPassword });
      assert.equal(login.status, 200);
      assert.equal(login.body.success, true);
      adminCookie = login.headers.get('set-cookie').split(';')[0];
      assert.match(login.headers.get('set-cookie'), /HttpOnly/i);
      assert.match(login.headers.get('set-cookie'), /SameSite=Strict/i);
      assert.equal((await request('/api/admin/session')).status, 200);
      assert.equal((await fetch(`${base}/admin.html`, { headers: { Cookie: adminCookie }, redirect: 'manual' })).status, 200);

      const expiredSession = adminAuth.createSession('test-admin', 'admin', 1000, 1);
      assert.ok(adminAuth.lookupSession(expiredSession.token, 1999));
      assert.equal(adminAuth.lookupSession(expiredSession.token, 2000), null);
      const apiExpiry = adminAuth.createSession('test-admin', 'admin', Date.now(), 1);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const expiredResponse = await request('/api/admin/session', {
        headers: { Cookie: `${adminAuth.COOKIE_NAME}=${apiExpiry.token}` }
      });
      assert.equal(expiredResponse.status, 401);
      const rateLimitKey = `auth-test-${testId}`;
      for (let i = 0; i < 5; i += 1) adminAuth.recordLoginFailure(rateLimitKey, 5000);
      assert.equal(adminAuth.loginAllowed(rateLimitKey, 5001), false);
      adminAuth.clearLoginFailures(rateLimitKey);
      assert.equal(adminAuth.loginAllowed(rateLimitKey, 5001), true);
    });

    await t.test('internship list/detail, pagination, search, and CRUD/statuses', async () => {
      const page = await request('/api/internships?page=1&limit=3');
      assert.equal(page.status, 200);
      assert.equal(page.body.pagination.page, 1);
      assert.equal(page.body.pagination.limit, 3);
      assert.ok(page.body.pagination.total >= 9);
      assert.equal(page.body.data.length, 3);
      assert.equal((await request('/api/internships/INT-001')).body.data.mode, 'Remote');
      assert.equal((await request('/api/internships/does-not-exist')).status, 404);
      const searched = await request('/api/internships?search=Frontend%20Practice');
      assert.ok(searched.body.data.some((row) => row.id === 'INT-001'));

      const payload = { id: testId, title: 'API Test Internship', domain: 'Testing', mode: 'Remote', location: 'Remote', duration_weeks: 8, skills: ['HTTP'], openings: 2, applications_open: true, description: 'Automated test fixture' };
      const created = await send('/api/internships', 'POST', payload);
      assert.equal(created.status, 201);
      assert.equal(created.body.success, true);
      assert.equal(created.body.data.mode, 'Remote');
      const updated = await send(`/api/internships/${testId}`, 'PUT', { ...payload, title: 'Updated API Test Internship' });
      assert.equal(updated.status, 200);
      assert.equal(updated.body.data.title, 'Updated API Test Internship');
      const invalid = await send('/api/internships', 'POST', { ...payload, id: `${testId}-BAD`, mode: 'Teleporter' });
      assert.equal(invalid.status, 400);
      assert.equal(invalid.body.success, false);
      assert.ok(Array.isArray(invalid.body.error.details));
      const deleted = await request(`/api/internships/${testId}`, { method: 'DELETE' });
      assert.equal(deleted.status, 200);
      assert.equal((await request(`/api/internships/${testId}`)).status, 404);
      assert.equal((await send('/api/internships', 'POST', { ...payload, id: `${testId}-EMAIL`, title: '' })).status, 400);
    });

    await t.test('application validation, uniqueness, listing, detail, update, and delete', async () => {
      const payload = { internship_id: 'INT-001', applicant_name: 'API Suite', applicant_email: testEmail, current_year: '3rd Year', college_name: 'Test College', domain: 'Web Development', expected_graduation: '2027-06', why_join: 'Automated API suite application fixture.' };
      const created = await send('/api/applications', 'POST', payload);
      assert.equal(created.status, 201);
      const id = created.body.data.id;
      assert.equal((await send('/api/applications', 'POST', payload)).status, 409);
      assert.equal((await request(`/api/applications/${id}`)).body.data.applicant_email, testEmail);
      assert.ok((await request('/api/applications?search=API%20Suite')).body.data.some((row) => row.id === id));
      const updated = await send(`/api/applications/${id}`, 'PUT', { ...payload, applicant_name: 'Updated API Suite' });
      assert.equal(updated.body.data.applicant_name, 'Updated API Suite');
      assert.equal((await send('/api/applications', 'POST', { ...payload, applicant_email: 'invalid-email' })).status, 400);
      assert.equal((await send('/api/applications', 'POST', { ...payload, internship_id: 'missing-internship', applicant_email: `${testId}@foreign.test` })).status, 400);
      assert.equal((await request(`/api/applications/${id}`, { method: 'DELETE' })).status, 200);
      assert.equal((await request(`/api/applications/${id}`)).status, 404);
    });

    await t.test('logout revokes session; central 404 behavior and private files are handled', async () => {
      const logout = await request('/api/admin/logout', { method: 'POST' });
      assert.equal(logout.status, 200);
      assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
      adminCookie = '';
      assert.equal((await request('/api/admin/session')).status, 401);
      assert.equal((await send('/api/internships', 'POST', { title: 'After logout' })).status, 401);
      const missing = await request('/api/route-that-does-not-exist');
      assert.equal(missing.status, 404);
      assert.equal(missing.body.success, false);
      assert.equal((await fetch(`${base}/backend/database/internship_management.db`)).status, 404);
      assert.equal((await fetch(`${base}/backend/.env.example`)).status, 404);
      assert.equal((await fetch(`${base}/backend%2fdatabase%2finternship_management.db`)).status, 404);
    });

    await t.test('secure HTTP headers, rate-limit headers, SQL injection resilience, and invalid application validation', async () => {
      const healthResponse = await fetch(`${base}/api/health`);
      assert.equal(healthResponse.status, 200);
      assert.equal(healthResponse.headers.get('x-powered-by'), null);
      assert.equal(healthResponse.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(healthResponse.headers.get('x-frame-options'), 'DENY');
      assert.equal(healthResponse.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.match(healthResponse.headers.get('content-security-policy'), /default-src 'self'/);
      assert.match(healthResponse.headers.get('content-security-policy'), /frame-ancestors 'none'/);
      assert.ok(healthResponse.headers.get('ratelimit-limit'));
      assert.ok(healthResponse.headers.get('ratelimit-remaining'));

      // SQL injection payloads must not bypass filters, expose SQL errors, or mutate records.
      const beforeCount = db.prepare('SELECT COUNT(*) AS n FROM internships').get().n;
      const sqliSearch = await request(`/api/internships?search=${encodeURIComponent("' OR 1=1 --")}`);
      assert.equal(sqliSearch.status, 200);
      assert.equal(sqliSearch.body.data.length, 0);
      const wildcardSearch = await request(`/api/internships?search=${encodeURIComponent('%')}`);
      assert.equal(wildcardSearch.status, 200);
      assert.ok(wildcardSearch.body.data.length < beforeCount, 'escaped % must not act as a wildcard matching all rows');
      const sqliId = await request(`/api/internships/${encodeURIComponent("' OR '1'='1")}`);
      assert.equal(sqliId.status, 404);
      assert.equal((await request('/api/internships?search=a&search=b')).status, 400);
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM internships').get().n, beforeCount);

      // Valid full student application + case-insensitive duplicate rejection.
      const validPayload = {
        internship_id: 'INT-001',
        applicant_name: 'Valid Student',
        applicant_email: validStudentEmail,
        applicant_phone: '+91 9876543210',
        current_year: '3rd Year',
        college_name: 'National Institute of Technology',
        domain: 'Web Development',
        expected_graduation: '2027-06',
        why_join: 'I want to build secure full-stack web applications.'
      };
      const created = await send('/api/applications', 'POST', validPayload);
      assert.equal(created.status, 201);
      assert.equal(created.body.data.applicant_email, validStudentEmail);

      const duplicateUpper = await send('/api/applications', 'POST', {
        ...validPayload,
        applicant_email: `  ${validStudentEmail.toUpperCase()}  `
      });
      assert.equal(duplicateUpper.status, 409);
      assert.match(duplicateUpper.body.error.message, /already exists/i);

      // Closed internship (INT-004 has applications_open = 0) rejects new applications.
      const closedAttempt = await send('/api/applications', 'POST', {
        ...validPayload,
        internship_id: 'INT-004',
        applicant_email: `${testId.toLowerCase()}-closed@example.test`
      });
      assert.equal(closedAttempt.status, 409);
      assert.match(closedAttempt.body.error.message, /closed/i);

      // Invalid application fields return 400 with field-level details.
      const invalidApp = await send('/api/applications', 'POST', {
        internship_id: 'INT-001',
        applicant_name: 'A',
        applicant_email: 'a@b',
        applicant_phone: '9876543210',
        expected_graduation: '2027-13',
        why_join: 'Too short'
      });
      assert.equal(invalidApp.status, 400);
      assert.equal(invalidApp.body.success, false);
      const invalidFields = invalidApp.body.error.details.map((d) => d.field);
      for (const expectedField of ['applicant_name', 'applicant_email', 'applicant_phone', 'expected_graduation', 'why_join']) {
        assert.ok(invalidFields.includes(expectedField), `expected validation error for ${expectedField}`);
      }

      const nonStringPayload = await send('/api/applications', 'POST', {
        internship_id: 'INT-001',
        applicant_name: { injected: true },
        applicant_email: validStudentEmail
      });
      assert.equal(nonStringPayload.status, 400);
    });
  } finally {
    db.prepare('DELETE FROM applications WHERE applicant_email = ?').run(testEmail);
    db.prepare('DELETE FROM applications WHERE applicant_email = ?').run(publicStudentEmail);
    db.prepare('DELETE FROM applications WHERE applicant_email = ?').run(validStudentEmail);
    db.prepare('DELETE FROM applications WHERE applicant_email = ?').run(rateLimitEmail);
    db.prepare('DELETE FROM internships WHERE id LIKE ?').run(`${testId}%`);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('rate limiting protects application submissions, admin login, and general API endpoints', async () => {
  const limitedApp = app.createApp({ applicationMax: 2, adminAuthMax: 2, apiMax: 8 });
  const limitedServer = limitedApp.listen(0, '127.0.0.1');
  await new Promise((resolve) => limitedServer.once('listening', resolve));
  const base = `http://127.0.0.1:${limitedServer.address().port}`;
  const emailBase = `rl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  try {
    // 1. Application submission rate limit (limit = 2)
    for (let i = 1; i <= 2; i += 1) {
      const res = await fetch(`${base}/api/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          internship_id: 'INT-001',
          applicant_name: `Rate Limit Student ${i}`,
          applicant_email: `${emailBase}-${i}@example.test`
        })
      });
      assert.equal(res.status, 201);
    }
    const blockedApp = await fetch(`${base}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        internship_id: 'INT-001',
        applicant_name: 'Rate Limit Student 3',
        applicant_email: `${emailBase}-3@example.test`
      })
    });
    assert.equal(blockedApp.status, 429);
    const blockedAppBody = await blockedApp.json();
    assert.equal(blockedAppBody.success, false);
    assert.match(blockedAppBody.error.message, /too many application/i);

    // 2. Admin login rate limit (limit = 2)
    for (let i = 1; i <= 2; i += 1) {
      const res = await fetch(`${base}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'test-admin', password: 'wrong-password' })
      });
      assert.equal(res.status, 401);
    }
    const blockedLogin = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'test-admin', password: 'wrong-password' })
    });
    assert.equal(blockedLogin.status, 429);
    const blockedLoginBody = await blockedLogin.json();
    assert.equal(blockedLoginBody.success, false);
    assert.match(blockedLoginBody.error.message, /too many authentication/i);

    // 3. General API rate limit (6 requests already used above out of 8; 2 more succeed, 3rd hits 429)
    for (let i = 0; i < 2; i += 1) {
      const ok = await fetch(`${base}/api/internships?limit=1`);
      assert.equal(ok.status, 200);
    }
    const blockedApi = await fetch(`${base}/api/internships?limit=1`);
    assert.equal(blockedApi.status, 429);
    const blockedApiBody = await blockedApi.json();
    assert.equal(blockedApiBody.success, false);
    assert.match(blockedApiBody.error.message, /too many requests/i);
  } finally {
    db.prepare('DELETE FROM applications WHERE applicant_email LIKE ?').run(`${emailBase}-%`);
    limitedServer.closeAllConnections();
    await new Promise((resolve) => limitedServer.close(resolve));
  }
});

test('prior internship mode migration preserves internships and applications', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'internhub-migration-'));
  const tempDatabase = path.join(tempDir, 'legacy.db');
  const legacy = new Database(tempDatabase);
  legacy.pragma('foreign_keys = ON');
  legacy.exec(`
    CREATE TABLE internships (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, domain TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('Online', 'Offline', 'Hybrid')),
      location TEXT NOT NULL, duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
      skills TEXT, openings INTEGER NOT NULL DEFAULT 1 CHECK (openings > 0),
      applications_open INTEGER NOT NULL DEFAULT 1 CHECK (applications_open IN (0, 1)),
      description TEXT, qualification TEXT, stipend TEXT, metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT, updated_at TEXT
    );
    CREATE TABLE applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT, internship_id TEXT NOT NULL,
      applicant_name TEXT NOT NULL, applicant_email TEXT NOT NULL,
      applicant_phone TEXT, current_year TEXT, college_name TEXT, domain TEXT,
      expected_graduation TEXT, why_join TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (internship_id) REFERENCES internships(id) ON UPDATE CASCADE ON DELETE CASCADE,
      UNIQUE (internship_id, applicant_email)
    );
    INSERT INTO internships (id,title,domain,mode,location,duration_weeks) VALUES ('LEGACY-101','Legacy record','Testing','Online','Remote',4);
    INSERT INTO applications (internship_id,applicant_name,applicant_email) VALUES ('LEGACY-101','Legacy applicant','legacy@example.test');
  `);
  legacy.close();

  const databaseModule = require.resolve('../config/database');
  const previousPath = process.env.INTERNSHIP_DATABASE_PATH;
  let upgraded;
  try {
    process.env.INTERNSHIP_DATABASE_PATH = tempDatabase;
    delete require.cache[databaseModule];
    upgraded = require('../config/database');
    assert.equal(upgraded.prepare("SELECT title FROM internships WHERE id='LEGACY-101'").get().title, 'Legacy record');
    assert.equal(upgraded.prepare("SELECT applicant_email FROM applications WHERE internship_id='LEGACY-101'").get().applicant_email, 'legacy@example.test');
    upgraded.prepare("INSERT INTO internships (id,title,domain,mode,location,duration_weeks) VALUES ('LEGACY-REMOTE','Remote test','Testing','Remote','Remote',2)").run();
    assert.deepEqual(upgraded.pragma('foreign_key_check'), []);
  } finally {
    if (upgraded?.open) upgraded.close();
    if (previousPath === undefined) delete process.env.INTERNSHIP_DATABASE_PATH;
    else process.env.INTERNSHIP_DATABASE_PATH = previousPath;
    delete require.cache[databaseModule];
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
