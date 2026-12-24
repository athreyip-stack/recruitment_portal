// Requests to the server. Every answer comes back as { ok, status, body }.
async function call(method, address, body) {
  try {
    const res = await fetch(address, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, status: res.status, body: await res.json() };
  } catch {
    return { ok: false, status: 0, body: { message: 'The server did not answer. Check that it is running, then try again.' } };
  }
}
export const getPass = () => call('GET', '/api/pass');
export const takePass = (role) => (role ? call('POST', '/api/pass', { role }) : call('DELETE', '/api/pass'));
export const getApplications = () => call('GET', '/api/applications');
export const getLog = () => call('GET', '/api/log');
export const move = (id, status) => call('PATCH', `/api/applications/${encodeURIComponent(id)}/status`, { status });
export const reset = () => call('POST', '/api/reset');
export const getChecks = () => call('GET', '/api/checks');
export const runChecks = () => call('POST', '/api/checks');

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
