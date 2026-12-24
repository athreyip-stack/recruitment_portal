// The floor plan: rooms are statuses, doors are moves.
import * as api from './api.js';
import { el, cap } from './api.js';

const $ = (s) => document.querySelector(s);
const ROOMS = ['pending', 'open', 'closed'];
const DOORS = [
  { from: 'pending', to: 'open', label: 'Start review', way: 'right', hall: '#hall-a' },
  { from: 'open', to: 'pending', label: 'Return to queue', way: 'left', hall: '#hall-a' },
  { from: 'pending', to: 'closed', label: 'Withdraw', way: 'down', hall: '#hall-b' },
  { from: 'closed', to: 'pending', label: 'No door to Pending', way: 'up', hall: '#hall-b', wall: true },
  { from: 'open', to: 'closed', label: 'Close', way: 'down', hall: '#hall-c' },
  { from: 'closed', to: 'open', label: 'Reopen', way: 'up', hall: '#hall-c' },
];
const TURN = { right: 0, down: 90, left: 180, up: 270 };

const state = { role: null, items: [], picked: null, log: [], result: null, busy: false };

const short = (id) => id.replace('APPLICATION-', '');
const article = (role) => (role === 'recruiter' ? 'Recruiter' : role === 'viewer' ? 'Viewer' : 'No pass');

// Choose the number of columns that fills the room with well-shaped desks.
function fit(box) {
  const n = box.children.length;
  if (!n) return;
  const { clientWidth: w, clientHeight: h } = box;
  let best = { score: Infinity, cols: 1 };
  for (let cols = 1; cols <= n; cols += 1) {
    const rows = Math.ceil(n / cols);
    const shape = Math.abs(Math.log((w / cols) / (h / rows) / 1.35));
    const score = shape + ((cols * rows - n) / n) * 0.9 + (w / cols < 76 ? 9 : 0);
    if (score < best.score) best = { score, cols, rows };
  }
  // Desks in a short last row are wider, so the room has no empty corner.
  const last = n - best.cols * (best.rows - 1);
  box.style.gridTemplateColumns = `repeat(${best.cols * last}, minmax(0, 1fr))`;
  [...box.children].forEach((d, i) => { d.style.gridColumn = `span ${i < n - last ? last : best.cols}`; });
  box.classList.toggle('tight', h / best.rows < 74);
}
export function fitRooms() { document.querySelectorAll('.desks').forEach(fit); }

const SHAPES = { owner: 'M2 2h10v10H2z', agent: 'M7 1a6 6 0 1 0 .01 0z', requester: 'M7 1l6.5 12H.5z' };
function icon(path, box = '0 0 14 14') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', box);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of [].concat(path)) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
function doorIcon(way) {
  const svg = icon(['M4 24V6', 'M4 6A18 18 0 0 1 22 24', 'M0 24h4M22 24h4'], '0 0 26 28');
  svg.setAttribute('class', 'door-icon');
  svg.style.transform = `rotate(${TURN[way]}deg)`;
  return svg;
}

function drawRooms() {
  const before = new Map([...document.querySelectorAll('.desk')].map((d) => [d.dataset.id, d.getBoundingClientRect()]));
  for (const room of ROOMS) {
    const box = $(`[data-room=${room}]`);
    const items = state.items.filter((a) => a.status === room);
    box.querySelector('h2').replaceChildren(cap(room), ...(state.role ? [el('span', {}, String(items.length))] : []));
    const desks = box.querySelector('.desks');
    box.classList.toggle('dark', !state.role);
    if (!state.role) { desks.style.gridTemplateColumns = ''; desks.replaceChildren(outside(room)); continue; }
    desks.replaceChildren(...items.map((a) => el('button', {
      type: 'button', class: 'desk', 'data-id': a.application_id, draggable: 'true',
      'aria-pressed': String(state.picked === a.application_id),
      'aria-label': `${a.application_id}, ${a.role}, ${a.status}`,
      onclick: () => pick(a.application_id),
      ondragstart: (e) => { e.dataTransfer.setData('text/plain', a.application_id); e.dataTransfer.effectAllowed = 'move'; },
    }, el('b', {}, short(a.application_id)), el('span', {}, icon(SHAPES[a.role]), cap(a.role)))));
    if (!items.length) desks.replaceChildren(el('p', { class: 'nobody' }, `No applications are ${room}.`));
    else fit(desks);
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const desk of document.querySelectorAll('.desk')) {
    const old = before.get(desk.dataset.id);
    if (!old) continue;
    const now = desk.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (!dx && !dy) continue;
    const far = desk.dataset.id === state.picked;
    if (far) desk.style.zIndex = 5;
    desk.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: far ? 520 : 260, easing: 'cubic-bezier(.3,.7,.2,1)' })
      .onfinish = () => { desk.style.zIndex = ''; };
  }
}

// Without a pass there is nothing to show, but each room has a real request to try.
function outside(room) {
  const tries = {
    pending: ['Look inside without a pass', () => attempt(() => api.getApplications(), 'Look at applications')],
    open: ['Move 0001 here without a pass', () => attempt(() => api.move('APPLICATION-0001', 'open'), 'Move an application', { to: 'open' })],
    closed: ['Reset the data without a pass', () => attempt(() => api.reset(), 'Reset the data')],
  };
  const [label, run] = tries[room];
  return el('div', { class: 'outside' },
    room === 'pending' ? el('p', {}, 'Choose a pass above to go in.') : null,
    el('button', { type: 'button', class: 'plain', onclick: run }, `Try it: ${label.charAt(0).toLowerCase()}${label.slice(1)}`));
}

function drawDoors() {
  const app = current();
  for (const id of ['#hall-a', '#hall-b', '#hall-c']) $(id).replaceChildren();
  for (const d of DOORS) {
    const near = app && app.status === d.from;
    const opens = near && !d.wall && state.role === 'recruiter';
    const look = d.wall ? 'wall' : opens ? 'can' : near ? 'locked' : 'idle';
    $(d.hall).append(el('button', {
      type: 'button', class: `door ${d.way} ${look}${near ? ' near' : ''}`, 'data-door': `${d.from}-${d.to}`,
      'aria-label': `${d.label}: ${d.from} to ${d.to}${look === 'locked' ? ', locked for your pass' : ''}`,
      onclick: () => (near ? go(app.application_id, d.to) : say('info', !state.role ? 'Choose a pass first.' : app ? `This way starts in ${cap(d.from)}. ${short(app.application_id)} is in ${cap(app.status)}.` : `Select an application in ${cap(d.from)} first.`)),
    }, d.wall ? null : doorIcon(d.way), el('span', {}, d.label, d.wall ? null : el('small', {}, `to ${cap(d.to)}`))));
  }
}

function drawSide() {
  const box = $('#result');
  box.className = `result ${state.result ? state.result.kind : 'info'}`;
  box.textContent = state.result ? state.result.text : hint();
  const a = current();
  $('#card').hidden = !a;
  if (a) {
    const row = (k, v) => [el('dt', {}, k), el('dd', {}, v)];
    $('#card').replaceChildren(
      el('h2', {}, a.application_id),
      el('dl', {}, ...row('Status', cap(a.status)), ...row('Role', cap(a.role)), ...row('Submitted', a.submitted_date || 'Missing'), ...row('Reviewer role', cap(a.reviewer_role))),
      el('button', { type: 'button', class: 'x', 'aria-label': 'Close details', onclick: () => pick(a.application_id) }, '×'),
    );
  }
  $('#log').replaceChildren(...(state.log.length ? state.log.map((l) => el('li', { class: l.allowed ? 'yes' : 'no' },
    el('div', {}, el('b', {}, l.allowed ? 'Allowed' : 'Refused'), el('span', {}, `${article(l.pass)}, ${new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`)),
    el('p', {}, describe(l)),
    l.allowed || !l.reason ? null : el('p', { class: 'why' }, l.reason.replace('The status was not changed. ', '')),
  )) : [el('li', { class: 'empty' }, 'Every attempt shows up here, allowed or refused.')]));
  $('#reset').hidden = state.role !== 'recruiter';
}
function describe(l) {
  if (l.application_id && l.from && l.to) return `${short(l.application_id)}: ${cap(l.from)} to ${cap(l.to)}`;
  if (l.application_id && l.to) return `${short(l.application_id)} to ${cap(l.to)}`;
  return l.action;
}
function hint() {
  if (!state.role) return 'You are outside. The server shares nothing until you choose a pass.';
  if (!state.picked) return state.role === 'viewer' ? 'Select an application, then try a door. A Viewer pass should be refused.' : 'Select an application, then choose a door. You can also drag it to a room.';
  return state.role === 'viewer' ? 'These doors are locked for a Viewer. Try one to see the refusal.' : 'Green doors are open to this application.';
}

const current = () => state.items.find((a) => a.application_id === state.picked) || null;
function say(kind, text) { state.result = { kind, text }; drawSide(); }
function pick(id) { state.picked = state.picked === id ? null : id; state.result = null; draw(); }
// Drawing replaces the buttons, so put the keyboard back where it was.
function draw() {
  const { door, id } = document.activeElement ? document.activeElement.dataset : {};
  drawRooms(); drawDoors(); drawSide();
  const again = door ? document.querySelector(`[data-door="${door}"]`) : id ? document.querySelector(`[data-id="${id}"]`) : null;
  if (again) again.focus({ preventScroll: true });
}

async function attempt(send, action, extra = {}) {
  const answer = await send();
  state.log.unshift({ at: new Date().toISOString(), pass: null, action, application_id: extra.to ? 'APPLICATION-0001' : null, to: extra.to, allowed: answer.ok, reason: answer.body.message });
  say(answer.ok ? 'yes' : 'no', answer.ok ? 'Allowed.' : `Refused. ${answer.body.message}`);
}

async function go(id, to) {
  if (state.busy) return;
  state.busy = true;
  const from = state.items.find((a) => a.application_id === id).status;
  const answer = await api.move(id, to);
  state.busy = false;
  state.result = answer.ok
    ? { kind: 'yes', text: `Allowed. ${short(id)} moved from ${cap(from)} to ${cap(to)}.` }
    : { kind: 'no', text: `Refused. ${answer.body.message.replace('The status was not changed. ', '')} ${short(id)} was not moved.` };
  if (answer.status === 401) return load();
  await refresh();
  const door = document.querySelector(`[data-door="${from}-${to}"]`);
  if (door && !answer.ok) door.classList.add('refused');
  else if (door) door.classList.add('passed');
  return undefined;
}

async function refresh() {
  const [list, log] = await Promise.all([api.getApplications(), api.getLog()]);
  if (list.ok) state.items = list.body.items;
  else state.result = { kind: 'no', text: list.body.message };
  if (log.ok) state.log = log.body.items;
  draw();
}

export async function load() {
  const pass = await api.getPass();
  state.role = pass.ok ? pass.body.role : null;
  document.querySelectorAll('.pass').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.pass || null) === state.role)));
  if (state.role) return refresh();
  Object.assign(state, { items: [], log: [], picked: null });
  if (!pass.ok) state.result = { kind: 'no', text: pass.body.message };
  return draw();
}

export function start() {
  document.querySelectorAll('.pass').forEach((b) => b.addEventListener('click', async () => {
    const answer = await api.takePass(b.dataset.pass);
    state.result = answer.ok ? null : { kind: 'no', text: answer.body.message };
    await load();
  }));
  $('#reset').addEventListener('click', async () => {
    const answer = await api.reset();
    state.picked = null;
    state.result = answer.ok ? { kind: 'yes', text: 'Allowed. The original data is back.' } : { kind: 'no', text: `Refused. ${answer.body.message}` };
    await refresh();
  });
  for (const room of document.querySelectorAll('.room')) {
    room.addEventListener('dragover', (e) => { if (state.role) { e.preventDefault(); room.classList.add('over'); } });
    room.addEventListener('dragleave', (e) => { if (!room.contains(e.relatedTarget)) room.classList.remove('over'); });
    room.addEventListener('drop', (e) => {
      e.preventDefault();
      room.classList.remove('over');
      const app = state.items.find((a) => a.application_id === e.dataTransfer.getData('text/plain'));
      if (!app || app.status === room.dataset.room) return;
      state.picked = app.application_id;
      go(app.application_id, room.dataset.room);
    });
  }
  new ResizeObserver(fitRooms).observe($('.plan'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.picked) pick(state.picked); });
  return load();
}
