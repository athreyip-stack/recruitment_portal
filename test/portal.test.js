'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { runChecks } = require('../src/checks');

test('server checks', async (t) => {
  const { results } = await runChecks();
  assert.equal(results.length, 44);
  for (const r of results) {
    await t.test(`${r.id} ${r.name}`, () => assert.equal(r.observed, r.expected, r.evidence.join('\n')));
  }
});
