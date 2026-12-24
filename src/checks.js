'use strict';
// The server checks. Each run starts a throwaway portal with a fresh copy of the
// original data and sends real HTTP requests to it, so the working copy is safe.
// The expected answers below are written by hand. They are NOT read from the
// portal's own rules, so a mistake in those rules makes a check fail.

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createPortal } = require('./portal');

const DATA = path.join(__dirname, '..', 'data', 'original');
const STATUSES = ['pending', 'open', 'closed'];
const SAMPLE = { pending: 'APPLICATION-0001', open: 'APPLICATION-0011', closed: 'APPLICATION-0004' };

// 200 = moved, 409 = the workflow has no such move, 403 = this pass may not, 401 = no pass
const EXPECTED_MOVES = {
  recruiter: {
    pending: { pending: 409, open: 200, closed: 200 },
    open: { pending: 200, open: 409, closed: 200 },
    closed: { pending: 409, open: 200, closed: 409 },
  },
  viewer: {
    pending: { pending: 403, open: 403, closed: 403 },
    open: { pending: 403, open: 403, closed: 403 },
    closed: { pending: 403, open: 403, closed: 403 },
  },
  none: {
    pending: { pending: 401, open: 401, closed: 401 },
    open: { pending: 401, open: 401, closed: 401 },
    closed: { pending: 401, open: 401, closed: 401 },
  },
};
const PASS_NAMES = { recruiter: 'Recruiter pass', viewer: 'Viewer pass', none: 'No pass' };

// With live = true, two servers share a key but no memory, like the live demo.
async function withPortal(work, dataDir = DATA, live = false) {
  const key = crypto.randomBytes(32);
  const servers = await Promise.all((live ? [1, 2] : [1]).map(() => new Promise((ok) => {
    const s = createPortal({ dataDir, workingFile: null, visitorCopies: live, key }).listen(0, '127.0.0.1', () => ok(s));
  })));
  const lines = [];

  async function send(method, address, { body, raw, cookie, headers = {}, server = 1 } = {}) {
    const base = `http://127.0.0.1:${servers[server - 1].address().port}`;
    const res = await fetch(base + address, {
      method,
      headers: { ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const json = JSON.parse(text);
    const extra = Object.keys(headers).length ? ` ${JSON.stringify(headers)}` : '';
    lines.push(`${live ? `Server ${server}: ` : ''}${method} ${address}${extra}${raw !== undefined ? ` ${raw}` : body !== undefined ? ` ${JSON.stringify(body)}` : ''} -> ${res.status} ${json.message || (json.items ? `${json.items.length} items` : json.application ? `status ${json.application.status}` : json.role !== undefined ? `pass ${json.role}` : 'ok')}`);
    return { status: res.status, body: json, text, cookie: res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
  }
  const take = async (role) => (role === 'none' ? undefined : (await send('POST', '/api/pass', { body: { role } })).cookie);
  // What the server really holds, read with a separate recruiter pass and left out of the evidence lines.
  const held = async (id) => {
    const keep = lines.length;
    const cookie = await take('recruiter');
    const { body } = await send('GET', '/api/applications', { cookie });
    lines.length = keep;
    if (id) { const s = body.items.find((a) => a.application_id === id).status; lines.push(`Stored status of ${id}: ${s}`); return s; }
    const counts = STATUSES.map((s) => body.items.filter((a) => a.status === s).length).join('/');
    lines.push(`Stored counts pending/open/closed: ${counts}`);
    return counts;
  };

  try { return { observed: await work({ send, take, held }), evidence: lines }; } finally {
    for (const s of servers) { s.closeAllConnections(); await new Promise((ok) => { s.close(ok); }); }
  }
}

function moveChecks() {
  const out = [];
  let n = 0;
  for (const pass of Object.keys(EXPECTED_MOVES)) for (const from of STATUSES) for (const to of STATUSES) {
    const want = EXPECTED_MOVES[pass][from][to];
    n += 1;
    out.push({
      id: `M${String(n).padStart(2, '0')}`, group: 'moves', pass, from, to, want,
      name: `${PASS_NAMES[pass]}: ${from} to ${to}`,
      expected: `${want}; stored status ${want === 200 ? to : from}`,
      run: () => withPortal(async ({ send, take, held }) => {
        const cookie = await take(pass);
        const { status } = await send('PATCH', `/api/applications/${SAMPLE[from]}/status`, { cookie, body: { status: to } });
        return `${status}; stored status ${await held(SAMPLE[from])}`;
      }),
    });
  }
  return out;
}

const MOVE = '/api/applications/APPLICATION-0001/status';
const hash = () => crypto.createHash('sha256').update(fs.readFileSync(path.join(DATA, 'practice-data.csv'))).digest('hex').slice(0, 12);

const ACCESS = [
  ['Read the list with no pass', '401; no application data in the answer', async ({ send }) => {
    const r = await send('GET', '/api/applications');
    return `${r.status}; ${r.text.includes('APPLICATION-') ? 'application data leaked' : 'no application data in the answer'}`;
  }],
  ['Use a made-up pass', '401; stored status pending', async ({ send, held }) => {
    const r = await send('PATCH', MOVE, { cookie: `portal_pass=recruiter.${Date.now() + 60000}.${'a'.repeat(32)}.${'b'.repeat(64)}`, body: { status: 'open' } });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Claim to be a recruiter without a pass', '401; stored status pending', async ({ send, held }) => {
    const r = await send('PATCH', `${MOVE}?role=recruiter`, { headers: { 'X-Role': 'recruiter' }, cookie: 'role=recruiter', body: { status: 'open' } });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Viewer claims to be a recruiter', '403; stored status pending', async ({ send, take, held }) => {
    const r = await send('PATCH', `${MOVE}?role=recruiter`, { cookie: await take('viewer'), headers: { 'X-Role': 'recruiter' }, body: { status: 'open' } });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Viewer edits the pass to say recruiter', '401; stored status pending', async ({ send, take, held }) => {
    const cookie = (await take('viewer')).replace('=viewer.', '=recruiter.');
    const r = await send('PATCH', MOVE, { cookie, body: { status: 'open' } });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Use a pass after handing it back', '401; stored status pending', async ({ send, take, held }) => {
    const cookie = await take('recruiter');
    await send('DELETE', '/api/pass', { cookie });
    const r = await send('PATCH', MOVE, { cookie, body: { status: 'open' } });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Viewer tries to reset the data', '403; counts still 9/10/5', async ({ send, take, held }) => {
    await send('PATCH', MOVE, { cookie: await take('recruiter'), body: { status: 'open' } });
    const r = await send('POST', '/api/reset', { cookie: await take('viewer') });
    return `${r.status}; counts still ${await held()}`;
  }],
  ['Ask for a pass that does not exist', '400; pass null', async ({ send }) => {
    const r = await send('POST', '/api/pass', { body: { role: 'admin' } });
    const after = await send('GET', '/api/pass', { cookie: r.cookie });
    return `${r.status}; pass ${after.body.role}`;
  }],
  ['Recruiter uses an address that is not on the list', '403; counts still 10/9/5', async ({ send, take, held }) => {
    const r = await send('POST', '/api/applications', { cookie: await take('recruiter'), body: { role: 'owner' } });
    return `${r.status}; counts still ${await held()}`;
  }],
  ['Viewer reads the list', '200; 24 applications', async ({ send, take }) => {
    const r = await send('GET', '/api/applications', { cookie: await take('viewer') });
    return `${r.status}; ${r.body.items.length} applications`;
  }],
  ['Live demo: a visitor edits their saved data', '200; stored status pending', async ({ send, take }) => {
    const pass = await take('recruiter');
    const moved = await send('PATCH', MOVE, { cookie: pass, body: { status: 'open' } });
    const [text, signature] = moved.cookie.replace('portal_work=', '').split('.');
    const edited = Buffer.from(Buffer.from(text, 'base64url').toString().replace('"statuses":"o', '"statuses":"c')).toString('base64url');
    const r = await send('GET', '/api/applications/APPLICATION-0001', { cookie: `${pass}; portal_work=${edited}.${signature}` });
    return `${r.status}; stored status ${r.body.application.status}`;
  }, 'live'],
];

const INPUT = [
  ['Normal input: read the supplied file', '200; 24 applications; 10/9/5', async ({ send, take, held }) => {
    const r = await send('GET', '/api/applications', { cookie: await take('recruiter') });
    return `${r.status}; ${r.body.items.length} applications; ${await held()}`;
  }],
  ['Missing input: move with no status', '400; stored status pending', async ({ send, take, held }) => {
    const r = await send('PATCH', MOVE, { cookie: await take('recruiter'), body: {} });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Empty input: move with a blank status', '400; stored status pending', async ({ send, take, held }) => {
    const r = await send('PATCH', MOVE, { cookie: await take('recruiter'), body: { status: '' } });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Unreadable request', '400; stored status pending', async ({ send, take, held }) => {
    const r = await send('PATCH', MOVE, { cookie: await take('recruiter'), raw: '{"status": ' });
    return `${r.status}; stored status ${await held('APPLICATION-0001')}`;
  }],
  ['Move an application that does not exist', '404; counts still 10/9/5', async ({ send, take, held }) => {
    const r = await send('PATCH', '/api/applications/APPLICATION-9999/status', { cookie: await take('recruiter'), body: { status: 'open' } });
    return `${r.status}; counts still ${await held()}`;
  }],
  ['Blank date in the source file', '200; date left blank', async ({ send, take }) => {
    const r = await send('GET', '/api/applications/APPLICATION-0003', { cookie: await take('recruiter') });
    return `${r.status}; date ${r.body.application.submitted_date ? 'was filled in' : 'left blank'}`;
  }, 'blank'],
  ['Original file after a move', '200; original file unchanged', async ({ send, take }) => {
    const before = hash();
    const r = await send('PATCH', MOVE, { cookie: await take('recruiter'), body: { status: 'open' } });
    return `${r.status}; original file ${hash() === before ? 'unchanged' : 'changed'}`;
  }],
  ['Live demo: move on one server, read from another', '200; stored status open; 1 line in the door log', async ({ send, take }) => {
    const pass = await take('recruiter');
    const moved = await send('PATCH', MOVE, { cookie: pass, body: { status: 'open' } });
    const cookie = `${pass}; ${moved.cookie}`;
    const r = await send('GET', '/api/applications/APPLICATION-0001', { cookie, server: 2 });
    const log = await send('GET', '/api/log', { cookie, server: 2 });
    return `${r.status}; stored status ${r.body.application.status}; ${log.body.items.length} line in the door log`;
  }, 'live'],
];

// A temporary copy of the data in which APPLICATION-0003 has no submitted date.
function blankDateCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portal-'));
  fs.cpSync(DATA, dir, { recursive: true });
  const file = path.join(dir, 'practice-data.csv');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('APPLICATION-0003,owner,pending,Submitted Date 3,', 'APPLICATION-0003,owner,pending,,'));
  return dir;
}

async function runChecks() {
  const blank = blankDateCopy();
  const listed = (rows, group, letter) => rows.map(([name, expected, work, kind], i) => ({
    id: `${letter}${String(i + 1).padStart(2, '0')}`, group, name, expected, run: () => withPortal(work, kind === 'blank' ? blank : DATA, kind === 'live'),
  }));
  const results = [];
  try {
    for (const check of [...moveChecks(), ...listed(ACCESS, 'access', 'A'), ...listed(INPUT, 'input', 'D')]) {
      const { run, ...row } = check;
      let answer;
      try { answer = await run(); } catch (err) { answer = { observed: `Check stopped: ${err.message}`, evidence: [] }; }
      results.push({ ...row, ...answer, passed: answer.observed === row.expected });
    }
  } finally { fs.rmSync(blank, { recursive: true, force: true }); }
  return { ran_at: new Date().toISOString(), results };
}

module.exports = { runChecks, blankDateCopy, EXPECTED_MOVES };
