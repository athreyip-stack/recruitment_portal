'use strict';
// Used by the live demo only. Vercel can run several copies of the server that
// share no memory, so each visitor's statuses and door log are kept in a signed
// cookie. The server ignores a cookie whose signature does not match.

const crypto = require('crypto');

const COOKIE = 'portal_work';
const LETTERS = { pending: 'p', open: 'o', closed: 'c' };
const STATUSES = Object.fromEntries(Object.entries(LETTERS).map(([k, v]) => [v, k]));
const MAX_COOKIE = 3600; // browsers drop cookies over about 4,000 characters

function createVisitorCopies(key) {
  const sign = (text) => crypto.createHmac('sha256', key).update(`work.${text}`).digest('hex');

  function load(req, store) {
    const found = new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]+)\\.([a-f0-9]{64})(?:;|$)`).exec(req.headers.cookie || '');
    if (!found || !crypto.timingSafeEqual(Buffer.from(sign(found[1])), Buffer.from(found[2]))) return [];
    const { statuses, log } = JSON.parse(Buffer.from(found[1], 'base64url').toString('utf8'));
    if (statuses.length !== store.applications.length) return [];
    store.applications.forEach((a, i) => { a.status = STATUSES[statuses[i]]; });
    store.history = log.filter((l) => l.allowed && l.from && l.to).reverse()
      .map((l) => ({ at: l.at, application_id: l.application_id, change: 'status', from: l.from, to: l.to }));
    return log;
  }

  function save(req, res, store, log) {
    const statuses = store.applications.map((a) => LETTERS[a.status]).join('');
    const kept = [...log];
    let text;
    do { text = Buffer.from(JSON.stringify({ statuses, log: kept })).toString('base64url'); } while (text.length > MAX_COOKIE && kept.pop());
    res.cookie(COOKIE, `${text}.${sign(text)}`, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/', maxAge: 8 * 60 * 60 * 1000 });
  }

  return { load, save };
}

module.exports = { createVisitorCopies };
