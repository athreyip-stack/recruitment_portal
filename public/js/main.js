import * as plan from './plan.js';
import * as report from './report.js';

function tab(name) {
  const page = name === 'report' ? 'report' : 'plan';
  document.querySelectorAll('.page').forEach((p) => { p.hidden = p.id !== `${page}-page`; });
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  if (page === 'report') report.show(); else plan.fitRooms();
}
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { window.location.hash = b.dataset.tab; }));
window.addEventListener('hashchange', () => tab(window.location.hash.slice(1)));
report.start();
await plan.start();
tab(window.location.hash.slice(1));
