const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let timer;
const say = m => { $('#msg').textContent = m; clearTimeout(timer); timer = setTimeout(() => $('#msg').textContent = '', 6000); };
// In-page dialog: resolves to the field values, or null on cancel
const ask = (title, fields = [], ok = 'Save') => new Promise(done => {
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${fields.map(([n, l, v]) => `<label>${esc(l)}<input name="${n}" value="${esc(v)}"></label>`).join('')}<div class="actions"><button value="ok">${esc(ok)}</button><button value="no" class="ghost" formnovalidate>Cancel</button></div></form>`;
  d.onclose = () => { done(d.returnValue === 'ok' ? Object.fromEntries(new FormData(d.firstChild)) : null); d.remove(); };
  document.body.append(d); d.showModal();
});
document.querySelectorAll('nav a').forEach(a => a.pathname === location.pathname && a.setAttribute('aria-current', 'page'));
async function api(url, body, method = body ? 'POST' : 'GET') {
  const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Request failed'), { status: r.status });
  return d;
}
addEventListener('unhandledrejection', e => say(e.reason.message));
