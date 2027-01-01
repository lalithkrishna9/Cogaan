let events, id, tab = 0, firstLoad = true;
function login() {
  $('#view').innerHTML = '<h1>Admin</h1><form><input name="pin" type="password" inputmode="numeric" placeholder="Admin PIN" required><button>Log in</button></form>';
  $('form').onsubmit = async e => { e.preventDefault(); await api('/admin/login', { pin: e.target.pin.value }); say(''); load(); };
}
const btn = (text, kind, item, body, on) => `<button class="ghost" aria-pressed="${!!on}" data-u="/${kind}/${item}" data-b='${JSON.stringify(body)}'>${text}</button>`;
const form = (path, fields, text) => `<form data-p="${path}">${fields}<button>${text}</button></form>`;
const field = (n, p) => `<input name="${n}" placeholder="${p}">`;
const row = (a, b) => `<div class="row"><span>${a}</span><span>${b}</span></div>`;
async function load() {
  if (firstLoad) { firstLoad = false; $('#view').innerHTML = '<h1>Control room</h1>' + skeletonRows(4); }
  try { events = await api('/admin/events'); } catch (e) { if (e.status === 401) return login(); throw e; }
  const ev = events.find(e => e.id === id) || events[0]; id = ev?.id;
  let html = `<h1>Control room</h1><select id="ev">${events.map(e => `<option value="${e.id}" ${e.id === id ? 'selected' : ''}>${esc(e.name)}</option>`)}</select>` + form('/events', field('name', 'New event name'), 'Create event');
  let d;
  if (ev) {
    d = await api('/admin/events/' + id);
    html += `<div class="tabs" role="tablist">${['Event', 'Scores', 'Volunteers', 'Games', 'Players'].map(t => `<button role="tab">${t}</button>`).join('')}</div><section>` + row('Scoring is ' + (ev.scoring_open ? 'open' : 'closed'), btn(ev.scoring_open ? 'Close scoring' : 'Open scoring', 'event', '', { scoring_open: !ev.scoring_open }))
      + row('Results are ' + (ev.results_published ? 'public' : 'hidden'), btn(ev.results_published ? 'Hide results' : 'Publish results', 'event', '', { results_published: !ev.results_published }))
      + row('Public board is ' + (ev.frozen_at ? 'frozen' : 'live'), btn(ev.frozen_at ? 'Unfreeze' : 'Freeze', 'event', '', { freeze: !ev.frozen_at }))
      + row(ev.archived ? 'Event is archived' : 'Event is listed', btn(ev.archived ? 'Unarchive' : 'Archive', 'event', '', { archived: !ev.archived }) + '<button id="details">Edit details</button>')
      + '<label>Poster (under 2 MB) <input type="file" id="poster" accept="image/png,image/jpeg,image/webp"></label>'
      + `<p>${['leaderboard', 'scores', 'backup'].map(t => `<a href="/api/admin/events/${id}/export/${t}">Download ${t}</a>`).join(' | ')}</p>`
      + '</section><section>' + '<h2>Scores</h2>' + d.scores.map(s => row(`${esc(s.players.full_name)}, ${esc(s.games.name)}: <b>${s.awarded_points}</b> by ${esc(s.volunteers.display_name)} ${s.status === 'accepted' ? '' : esc(s.status)}${s.flag_note ? '<br>Flag: ' + esc(s.flag_note) : ''}`,
        `<button data-edit="${s.id}">Edit</button> ` + btn(s.status === 'accepted' ? 'Void' : 'Restore', 'scores', s.id, { status: s.status === 'accepted' ? 'voided' : 'accepted' }))).join('')
      + '</section><section>' + '<h2>Volunteers</h2>' + d.volunteers.map(v => row(`${esc(v.volunteer_code)} ${esc(v.display_name)}`, btn(v.is_active ? 'Disable' : 'Enable', 'volunteers', v.id, { is_active: !v.is_active }) + btn('Log out', 'volunteers', v.id, {}) + `<button data-assign="${v.id}">Games</button>`)).join('')
      + form(`/events/${id}/volunteers`, field('code', 'Code') + field('name', 'Name') + field('pin', 'PIN, 4 to 8 digits'), 'Add or reset volunteer')
      + '</section><section>' + '<h2>Games</h2>' + d.games.map(g => row(`${esc(g.name)} (${g.scoring_status})`, ['open', 'paused', 'closed'].map(s => btn(s, 'games', g.id, { scoring_status: s }, s === g.scoring_status)).join('') + `<button data-game="${g.id}">Edit</button>` + btn(g.is_active ? 'Remove' : 'Restore', 'games', g.id, { is_active: !g.is_active }))).join('')
      + form(`/events/${id}/games`, field('name', 'Game name') + field('rules', 'Points ranges, optional: 0-100:10, 101-200:20'), 'Add game')
      + `</section><section><h2>Players (${d.players.length})</h2><input type="search" id="find" placeholder="Find a player">` + form(`/events/${id}/players`, '<textarea name="text" rows="5" placeholder="Paste from Excel: name, roll number, email, phone"></textarea>', 'Import players')
      + d.players.map(p => row(`${esc(p.players.full_name)} ${esc(p.players.university_roll_number)}`, btn(p.is_active ? 'Remove' : 'Restore', 'players', p.players.id, { is_active: !p.is_active }) + `<button data-player="${p.players.id}">Edit</button>`)).join('') + '</section>';
  }
  $('#view').innerHTML = html;
  const parts = document.querySelectorAll('section'), tabs = document.querySelectorAll('[role=tab]');
  const show = i => { tab = i; parts.forEach((s, j) => s.hidden = i !== j); tabs.forEach((t, j) => t.setAttribute('aria-selected', i === j)); };
  tabs.forEach((t, i) => t.onclick = () => show(i)); show(tab);
  if (ev) $('#find').oninput = e => parts[4].querySelectorAll('.row').forEach(r => r.hidden = !r.textContent.toLowerCase().includes(e.target.value.toLowerCase()));
  $('#ev').onchange = e => { id = e.target.value; load(); };
  const patch = async (u, b) => { await api(`/admin/events/${id}${u === '/event/' ? '' : u}`, b, 'PATCH'); load(); };
  document.querySelectorAll('[data-u]').forEach(b => b.onclick = () => patch(b.dataset.u, JSON.parse(b.dataset.b)));
  const each = (sel, fn) => document.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b.dataset));
  each('[data-edit]', async x => { const r = await ask('Change points', [['n', 'Points, 1 to 100']]); if (r && +r.n) patch('/scores/' + x.edit, { awarded_points: +r.n }); });
  each('#details', async () => { const r = await ask('Event details', [['name', 'Name', ev.name], ['venue', 'Venue', ev.venue], ['event_date', 'Date (YYYY-MM-DD)', ev.event_date]]); if (r) patch('/event/', r); });
  each('[data-game]', async x => {
    const g = d.games.find(g => g.id === x.game);
    const r = await ask('Edit game', [['name', 'Name', g.name], ['rules', 'Points ranges', g.scoring_rules.filter(r => r.is_active).map(r => `${r.minimum_score}-${r.maximum_score}:${r.points_awarded}`).join(', ')]]);
    if (r?.name) patch('/games/' + g.id, r);
  });
  each('[data-assign]', async x => {
    const v = d.volunteers.find(v => v.id === x.assign);
    const r = await ask(`Games for ${v.display_name}. ${d.games.map((g, i) => `${i + 1} is ${g.name}`).join(', ')}.`, [['a', 'Numbers, comma separated (blank for all)', d.games.map((g, i) => v.game_ids?.includes(g.id) ? i + 1 : '').filter(Boolean).join(',')]]);
    if (r) patch('/volunteers/' + v.id, { game_ids: r.a.split(',').map(n => d.games[n - 1]?.id).filter(Boolean) });
  });
  each('[data-player]', async x => {
    const p = d.players.find(p => p.players.id === x.player).players;
    const r = await ask('Edit player', [['full_name', 'Name', p.full_name], ['email', 'Email', p.university_email], ['mobile', 'Phone', p.mobile_number]]);
    if (r?.full_name) patch('/details/' + p.id, r);
  });
  if (ev) $('#poster').onchange = e => {
    const r = new FileReader();
    r.onload = async () => { await api(`/admin/events/${id}/poster`, { data: r.result }); say('Poster saved'); };
    if (e.target.files[0]) r.readAsDataURL(e.target.files[0]);
  };
  document.querySelectorAll('form[data-p]').forEach(f => f.onsubmit = async e => { e.preventDefault(); await api('/admin' + f.dataset.p, Object.fromEntries(new FormData(f))); say('Saved'); load(); });
}
load();
