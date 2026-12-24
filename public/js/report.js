// The test report: every move with every pass, then access and input checks.
import * as api from './api.js';
import { el, cap } from './api.js';

const $ = (s) => document.querySelector(s);
const ROOMS = ['pending', 'open', 'closed'];
const PASS = { recruiter: 'Recruiter pass', viewer: 'Viewer pass', none: 'No pass' };
const MEANING = { 200: 'Moved', 409: 'No door', 403: 'Locked', 401: 'Outside' };
let data = null;
let picked = null;

function open(id) { picked = id; draw(); }

function button(check, cls, ...inside) {
  return el('button', { type: 'button', class: `${cls} ${check.passed ? '' : 'failed'}`, 'data-check': check.id, 'aria-pressed': String(picked === check.id), onclick: () => open(check.id) }, ...inside);
}

function grid(pass) {
  const rows = data.results.filter((r) => r.pass === pass);
  const cells = [el('span', { class: 'corner' }, 'From / to'), ...ROOMS.map((s) => el('span', { class: 'to' }, cap(s)))];
  for (const from of ROOMS) {
    cells.push(el('span', { class: 'from' }, cap(from)));
    for (const to of ROOMS) {
      const c = rows.find((r) => r.from === from && r.to === to);
      const code = Number(c.observed.slice(0, 3));
      cells.push(button(c, `cell c${code}`, el('b', {}, MEANING[code] || 'Error'), el('span', {}, `Code ${code}${c.passed ? '' : ', failed'}`)));
    }
  }
  return el('section', {}, el('h2', {}, PASS[pass]), el('div', { class: 'grid' }, ...cells));
}

function list(title, group) {
  return el('section', {}, el('h2', {}, title), el('div', { class: 'rows' }, ...data.results.filter((r) => r.group === group)
    .map((c) => button(c, 'row', el('span', {}, c.name), el('b', {}, c.passed ? 'Pass' : 'Fail')))));
}

function draw() {
  const { results, ran_at: at } = data;
  if (!results.length) {
    $('#score').textContent = 'No checks have been run yet. Choose a pass, then run them.';
    return;
  }
  const good = results.filter((r) => r.passed).length;
  $('#score').replaceChildren(el('b', {}, `${good} of ${results.length} checks passed`), ` on ${new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Each one sends a real request to a fresh copy of the data.`);
  $('#grids').replaceChildren(...Object.keys(PASS).map(grid));
  $('#lists').replaceChildren(list('Getting past the door', 'access'), list('Input and data', 'input'));
  const c = results.find((r) => r.id === picked) || results[0];
  picked = c.id;
  document.querySelectorAll('[data-check]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.check === picked)));
  $('#evidence').replaceChildren(
    el('div', { class: `result ${c.passed ? 'yes' : 'no'}` }, `${c.id} ${c.passed ? 'passed' : 'failed'}`),
    el('section', { class: 'card' }, el('h2', {}, c.name), el('dl', { class: 'stack' }, el('dt', {}, 'Expected'), el('dd', {}, c.expected), el('dt', {}, 'Observed'), el('dd', {}, c.observed))),
    el('section', { class: 'log' }, el('h2', {}, 'Evidence'), el('ol', {}, ...c.evidence.map((line) => el('li', { class: 'line' }, line)))),
  );
}

export async function show() {
  const answer = await api.getChecks();
  if (!answer.ok) { $('#score').textContent = answer.body.message; return; }
  data = answer.body;
  draw();
}

export function start() {
  $('#run').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Running checks';
    const answer = await api.runChecks();
    b.disabled = false;
    b.textContent = 'Run checks again';
    if (answer.ok) { data = answer.body; draw(); } else $('#score').textContent = `The checks did not run. ${answer.body.message}`;
  });
}
