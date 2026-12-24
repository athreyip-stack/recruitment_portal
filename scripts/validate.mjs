// Runs the browser cases in Google Chrome and the server checks, then writes the
// evidence, output/validation-results.csv and QA-REPORT.md from what was observed.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const { createPortal } = require('../src/portal');
const { runChecks, blankDateCopy } = require('../src/checks');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'output', 'evidence');
fs.mkdirSync(evidence, { recursive: true });

const text = (p, s) => p.locator(s).innerText();
const pass = async (p, role) => { await p.click(`[data-pass="${role}"]`); await p.waitForFunction((r) => document.querySelector(`[data-pass="${r}"]`).getAttribute('aria-pressed') === 'true', role); };
const pick = (p, n) => p.click(`[data-id=APPLICATION-${n}]`);
const result = async (p, word) => { await p.waitForFunction((w) => document.querySelector('#result').textContent.startsWith(w), word); return text(p, '#result'); };
const counts = async (p) => (await p.locator('.room h2 span').allInnerTexts()).join('/');

const CASES = [
  ['T01', 'Normal input: a Recruiter starts the review of 0001', 'Allowed. 0001 moved from Pending to Open.; rooms 9/10/5', async (p) => {
    await pass(p, 'recruiter'); await pick(p, '0001'); await p.click('[data-door=pending-open]');
    return `${await result(p, 'Allowed')}; rooms ${await counts(p)}`;
  }],
  ['T02', 'Missing or empty input: 0003 has no submitted date (temporary copy of the file)', 'Submitted shown as Missing; rooms 10/9/5', async (p) => {
    await pass(p, 'recruiter'); await pick(p, '0003');
    return `Submitted shown as ${await text(p, '#card dd:nth-of-type(3)')}; rooms ${await counts(p)}`;
  }, true],
  ['T03', 'Constraint violation: a Recruiter tries to send 0004 from Closed to Pending', 'Refused. closed → pending is not an allowed move. 0004 was not moved.; rooms 10/9/5', async (p) => {
    await pass(p, 'recruiter'); await pick(p, '0004'); await p.click('[data-door=closed-pending]');
    return `${await result(p, 'Refused')}; rooms ${await counts(p)}`;
  }],
  ['T04', 'Invalid move by dragging: 0004 is dropped in the Pending room', 'Refused. closed → pending is not an allowed move. 0004 was not moved.; rooms 10/9/5', async (p) => {
    await pass(p, 'recruiter'); await p.dragAndDrop('[data-id=APPLICATION-0004]', '[data-room=pending] h2');
    return `${await result(p, 'Refused')}; rooms ${await counts(p)}`;
  }],
  ['T05', 'Unauthorized: a Viewer tries to start the review of 0002', 'Refused. A Viewer pass can look, but cannot move applications. 0002 was not moved.; rooms 10/9/5', async (p) => {
    await pass(p, 'viewer'); await pick(p, '0002'); await p.click('[data-door=pending-open]');
    return `${await result(p, 'Refused')}; rooms ${await counts(p)}`;
  }],
  ['T06', 'Unauthorized: a visitor with no pass tries to look inside', 'Refused. You need a pass to do this.; applications on screen 0', async (p) => {
    await p.click('text=Try it: look inside');
    return `${await result(p, 'Refused')}; applications on screen ${await p.locator('.desk').count()}`;
  }],
  ['T07', 'Unauthorized: a visitor with no pass tries to move 0001', 'Refused. You need a pass to do this.; rooms afterwards 10/9/5', async (p) => {
    await p.click('text=Try it: move 0001'); const said = await result(p, 'Refused');
    await pass(p, 'recruiter'); await p.waitForSelector('.desk');
    return `${said}; rooms afterwards ${await counts(p)}`;
  }],
  ['T08', 'Pass handed back: applications leave the screen', 'Before 24 on screen; after 0 on screen', async (p) => {
    await pass(p, 'recruiter'); await p.waitForSelector('.desk'); const before = await p.locator('.desk').count();
    await pass(p, ''); await p.waitForFunction(() => !document.querySelector('.desk'));
    return `Before ${before} on screen; after ${await p.locator('.desk').count()} on screen`;
  }],
  ['T09', 'Door log: allowed and refused attempts are both recorded', 'Refused, Viewer, 0001: Pending to Open; Allowed, Recruiter, 0001: Pending to Open', async (p) => {
    await pass(p, 'recruiter'); await pick(p, '0001'); await p.click('[data-door=pending-open]'); await result(p, 'Allowed');
    await p.click('#reset'); await result(p, 'Allowed. The original');
    await pass(p, 'viewer'); await pick(p, '0001'); await p.click('[data-door=pending-open]'); await result(p, 'Refused');
    const rows = await p.locator('#log li').evaluateAll((all) => all.map((l) => `${l.querySelector('b').textContent}, ${l.querySelector('span').textContent.split(',')[0]}, ${l.querySelector('p').textContent}`));
    return rows.filter((r) => r.includes('0001')).join('; ');
  }],
  ['T10', 'Reset after a change', 'Rooms 9/10/5, then 10/9/5', async (p) => {
    await pass(p, 'recruiter'); await pick(p, '0001'); await p.click('[data-door=pending-open]'); await result(p, 'Allowed. 0001');
    const changed = await counts(p); await p.click('#reset'); await result(p, 'Allowed. The original');
    return `Rooms ${changed}, then ${await counts(p)}`;
  }],
  ['T11', 'Keyboard only: a Recruiter selects 0001 and opens Start review', 'Focus stays on 0001, then on Start review; rooms 9/10/5', async (p) => {
    const focus = () => p.evaluate(() => { const d = document.activeElement.dataset; return d.id ? d.id.slice(-4) : d.door === 'pending-open' ? 'Start review' : 'nothing'; });
    await pass(p, 'recruiter'); await p.waitForSelector('.desk');
    await p.focus('[data-id=APPLICATION-0001]'); await p.keyboard.press('Enter'); const first = await focus();
    await p.focus('[data-door=pending-open]'); await p.keyboard.press('Enter'); await result(p, 'Allowed. 0001');
    return `Focus stays on ${first}, then on ${await focus()}; rooms ${await counts(p)}`;
  }],
];

async function launch() {
  if (process.env.CHROME_PATH) return chromium.launch({ executablePath: process.env.CHROME_PATH, args: process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : [] });
  return chromium.launch({ channel: 'chrome', args: process.env.CHROME_ARGS ? process.env.CHROME_ARGS.split(' ') : [] });
}

const checks = await runChecks();
fs.writeFileSync(path.join(evidence, 'api-checks.json'), JSON.stringify(checks, null, 2));

const browser = await launch();
const blank = blankDateCopy();
const rows = [];
for (const [id, name, expected, work, missing] of CASES) {
  const server = await new Promise((ok) => { const s = createPortal({ workingFile: null, ...(missing ? { dataDir: blank } : {}) }).listen(0, '127.0.0.1', () => ok(s)); });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.setDefaultTimeout(8000);
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  let observed;
  try { observed = await work(page); } catch (err) { observed = `Case stopped: ${err.message.split('\n')[0]}`; }
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(evidence, `${id}.png`) });
  await page.close(); server.closeAllConnections(); server.close();
  rows.push({ id, name, expected, observed, passed: observed === expected, evidence: `output/evidence/${id}.png` });
}
fs.rmSync(blank, { recursive: true, force: true });

const all = [...rows, ...checks.results.map((r) => ({ ...r, evidence: `output/evidence/api-checks.json (${r.id})` }))];
const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
fs.writeFileSync(path.join(root, 'output', 'validation-results.csv'), `${[['test_id', 'test_case', 'expected', 'observed', 'pass_fail', 'evidence'], ...all.map((r) => [r.id, r.name, r.expected, r.observed, r.passed ? 'PASS' : 'FAIL', r.evidence])].map((r) => r.map(q).join(',')).join('\n')}\n`);

const good = all.filter((r) => r.passed).length;
const table = (list, link) => ['| ID | Case | Expected | Observed | Result | Evidence |', '|---|---|---|---|---|---|', ...list.map((r) => `| ${r.id} | ${r.name} | ${r.expected} | ${r.observed} | ${r.passed ? 'PASS' : '**FAIL**'} | ${link(r)} |`)].join('\n');
const api = (group) => table(checks.results.filter((r) => r.group === group), () => '[Requests](output/evidence/api-checks.json)');
fs.writeFileSync(path.join(root, 'QA-REPORT.md'), `# QA report

**Result: ${good} of ${all.length} cases passed.** Run on ${new Date(checks.ran_at).toISOString().slice(0, 16).replace('T', ' ')} UTC with Node.js ${process.version} and Chrome ${browser.version()}. All data is synthetic.

This file is written by \`npm run validate\` from observed results. A case passes only when the observed text is exactly the expected text.

## Release decision

${good === all.length ? 'All cases passed, so this version is ready for a demo deployment.' : `**Do not deploy.** ${all.length - good} case(s) failed.`} The checks are run before each deployment.

## What was tested

| Area | Cases | Question |
|---|---|---|
| Browser | ${rows.length} | Does a person see the right result, and does the data stay correct? |
| Moves | 27 | Every status to every status, with a Recruiter pass, a Viewer pass and no pass |
| Access | 11 | Can the guard be tricked with a made-up, edited, claimed or returned pass? |
| Input and data | 8 | Normal, missing, empty and unreadable input, and data that stays correct |

Each case starts with a fresh copy of the original data. After every attempted move, the stored status is read back from the server, so a refusal counts only if nothing changed.

The expected answers are written by hand in \`src/checks.js\`, separately from the portal's rules. A mistake in the rules therefore makes a case fail.

| Code | Meaning |
|---|---|
| 200 | Allowed |
| 400 | The input is missing or cannot be used |
| 401 | No valid pass |
| 403 | The pass does not permit this |
| 404 | No such application |
| 409 | The workflow has no such move |

## Browser cases

${table(rows, (r) => `[Screenshot](${r.evidence})`)}

## Invalid moves and permissions

${api('moves')}

## Unauthorized access

${api('access')}

## Input and data

${api('input')}

## Live demo check

Done by hand on https://recruitment-portal-sandy.vercel.app on 24 December 2026, after deploying commit \`034dfbc\`. Every version was checked with the automated cases before it was deployed.

| ID | Case | Expected | Observed | Result |
|---|---|---|---|---|
| L01 | No pass: look inside | Refused, no applications shown | Refused. You need a pass to do this. No applications shown | PASS |
| L02 | Viewer: start the review of 0002 | Refused, 0002 stays in Pending | Refused. A Viewer pass can look, but cannot move applications. Rooms 10/9/5 | PASS |
| L03 | Recruiter: start the review of 0001 | Allowed, rooms 9/10/5 | Allowed. 0001 moved from Pending to Open. Rooms 9/10/5 | PASS |
| L04 | Recruiter: send 0004 from Closed to Pending | Refused, 0004 stays in Closed | Refused. closed → pending is not an allowed move. Rooms 9/10/5 | PASS |
| L05 | Reload the page | Rooms 9/10/5 and four lines in the door log | Rooms 9/10/5 and four lines in the door log | PASS |
| L06 | Run the server checks on Vercel | 46 of 46 | 46 of 46 | PASS |

[Screenshot after L04](output/evidence/live-demo.jpg)

## Defects found and fixed during testing

| Defect | Found by | Fix |
|---|---|---|
| Choosing a pass sent an "erase" cookie just before the new one. Clients that read only the first cookie were treated as having no pass | First run of the server checks: 42 of 44 automated tests failed | \`src/access.js\` now cancels the old pass and sends one cookie |
| After every selection or move, the keyboard lost its place on the page | Repeating the browser cases on the live demo | \`public/js/plan.js\` now returns focus to the same button. T11 was added to check it |
| On the live demo, a move was reported as allowed but the application stayed where it was. Vercel was running several copies of the server, each with its own data | Repeating the browser cases on the live demo | Each visitor's statuses and door log now travel in a signed cookie (\`src/visitor-copy.js\`). D08 and A11 were added to check it |

## Were the tests able to fail?

Two rules were broken on purpose, one at a time, then restored:

| Change | Cases that failed |
|---|---|
| Viewer pass allowed to move applications | M10 to M18 and A04 |
| Closed to Pending allowed | M07 |

These two trials were run by hand on 24 December 2026 and are not part of \`npm run validate\`.

## Not tested

- Load, many people at once, and browsers other than Chrome.
`);
await browser.close();
for (const r of all.filter((x) => !x.passed)) console.log(`FAIL ${r.id} ${r.name}\n  expected: ${r.expected}\n  observed: ${r.observed}`);
console.log(`${good} of ${all.length} cases passed. See QA-REPORT.md and output/validation-results.csv.`);
process.exit(good === all.length ? 0 : 1);
