const slug = new URLSearchParams(location.search).get('e');
const day = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const empty = t => `<p class="empty">${t}</p>`;
let data;
async function events() {
  const list = await api('/events');
  $('#view').innerHTML = '<h1>Events</h1>' + (list.length ? `<div class="cards">${list.map(e => `<a class="card" href="?e=${esc(e.slug)}"><img src="${esc(e.poster || 'logo.png')}" alt=""><b>${esc(e.name)}</b><span>${esc([day(e.event_date), e.venue].filter(Boolean).join(', '))}</span></a>`).join('')}</div>` : empty('No events yet. Check back soon.'));
}
function draw() {
  const { event, rows, frozen } = data, q = $('#q').value.trim().toLowerCase();
  $('h1').textContent = event.name;
  $('#state').textContent = frozen ? 'Standings are frozen until the prizes are announced.' : 'Updates every few seconds.';
  const found = q ? rows.filter(r => `${r.full_name} ${r.university_roll_number}`.toLowerCase().includes(q)) : rows.slice(3);
  $('#list').innerHTML = !event.results_published ? empty('Results are hidden for now.') : !rows.length ? empty('No players yet.') :
    (q ? '' : `<ol class="podium">${rows.slice(0, 3).map(r => `<li><b>${esc(r.full_name)}</b><span class="num">${r.total_points}</span><i>${r.rank}</i></li>`).join('')}</ol>`) +
    `<ol class="board">${found.map(r => `<li class="row"><span class="num">${r.rank}</span><span class="who">${esc(r.full_name)}<small>${esc(r.university_roll_number)}, games played: ${r.games_played}</small></span><span class="num">${r.total_points}</span></li>`).join('')}</ol>` +
    (q && !found.length ? empty('No player matches that name or roll number.') : '');
}
async function board() {
  try { data = await api('/board/' + encodeURIComponent(slug)); draw(); }
  catch (e) { $('#state').textContent = data ? 'Connection lost. Showing the last scores.' : e.message; }
}
if (!slug) events().catch(e => $('#view').innerHTML = empty(esc(e.message)) + '<button onclick="location.reload()">Try again</button>');
else {
  $('#view').innerHTML = '<h1>Leaderboard</h1><p id="state">Loading scores</p><div class="tools"><input id="q" type="search" aria-label="Find a player" placeholder="Find your name or roll number"><button id="big">Big screen</button></div><div id="list"></div>';
  $('#q').oninput = () => data && draw();
  $('#big').onclick = () => { document.body.classList.add('big'); document.documentElement.requestFullscreen?.(); };
  document.onfullscreenchange = () => { if (!document.fullscreenElement) document.body.classList.remove('big'); };
  board(); setInterval(board, 5000);
}
