const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const adminEnv = require('../config/admin-env');
const COOKIE_NAME = 'internhub_admin_session';
const sessions = new Map();
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;

function sessionTtlSeconds() {
  const value = Number(process.env.ADMIN_SESSION_TTL_SECONDS);
  return Number.isInteger(value) && value >= 1 && value <= 86400 ? value : 900;
}

function parseCookies(header = '') {
  const cookies = new Map();
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    try { cookies.set(key, decodeURIComponent(part.slice(index + 1).trim())); } catch (_) { /* ignore malformed cookie */ }
  }
  return cookies;
}

function getToken(req) {
  return parseCookies(req.headers.cookie).get(COOKIE_NAME) || '';
}

function createSession(username, role = 'admin', now = Date.now(), ttlSeconds = sessionTtlSeconds()) {
  for (const [existingToken, existingSession] of sessions) {
    if (existingSession.expiresAt <= now) sessions.delete(existingToken);
  }
  const token = crypto.randomBytes(32).toString('base64url');
  const session = { username, role, expiresAt: now + ttlSeconds * 1000 };
  sessions.set(token, session);
  return { token, session };
}

function lookupSession(token, now = Date.now()) {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= now) {
    sessions.delete(token);
    return null;
  }
  return session;
}

function revokeSession(token) {
  if (token) sessions.delete(token);
}

function loginAllowed(key, now = Date.now()) {
  for (const [attemptKey, attempt] of loginAttempts) {
    if (now - attempt.startedAt >= LOGIN_WINDOW_MS) loginAttempts.delete(attemptKey);
  }
  const attempt = loginAttempts.get(key);
  if (!attempt || now - attempt.startedAt >= LOGIN_WINDOW_MS) return true;
  return attempt.count < MAX_FAILED_LOGINS;
}

function recordLoginFailure(key, now = Date.now()) {
  const attempt = loginAttempts.get(key);
  if (!attempt || now - attempt.startedAt >= LOGIN_WINDOW_MS) loginAttempts.set(key, { count: 1, startedAt: now });
  else attempt.count += 1;
}

function clearLoginFailures(key) {
  loginAttempts.delete(key);
}

function cookieOptions(maxAge) {
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true') parts.push('Secure');
  return parts.join('; ');
}

function setSessionCookie(res, token, ttl) {
  res.setHeader('Set-Cookie', cookieOptions(ttl).replace(`${COOKIE_NAME}=`, `${COOKIE_NAME}=${encodeURIComponent(token)}`));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', cookieOptions(0));
}

function requireAdmin(req, res, next) {
  const session = lookupSession(getToken(req));
  if (!session) return res.status(401).json({ success: false, error: { message: 'Admin authentication required' } });
  if (session.role !== 'admin') return res.status(403).json({ success: false, error: { message: 'Admin permission required' } });
  req.adminSession = session;
  return next();
}

function protectDashboard(req, res, next) {
  const session = lookupSession(getToken(req));
  if (!session) return res.redirect(302, '/admin-login.html');
  if (session.role !== 'admin') return res.status(403).send('Admin permission required');
  return next();
}

function sameOrigin(req, res, next) {
  const origin = req.get('Origin');
  if (origin) {
    try {
      if (new URL(origin).host !== req.get('host')) {
        return res.status(403).json({ success: false, error: { message: 'Cross-origin admin request rejected' } });
      }
    } catch (_) {
      return res.status(403).json({ success: false, error: { message: 'Invalid request origin' } });
    }
  }
  return next();
}

function constantTimeTextMatch(left, right) {
  const a = crypto.createHash('sha256').update(String(left)).digest();
  const b = crypto.createHash('sha256').update(String(right)).digest();
  return crypto.timingSafeEqual(a, b);
}

async function verifyPassword(password, encodedHash) {
  const parts = String(encodedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !/^[a-f0-9]{32,128}$/i.test(parts[1]) || !/^[a-f0-9]{128}$/i.test(parts[2])) return false;
  const expected = Buffer.from(parts[2], 'hex');
  const actual = await scrypt(String(password), Buffer.from(parts[1], 'hex'), expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(actual, expected);
}

async function credentialsMatch(username, password) {
  const configuredUsername = process.env.ADMIN_USERNAME;
  const configuredHash = process.env.ADMIN_PASSWORD_HASH;
  if (!adminEnv.credentialsConfigured()) return null;
  const [usernameMatches, passwordMatches] = await Promise.all([
    Promise.resolve(constantTimeTextMatch(username, configuredUsername)),
    verifyPassword(password, configuredHash)
  ]);
  return usernameMatches && passwordMatches;
}

module.exports = {
  COOKIE_NAME,
  createSession,
  lookupSession,
  revokeSession,
  getToken,
  setSessionCookie,
  clearSessionCookie,
  requireAdmin,
  protectDashboard,
  sameOrigin,
  credentialsMatch,
  credentialsConfigured: adminEnv.credentialsConfigured,
  sessionTtlSeconds,
  loginAllowed,
  recordLoginFailure,
  clearLoginFailures
};
