'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { runChecks } = require('../src/checks');

test('server checks', async (t) => {
  const { results } = await runChecks();
  assert.equal(results.length, 46);
  for (const r of results) {
    await t.test(`${r.id} ${r.name}`, () => assert.equal(r.observed, r.expected, r.evidence.join('\n')));
  }
});

test('live demo: a long session still fits in the cookie and keeps its data', async (t) => {
  const { createPortal } = require('../src/portal');
  const server = await new Promise((ok) => { const s = createPortal({ visitorCopies: true }).listen(0, '127.0.0.1', () => ok(s)); });
  t.after(() => { server.closeAllConnections(); server.close(); });
  const jar = {};
  const send = async (method, address, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${address}`, {
      method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map((c) => c.join('=')).join('; ') }, body: body && JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) { const [name, value] = c.split(';')[0].split('='); jar[name] = value; }
    return res.json();
  };
  await send('POST', '/api/pass', { role: 'recruiter' });
  for (let i = 0; i < 41; i += 1) await send('PATCH', '/api/applications/APPLICATION-0001/status', { status: i % 2 ? 'pending' : 'open' });
  assert.ok(jar.portal_work.length < 3900, `cookie has ${jar.portal_work.length} characters`);
  assert.equal((await send('GET', '/api/applications/APPLICATION-0001')).application.status, 'open');
  assert.ok((await send('GET', '/api/log')).items.length >= 5);
});
