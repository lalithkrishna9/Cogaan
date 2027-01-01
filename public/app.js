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
// Shared visual fx — ambience, loading skeletons, feedback
// ========================================================
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Ambient gold glow + grain, once per page
document.body.insertAdjacentHTML('afterbegin',
  '<div class="fx-bg" aria-hidden="true"><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i><div class="grain"></div></div><div class="cursor-glow" aria-hidden="true"></div>');

// Soft light that follows the cursor (desktop only, off-screen by default)
if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reducedMotion.matches) {
  const glow = $('.cursor-glow');
  let raf;
  addEventListener('pointermove', e => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      glow.style.setProperty('--cx', e.clientX + 'px');
      glow.style.setProperty('--cy', e.clientY + 'px');
      glow.classList.add('on');
    });
  }, { passive: true });
  addEventListener('pointerleave', () => glow.classList.remove('on'));
}

// Click ripple on every button / .cta
addEventListener('pointerdown', e => {
  if (reducedMotion.matches) return;
  const b = e.target.closest('button,.cta');
  if (!b) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  b.appendChild(s);
  setTimeout(() => s.remove(), 650);
});

// Animate a number from its current textContent up to `to`
function countUp(el, to, ms = 700) {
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

// Shimmering loading placeholders
const skeletonRows = (n = 4) => Array.from({ length: n }, () => '<div class="skel skel-row"></div>').join('');
const skeletonBoard = (n = 6) => '<div class="skel skel-podium"></div>' + skeletonRows(n);
const skeletonCards = (n = 3) => `<div class="cards">${Array.from({ length: n }, () => '<div class="skel skel-card"></div>').join('')}</div>`;

// Gold confetti burst + drawn checkmark + floating "+N" label — the "transaction" moment
function celebrate(x, y, label) {
  if (reducedMotion.matches) return;
  const wrap = document.createElement('div');
  wrap.className = 'fx-pop';
  wrap.style.cssText = `left:${x}px;top:${y}px`;
  wrap.innerHTML = '<svg class="tick" viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M14 27l8 8 16-17"/></svg>' + (label ? `<span class="plus">${esc(label)}</span>` : '');
  document.body.appendChild(wrap);
  const colors = ['#f2b824', '#ffe27a', '#b17d12', '#ffd666', '#caa154'];
  for (let i = 0; i < 18; i++) {
    const c = document.createElement('i');
    c.className = 'confetti-bit';
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 100;
    c.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--rot:${(Math.random() * 2 - 1) * 400}deg`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1000);
  }
  setTimeout(() => wrap.remove(), 1200);
}
