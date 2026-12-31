let events, id;
function login() {
  $('#view').innerHTML = '<h1>Admin</h1><form><input name="pin" type="password" inputmode="numeric" placeholder="Admin PIN" required><button>Log in</button></form>';
  $('form').onsubmit = async e => { e.preventDefault(); await api('/admin/login', { pin: e.target.pin.value }); say(''); load(); };
}
const btn = (text, kind, item, body) => `<button data-u="/${kind}/${item}" data-b='${JSON.stringify(body)}'>${text}</button>`;
const form = (path, fields, text) => `<form data-p="${path}">${fields}<button>${text}</button></form>`;
const field = (n, p) => `<input name="${n}" placeholder="${p}">`;
const row = (a, b) => `<div class="row"><span>${a}</span><span>${b}</span></div>`;
async function load() {
  try { events = await api('/admin/events'); } catch (e) { if (e.status === 401) return login(); throw e; }
  const ev = events.find(e => e.id === id) || events[0]; id = ev?.id;
  let html = `<h1>Control room</h1><select id="ev">${events.map(e => `<option value="${e.id}" ${e.id === id ? 'selected' : ''}>${esc(e.name)}</option>`)}</select>` + form('/events', field('name', 'New event name'), 'Create event');
  let d;
  if (ev) {
    d = await api('/admin/events/' + id);
    html += row('Scoring is ' + (ev.scoring_open ? 'open' : 'closed'), btn(ev.scoring_open ? 'Close scoring' : 'Open scoring', 'event', '', { scoring_open: !ev.scoring_open }))
      + row('Results are ' + (ev.results_published ? 'public' : 'hidden'), btn(ev.results_published ? 'Hide results' : 'Publish results', 'event', '', { results_published: !ev.results_published }))
      + row('Public board is ' + (ev.frozen_at ? 'frozen' : 'live'), btn(ev.frozen_at ? 'Unfreeze' : 'Freeze', 'event', '', { freeze: !ev.frozen_at }))
      + row(ev.archived ? 'Event is archived' : 'Event is listed', btn(ev.archived ? 'Unarchive' : 'Archive', 'event', '', { archived: !ev.archived }) + '<button id="details">Edit details</button>')
      + '<label>Poster (under 2 MB) <input type="file" id="poster" accept="image/png,image/jpeg,image/webp"></label>'
      + `<p>${['leaderboard', 'scores', 'backup'].map(t => `<a href="/api/admin/events/${id}/export/${t}">Download ${t}</a>`).join(' | ')}</p>`
      + '<h2>Scores</h2>' + d.scores.map(s => row(`${esc(s.players.full_name)}, ${esc(s.games.name)}: <b>${s.awarded_points}</b> by ${esc(s.volunteers.display_name)} ${s.status === 'accepted' ? '' : esc(s.status)}${s.flag_note ? '<br>Flag: ' + esc(s.flag_note) : ''}`,
        `<button data-edit="${s.id}">Edit</button> ` + btn(s.status === 'accepted' ? 'Void' : 'Restore', 'scores', s.id, { status: s.status === 'accepted' ? 'voided' : 'accepted' }))).join('')
      + '<h2>Volunteers</h2>' + d.volunteers.map(v => row(`${esc(v.volunteer_code)} ${esc(v.display_name)}`, btn(v.is_active ? 'Disable' : 'Enable', 'volunteers', v.id, { is_active: !v.is_active }) + btn('Log out', 'volunteers', v.id, {}) + `<button data-assign="${v.id}">Games</button>`)).join('')
      + form(`/events/${id}/volunteers`, field('code', 'Code') + field('name', 'Name') + field('pin', 'PIN, 4 to 8 digits'), 'Add or reset volunteer')
      + '<h2>Games</h2>' + d.games.map(g => row(`${esc(g.name)} (${g.scoring_status})`, ['open', 'paused', 'closed'].map(s => btn(s, 'games', g.id, { scoring_status: s })).join('') + `<button data-game="${g.id}">Edit</button>` + btn(g.is_active ? 'Remove' : 'Restore', 'games', g.id, { is_active: !g.is_active }))).join('')
      + form(`/events/${id}/games`, field('name', 'Game name') + field('rules', 'Points ranges, optional: 0-100:10, 101-200:20'), 'Add game')
      + `<h2>Players (${d.players.length})</h2>` + form(`/events/${id}/players`, '<textarea name="text" rows="5" placeholder="Paste from Excel: name, roll number, email, phone"></textarea>', 'Import players')
      + d.players.map(p => row(`${esc(p.players.full_name)} ${esc(p.players.university_roll_number)}`, btn(p.is_active ? 'Remove' : 'Restore', 'players', p.players.id, { is_active: !p.is_active }) + `<button data-player="${p.players.id}">Edit</button>`)).join('');
  }
  $('#view').innerHTML = html;
  $('#ev').onchange = e => { id = e.target.value; load(); };
  const patch = async (u, b) => { await api(`/admin/events/${id}${u === '/event/' ? '' : u}`, b, 'PATCH'); load(); };
  document.querySelectorAll('[data-u]').forEach(b => b.onclick = () => patch(b.dataset.u, JSON.parse(b.dataset.b)));
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const n = +prompt('New points (1 to 100)'); if (n) patch('/scores/' + b.dataset.edit, { awarded_points: n }); });
  const each = (sel, fn) => document.querySelectorAll(sel).forEach(b => b.onclick = () => fn(b.dataset));
  each('#details', () => { const name = prompt('Name', ev.name); if (name === null) return; patch('/event/', { name, venue: prompt('Venue', ev.venue || ''), event_date: prompt('Date, YYYY-MM-DD', ev.event_date || '') }); });
  each('[data-game]', x => {
    const g = d.games.find(g => g.id === x.game), name = prompt('Game name', g.name); if (!name) return;
    const rules = prompt('Points ranges', g.scoring_rules.filter(r => r.is_active).map(r => `${r.minimum_score}-${r.maximum_score}:${r.points_awarded}`).join(', '));
    if (rules !== null) patch('/games/' + g.id, { name, rules });
  });
  each('[data-assign]', x => {
    const v = d.volunteers.find(v => v.id === x.assign);
    const a = prompt(`Game numbers, comma separated (blank = all)\n${d.games.map((g, i) => `${i + 1}. ${g.name}`).join('\n')}`, d.games.map((g, i) => v.game_ids?.includes(g.id) ? i + 1 : '').filter(Boolean).join(','));
    if (a !== null) patch('/volunteers/' + v.id, { game_ids: a.split(',').map(n => d.games[n - 1]?.id).filter(Boolean) });
  });
  each('[data-player]', x => {
    const p = d.players.find(p => p.players.id === x.player).players, full_name = prompt('Name', p.full_name); if (!full_name) return;
    patch('/details/' + p.id, { full_name, email: prompt('Email', p.university_email || ''), mobile: prompt('Phone', p.mobile_number || '') });
  });
  if (ev) $('#poster').onchange = e => {
    const r = new FileReader();
    r.onload = async () => { await api(`/admin/events/${id}/poster`, { data: r.result }); say('Poster saved'); };
    if (e.target.files[0]) r.readAsDataURL(e.target.files[0]);
  };
  document.querySelectorAll('form[data-p]').forEach(f => f.onsubmit = async e => { e.preventDefault(); await api('/admin' + f.dataset.p, Object.fromEntries(new FormData(f))); say('Saved'); load(); });
}
load();
