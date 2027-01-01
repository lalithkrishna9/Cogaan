const slug = new URLSearchParams(location.search).get('e');
const day = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const meta = e => esc([day(e.event_date), e.venue].filter(Boolean).join(', '));
const empty = t => `<p class="empty">${t}</p>`;
const initials = n => esc(n.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase());
let data, seen, changed = new Set(), firstDraw = true, prevMineRank;
const pinned = () => { try { return localStorage.getItem('me:' + slug); } catch { return null; } };

async function events() {
  $('#view').innerHTML = '<h1>Events</h1>' + skeletonCards();
  const [top, ...rest] = await api('/events');
  if (!top) return $('#view').innerHTML = '<h1>Events</h1>' + empty('No events yet. Check back soon.');
  const art = esc(top.poster || 'logo.png');
  $('#view').innerHTML = `<section class="hero"><img class="art" src="${art}" alt="${esc(top.name)} poster"><div><h1>${esc(top.name)}</h1><p>${meta(top)}</p><a class="cta" href="?e=${esc(top.slug)}">View leaderboard</a></div></section>` +
    (rest.length ? `<h2>More events</h2><div class="cards">${rest.map(e => `<a class="card" href="?e=${esc(e.slug)}"><img src="${esc(e.poster || 'logo.png')}" alt=""><b>${esc(e.name)}</b><span>${meta(e)}</span></a>`).join('')}</div>` : '');
}
function draw() {
  const { event, rows, frozen } = data, q = $('#q').value.trim().toLowerCase(), me = pinned();
  $('h1').textContent = event.name;
  $('#state').textContent = frozen ? 'Standings are frozen until the prizes are announced.' : 'Live. Tap your name below to keep your rank in view.';
  $('#state').className = frozen ? '' : 'live';
  const at = rows.findIndex(r => r.university_roll_number === me), mine = rows[at];
  const above = mine && rows.slice(0, at).reverse().find(r => r.total_points > mine.total_points);
  const meWasHidden = $('#me').hidden;
  $('#me').hidden = !mine || !event.results_published;
  if (mine) $('#me').innerHTML = `<span class="num">${mine.rank}</span><span class="who"><span class="line"><span class="name">Your rank</span><span class="leader"></span><span class="num">${mine.total_points}</span></span><small>${above ? `${above.total_points - mine.total_points} points behind ${esc(above.full_name)}` : 'You are in the lead'}</small></span>`;
  const found = q ? rows.filter(r => `${r.full_name} ${r.university_roll_number}`.toLowerCase().includes(q)) : rows.slice(3);
  $('#list').innerHTML = !event.results_published ? empty('Results are hidden for now.') : !rows.length ? empty('No players yet.') :
    (q ? '' : `<ol class="podium">${rows.slice(0, 3).map(r => `<li data-roll="${esc(r.university_roll_number)}"><span class="medal">${initials(r.full_name)}</span><b>${esc(r.full_name)}</b><span class="num">${r.total_points}</span><i>${r.rank}</i></li>`).join('')}</ol>`) +
    `<ol class="board">${found.map(r => { const own = r.university_roll_number === me; return `<li><button class="row${own ? ' mine' : ''}" aria-pressed="${own}" data-roll="${esc(r.university_roll_number)}"><span class="num">${r.rank}</span><span class="medal">${initials(r.full_name)}</span><span class="who"><span class="line"><span class="name">${esc(r.full_name)}</span><span class="leader"></span><span class="num">${r.total_points}</span></span><small>${esc(r.university_roll_number)}, games played: ${r.games_played}</small></span></button></li>`; }).join('')}</ol>` +
    (q && !found.length ? empty('No player matches that name or roll number.') : '');

  // flash anything whose points changed since the last tick
  if (changed.size) document.querySelectorAll('[data-roll]').forEach(el => { if (changed.has(el.dataset.roll)) el.classList.add('flash'); });

  // first paint: let the podium count up into place
  if (firstDraw && !q) {
    document.querySelectorAll('.podium .num').forEach(el => { const to = +el.textContent; el.textContent = '0'; countUp(el, to); });
    firstDraw = false;
  }
  // celebrate newly reaching the podium
  if (mine && mine.rank <= 3 && (prevMineRank === undefined || prevMineRank > 3)) {
    if (meWasHidden) { const n = $('#me').querySelectorAll('.num'); n[1] && countUp(n[1], mine.total_points); }
    const r = $('#me').getBoundingClientRect();
    celebrate(r.left + 36, r.top + r.height / 2, 'Top 3!');
  }
  prevMineRank = mine?.rank;
}
async function board() {
  try {
    const next = await api('/board/' + encodeURIComponent(slug)), text = JSON.stringify(next);
    if (text !== seen) {
      const prior = new Map((data?.rows || []).map(r => [r.university_roll_number, r.total_points]));
      changed = new Set(next.rows.filter(r => prior.has(r.university_roll_number) && prior.get(r.university_roll_number) !== r.total_points).map(r => r.university_roll_number));
      data = next; seen = text; draw();
    } else if (!data.frozen) $('#state').textContent = 'Live. Tap your name below to keep your rank in view.';
  } catch (e) { $('#state').className = ''; $('#state').textContent = data ? 'Connection lost. Showing the last scores.' : e.message; }
}
if (!slug) events().catch(e => $('#view').innerHTML = empty(esc(e.message)) + '<button onclick="location.reload()">Try again</button>');
else {
  $('#view').innerHTML = '<h1>Leaderboard</h1><p id="state">Loading scores</p><div class="tools"><input id="q" type="search" aria-label="Find a player" placeholder="Find your name or roll number"><button id="big" class="ghost">Big screen</button></div><div id="list">' + skeletonBoard() + '</div><div id="me" class="row" hidden></div>';
  $('#q').oninput = () => data && draw();
  $('#list').onclick = e => {
    const b = e.target.closest('[data-roll]'); if (!b || b.tagName !== 'BUTTON') return;
    try { localStorage.setItem('me:' + slug, pinned() === b.dataset.roll ? '' : b.dataset.roll); } catch { return; }
    draw();
  };
  $('#big').onclick = () => { document.body.classList.add('big'); document.documentElement.requestFullscreen?.(); };
  document.onfullscreenchange = () => { if (!document.fullscreenElement) document.body.classList.remove('big'); };
  board(); setInterval(board, 5000);
}
