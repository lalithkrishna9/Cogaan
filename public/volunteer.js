let ctx;
const queue = () => JSON.parse(localStorage.getItem('queue') || '[]');
const keep = q => localStorage.setItem('queue', JSON.stringify(q));
let sending = false;
async function flush() {
  if (sending) return;
  sending = true;
  try {
    for (let item; (item = queue()[0]);) {
      try { const r = await api('/volunteer/scores', item); say(`Saved ${r.points} points for ${item.who}`); }
      catch (e) {
        if (!e.status || e.status >= 500 || e.status === 401) return say(`${queue().length} waiting to send. Stay on this page.`);
        say(`Not saved for ${item.who}: ${e.message}`);
      }
      keep(queue().slice(1));
    }
  } finally { sending = false; }
}
addEventListener('online', flush); setInterval(flush, 8000);
async function login() {
  const list = await api('/events');
  $('#view').innerHTML = `<h1>Volunteer</h1><form><select name="event_id">${list.map(e => `<option value="${e.id}">${esc(e.name)}</option>`)}</select><input name="code" placeholder="Volunteer code" required><input name="pin" type="password" inputmode="numeric" placeholder="PIN" required><button>Log in</button></form>`;
  $('form').onsubmit = async e => { e.preventDefault(); await api('/volunteer/login', Object.fromEntries(new FormData(e.target))); say(''); load(); };
}
async function load() {
  try { ctx = await api('/volunteer/context'); } catch (e) { if (e.status === 401) return login(); throw e; }
  const label = p => `${p.full_name} (${p.university_roll_number})`;
  $('#view').innerHTML = `<h1>Hi ${esc(ctx.name)}</h1><form><input name="player" list="pl" placeholder="Search player or roll number" required><datalist id="pl">${ctx.players.map(p => `<option value="${esc(label(p))}">`).join('')}</datalist>
  <select name="game_id">${ctx.games.map(g => `<option value="${g.id}">${esc(g.name)}</option>`)}</select><input name="value" type="number" inputmode="numeric" min="0" placeholder="Score or points" required><button>Save score</button></form><h2>Your entries</h2>` +
  ctx.mine.map(s => `<div class="row"><span>${esc(s.players.full_name)}, ${esc(s.games.name)}: <b>${s.awarded_points}</b> ${s.status === 'accepted' ? '' : esc(s.status)} ${s.flag_note ? '(flagged)' : ''}</span>${s.status === 'accepted' ? `<span><button data-id="${s.id}" data-a="undo">Undo</button> <button data-id="${s.id}" data-a="flag">Flag</button></span>` : ''}</div>`).join('');
  $('form').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), p = ctx.players.find(p => label(p) === f.player);
    if (!p) return say('Pick a player from the list');
    if (!confirm(`Save ${f.value} for ${p.full_name}?`)) return;
    keep([...queue(), { ...f, player_id: p.id, who: p.full_name, key: crypto.randomUUID() }]);
    e.target.reset(); await flush(); load();
  };
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
    const note = b.dataset.a === 'flag' ? prompt('What is wrong?') : '';
    if (note === null) return;
    await api(`/volunteer/scores/${b.dataset.id}/${b.dataset.a}`, { note }); load();
  });
}
load();
