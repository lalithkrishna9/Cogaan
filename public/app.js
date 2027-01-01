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

// ========================================================
// Shared fx: loading placeholders, and the "score saved" cue.
// Tactile button press + row flash are handled in CSS alone.
// ========================================================
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Animate a number from its current textContent up to `to`
function countUp(el, to, ms = 600) {
  if (!el) return;
  to = Number(to) || 0;
  if (reducedMotion.matches) { el.textContent = to.toLocaleString('en-IN'); return; }
  const from = Number(String(el.textContent).replace(/[^\d.-]/g, '')) || 0, start = performance.now();
  (function step(t) {
    const p = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + (to - from) * e).toLocaleString('en-IN');
    if (p < 1) requestAnimationFrame(step);
  })(start);
}

// Old-TV-scanline loading placeholders
const skeletonRows = (n = 4) => Array.from({ length: n }, () => '<div class="skel skel-row"></div>').join('');
const skeletonBoard = (n = 6) => '<div class="skel skel-podium"></div>' + skeletonRows(n);
const skeletonCards = (n = 3) => `<div class="cards">${Array.from({ length: n }, () => '<div class="skel skel-card"></div>').join('')}</div>`;

// "+N" pixel score popup, a drawn tick and a few square gold pixels —
// the one moment that confirms a score actually landed.
function celebrate(x, y, label) {
  if (reducedMotion.matches) return;
  const wrap = document.createElement('div');
  wrap.className = 'fx-pop';
  wrap.style.cssText = `left:${x}px;top:${y}px`;
  wrap.innerHTML = '<svg class="tick" viewBox="0 0 52 52"><circle cx="26" cy="26" r="22"/><path d="M14 27l8 8 16-17"/></svg>' + (label ? `<span class="plus">${esc(label)}</span>` : '');
  document.body.appendChild(wrap);
  const colors = ['#f4b728', '#ffde7a', '#c08a3e'];
  for (let i = 0; i < 14; i++) {
    const c = document.createElement('i');
    c.className = 'confetti-bit';
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 80;
    c.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 30}px`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 800);
  }
  setTimeout(() => wrap.remove(), 1050);
}
