'use strict';
// Who may do what. The server decides from a pass it signed itself, never from
// anything the page says about itself. A request that is not listed is refused.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PASSES = {
  recruiter: { label: 'Recruiter', can: ['read', 'move', 'reset', 'check'] },
  viewer: { label: 'Viewer', can: ['read', 'check'] },
};

const ID = '[A-Za-z0-9-]+';
const REQUESTS = [
  { method: 'GET', path: /^\/api\/applications$/, needs: 'read', says: 'Look at applications' },
  { method: 'GET', path: new RegExp(`^/api/applications/${ID}$`), needs: 'read', says: 'Look at an application' },
  { method: 'GET', path: /^\/api\/meta$/, needs: 'read', says: 'Look at the rules' },
  { method: 'GET', path: /^\/api\/history$/, needs: 'read', says: 'Look at past moves' },
  { method: 'GET', path: /^\/api\/log$/, needs: 'read', says: 'Look at the door log' },
  { method: 'PATCH', path: new RegExp(`^/api/applications/(${ID})/status$`), needs: 'move', says: 'Move an application' },
  { method: 'POST', path: /^\/api\/reset$/, needs: 'reset', says: 'Reset the data' },
  { method: 'POST', path: /^\/api\/checks$/, needs: 'check', says: 'Run the checks' },
];

const HOURS_8 = 8 * 60 * 60 * 1000;
const COOKIE = 'portal_pass';
const PASS_KEY_FILE = path.join(__dirname, '..', '.pass-key', 'key');

// The key that signs passes. On Vercel it is made during the build (see
// scripts/make-pass-key.js), so every copy of the server accepts the same passes.
// Elsewhere a new key is made at each start. It is never in the repository.
function passKey() {
  if (fs.existsSync(PASS_KEY_FILE)) return fs.readFileSync(PASS_KEY_FILE);
  if (process.env.VERCEL) throw new Error('The pass key is missing. The build must run scripts/make-pass-key.js.');
  return crypto.randomBytes(32);
}

// A pass is "role.until.id.signature". Changing any part breaks the signature.
function createPassDesk(key = passKey()) {
  const returned = new Map(); // id of a pass handed back -> when it would have expired
  const sign = (text) => crypto.createHmac('sha256', key).update(text).digest('hex');

  function read(req) {
    const none = { id: null, role: null };
    const found = new RegExp(`(?:^|;\\s*)${COOKIE}=([a-z]+)\\.(\\d{13})\\.([a-f0-9]{32})\\.([a-f0-9]{64})(?:;|$)`).exec(req.headers.cookie || '');
    if (!found) return none;
    const [, role, until, id, signature] = found;
    if (!crypto.timingSafeEqual(Buffer.from(sign(`${role}.${until}.${id}`)), Buffer.from(signature))) return none;
    if (!Object.hasOwn(PASSES, role) || Number(until) < Date.now() || returned.has(id)) return none;
    return { id, role, until: Number(until) };
  }

  function cancel(req) {
    const pass = read(req);
    if (!pass.id) return;
    for (const [id, until] of returned) if (until < Date.now()) returned.delete(id);
    returned.set(pass.id, pass.until);
  }

  const cookie = (req) => ({ httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/' });

  function give(req, res, role) {
    cancel(req);
    const text = `${role}.${Date.now() + HOURS_8}.${crypto.randomBytes(16).toString('hex')}`;
    res.cookie(COOKIE, `${text}.${sign(text)}`, { ...cookie(req), maxAge: HOURS_8 });
  }

  function drop(req, res) {
    cancel(req);
    res.clearCookie(COOKIE, cookie(req));
  }

  return { read, give, drop };
}

// Returns { ok } or { ok: false, status, body }.
function decide(role, method, path) {
  const rule = REQUESTS.find((r) => r.method === method && r.path.test(path));
  if (!role) {
    return { ok: false, rule, status: 401, body: { error: 'NO_PASS', message: 'You need a pass to do this.' } };
  }
  if (!rule) {
    return { ok: false, rule, status: 403, body: { error: 'NOT_ALLOWED', message: 'No pass opens this address.' } };
  }
  if (!PASSES[role].can.includes(rule.needs)) {
    const why = rule.needs === 'move' ? 'A Viewer pass can look, but cannot move applications.' : `A ${PASSES[role].label} pass cannot do this.`;
    return { ok: false, rule, status: 403, body: { error: 'NOT_ALLOWED', message: why } };
  }
  return { ok: true, rule };
}

module.exports = { PASSES, createPassDesk, decide };
