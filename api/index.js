const express = require('express'), crypto = require('crypto'), path = require('path');
const { createClient } = require('@supabase/supabase-js');
const app = express();
app.use(express.json({ limit: '3mb' }));
app.use(express.static(path.join(__dirname, '../public')));
let client;
const db = () => {
  const url = process.env.SUPABASE_URL?.trim(), key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) fail(503, 'Server setup: SUPABASE_URL or SUPABASE_SECRET_KEY is missing');
  return client ||= createClient(url, key, { auth: { persistSession: false } });
};
const run = async p => { const { data, error } = await p; if (error) throw error; return data; };
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const audit = (event_id, actor_role, action_type, entity_type, entity_id, new_values) =>
  run(db().from('audit_logs').insert({ event_id, actor_role, action_type, entity_type, entity_id, new_values }));

// PINs use the same scrypt$salt$hash format as the old app
const hash = (pin, salt = crypto.randomBytes(16).toString('hex')) =>
  `scrypt$${salt}$${crypto.scryptSync(String(pin), salt, 64).toString('hex')}`;
const matches = (pin, stored = '') => {
  const [, salt] = stored.split('$'); if (!salt) return false;
  const a = Buffer.from(hash(pin, salt)), b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const mac = s => {
  if (!(process.env.SESSION_SECRET?.length >= 16)) fail(500, 'SESSION_SECRET is missing');
  return crypto.createHmac('sha256', process.env.SESSION_SECRET).update(s).digest('base64url');
};
function setCookie(res, name, data) {
  const body = Buffer.from(JSON.stringify({ ...data, name, exp: Date.now() + 43200000 })).toString('base64url');
  res.cookie(name, `${body}.${mac(body)}`, { httpOnly: true, sameSite: 'strict', secure: !!process.env.VERCEL, maxAge: 43200000 });
}
function readCookie(req, name) {
  const token = (req.headers.cookie || '').split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);
  const [body, sig] = (token || '').split('.');
  if (!body || sig !== mac(body)) return null;
  const d = JSON.parse(Buffer.from(body, 'base64url'));
  return d.name === name && d.exp > Date.now() ? d : null;
}
async function guarded(key, check) {
  await run(db().from('login_attempts').insert({ key }));
  const since = new Date(Date.now() - 900000).toISOString();
  const rows = await run(db().from('login_attempts').select('id').eq('key', key).gte('at', since));
  if (rows.length > 5) fail(429, 'Too many tries. Wait 15 minutes.');
  if (!(await check())) fail(401, 'Wrong code or PIN');
  await run(db().from('login_attempts').delete().eq('key', key));
}

const poster = e => ({ ...e, poster: e.poster_path && db().storage.from('event-posters').getPublicUrl(e.poster_path).data.publicUrl });
const board = id => run(db().from('event_leaderboard').select('rank,full_name,university_roll_number,total_points,games_played').eq('event_id', id).order('rank'));
// Public
app.get('/api/events', async (req, res) => res.json((await run(db().from('events').select('id,name,slug,venue,event_date,poster_path').eq('archived', false).order('event_date', { ascending: false }))).map(poster)));
app.get('/api/board/:slug', async (req, res) => {
  const ev = await run(db().from('events').select('id,name,results_published,poster_path,frozen_board').eq('slug', req.params.slug).maybeSingle());
  if (!ev) fail(404, 'Event not found');
  const { frozen_board, ...event } = poster(ev);
  res.json({ event, frozen: !!frozen_board, rows: ev.results_published ? frozen_board || await board(ev.id) : [] });
});

// Volunteer
app.post('/api/volunteer/login', async (req, res) => {
  const { event_id, code, pin } = req.body, c = String(code || '').trim().toUpperCase();
  let v;
  await guarded(`vol:${event_id}:${c}`, async () => {
    v = await run(db().from('volunteers').select('*').eq('event_id', event_id).eq('volunteer_code', c).maybeSingle());
    return v?.is_active && matches(pin, v.pin_hash || '');
  });
  setCookie(res, 'vol', { id: v.id, ver: v.session_version });
  res.json({ ok: true });
});
const vol = express.Router();
vol.use(async (req, res, next) => {
  const s = readCookie(req, 'vol');
  const v = s && await run(db().from('volunteers').select('*').eq('id', s.id).maybeSingle());
  if (!v?.is_active || v.session_version !== s.ver) fail(401, 'Please log in');
  req.v = v; next();
});
vol.get('/context', async (req, res) => {
  const id = req.v.event_id;
  const [games, players, mine] = await Promise.all([
    run(db().from('games').select('id,name').eq('event_id', id).eq('is_active', true).eq('scoring_status', 'open').order('name')),
    run(db().from('event_players').select('players(id,full_name,university_roll_number)').eq('event_id', id).eq('is_active', true)),
    run(db().from('score_attempts').select('id,awarded_points,status,flag_note,created_at,players(full_name),games(name)').eq('volunteer_id', req.v.id).order('created_at', { ascending: false }).limit(15))]);
  const allowed = req.v.game_ids;
  res.json({ name: req.v.display_name, games: allowed?.length ? games.filter(g => allowed.includes(g.id)) : games, players: players.map(p => p.players), mine });
});
vol.post('/scores', async (req, res) => {
  const { player_id, game_id, value, key } = req.body, n = Number(value), event_id = req.v.event_id;
  if (!key || !Number.isInteger(n) || n < 0) fail(400, 'Enter a whole number');
  if (req.v.game_ids?.length && !req.v.game_ids.includes(game_id)) fail(403, 'You are not assigned to this game');
  const ev = await run(db().from('events').select('scoring_open').eq('id', event_id).single());
  const g = await run(db().from('games').select('scoring_status,is_active').eq('id', game_id).eq('event_id', event_id).maybeSingle());
  if (!ev.scoring_open || !g?.is_active || g.scoring_status !== 'open') fail(409, 'Scoring is closed');
  const rules = await run(db().from('scoring_rules').select('*').eq('game_id', game_id).eq('is_active', true));
  const rule = rules.find(r => n >= r.minimum_score && n <= r.maximum_score);
  if (rules.length && !rule) fail(400, 'That score matches no points range');
  const points = rule ? rule.points_awarded : n;
  if (points < 1 || points > 100) fail(400, 'Points must be 1 to 100');
  const { error } = await db().from('score_attempts').insert({ event_id, player_id, game_id, volunteer_id: req.v.id,
    scoring_method: rule ? 'automatic' : 'manual', raw_score: rule ? n : null, awarded_points: points,
    scoring_rule_id: rule?.id, idempotency_key: key });
  if (error && error.code !== '23505') throw error;
  res.json({ points });
});
vol.post('/scores/:id/:action', async (req, res) => {
  let q;
  if (req.params.action === 'undo') q = db().from('score_attempts').update({ status: 'voided' }).gte('created_at', new Date(Date.now() - 600000).toISOString());
  else q = db().from('score_attempts').update({ flag_note: String(req.body.note || 'Please check').slice(0, 200) });
  const rows = await run(q.eq('id', req.params.id).eq('volunteer_id', req.v.id).eq('status', 'accepted').select());
  if (!rows.length) fail(409, 'Too late to undo. Flag it for the admin.');
  await audit(req.v.event_id, 'volunteer', req.params.action, 'score_attempts', req.params.id);
  res.json({ ok: true });
});
app.use('/api/volunteer', vol);

// Admin
app.post('/api/admin/login', async (req, res) => {
  await guarded(`admin:${req.headers['x-forwarded-for'] || req.ip}`, () => matches(req.body.pin, process.env.ADMIN_PIN_HASH?.trim().replace(/^["']|["']$/g, '')));
  setCookie(res, 'adm', {}); res.json({ ok: true });
});
const adm = express.Router();
adm.use((req, res, next) => { if (!readCookie(req, 'adm')) fail(401, 'Please log in'); next(); });
adm.get('/events', async (req, res) => res.json(await run(db().from('events').select('id,name,slug,venue,event_date,scoring_open,results_published,archived,frozen_at:frozen_board->0').order('created_at', { ascending: false }))));
adm.post('/events', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) fail(400, 'Name the event');
  await run(db().from('events').insert({ name, slug })); res.json({ ok: true });
});
adm.patch('/events/:e', async (req, res) => {
  const b = req.body, e = req.params.e, patch = {};
  for (const k of ['name', 'venue', 'event_date', 'scoring_open', 'results_published', 'archived'])
    if (b[k] !== undefined && b[k] !== '') patch[k] = b[k];
  if (b.freeze !== undefined) patch.frozen_board = b.freeze ? await board(e) : null;
  await run(db().from('events').update(patch).eq('id', e));
  await audit(e, 'admin', 'event_update', 'events', e, b); res.json({ ok: true });
});
adm.post('/events/:e/poster', async (req, res) => {
  const m = String(req.body.data).match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/) || fail(400, 'Use a JPG, PNG or WebP');
  const file = Buffer.from(m[3], 'base64');
  if (file.length > 2097152) fail(400, 'Poster must be under 2 MB');
  const path = `${req.params.e}/${Date.now()}.${m[2]}`;
  await run(db().storage.from('event-posters').upload(path, file, { contentType: m[1] }));
  await run(db().from('events').update({ poster_path: path }).eq('id', req.params.e));
  res.json({ ok: true });
});
const all = async (table, col, val) => {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db().from(table).select('*');
    if (col) q = q.eq(col, val);
    const part = await run(q.range(from, from + 999));
    out.push(...part); if (part.length < 1000) return out;
  }
};
adm.get('/events/:e/export/:type', async (req, res) => {
  const { e, type } = req.params;
  if (type === 'backup') {
    const data = {};
    for (const t of ['events', 'players', 'event_players', 'games', 'scoring_rules', 'volunteers', 'score_attempts', 'audit_logs']) data[t] = await all(t);
    data.volunteers.forEach(v => delete v.pin_hash);
    data.events.forEach(v => delete v.volunteer_pin_hash);
    return res.attachment('cogaan-backup.json').json(data);
  }
  const table = { leaderboard: 'event_leaderboard', scores: 'score_attempts' }[type] || fail(404, 'Unknown export');
  const rows = await all(table, 'event_id', e);
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const keys = Object.keys(rows[0] || {});
  res.attachment(type + '.csv').send([keys, ...rows.map(r => keys.map(k => r[k]))].map(r => r.map(cell).join(',')).join('\n'));
});
adm.get('/events/:e', async (req, res) => {
  const of = (t, cols) => db().from(t).select(cols).eq('event_id', req.params.e);
  const [games, volunteers, players, scores] = await Promise.all([
    run(of('games', 'id,name,scoring_status,is_active,scoring_rules(minimum_score,maximum_score,points_awarded,is_active)').order('name')),
    run(of('volunteers', 'id,volunteer_code,display_name,is_active,game_ids').order('volunteer_code')),
    run(of('event_players', 'is_active,players(id,full_name,university_roll_number,university_email,mobile_number)')),
    run(of('score_attempts', 'id,awarded_points,status,flag_note,players(full_name),games(name),volunteers(display_name)').order('created_at', { ascending: false }).limit(200))]);
  res.json({ games, volunteers, players, scores });
});
const parseRules = text => {
  const rules = String(text || '').split(',').filter(s => s.trim()).map(s => {
    const m = s.trim().match(/^(\d+)-(\d+):(\d+)$/) || fail(400, 'Ranges look like 0-100:10');
    return { minimum_score: +m[1], maximum_score: +m[2], points_awarded: +m[3] };
  });
  if (rules.some((a, i) => a.minimum_score > a.maximum_score || a.points_awarded < 1 || a.points_awarded > 100 ||
      rules.slice(i + 1).some(b => a.minimum_score <= b.maximum_score && b.minimum_score <= a.maximum_score))) fail(400, 'Ranges overlap or are invalid');
  return rules;
};
adm.post('/events/:e/games', async (req, res) => {
  const rules = parseRules(req.body.rules);
  const g = await run(db().from('games').insert({ event_id: req.params.e, name: req.body.name }).select().single());
  if (rules.length) await run(db().from('scoring_rules').insert(rules.map(r => ({ ...r, game_id: g.id }))));
  res.json({ ok: true });
});
adm.post('/events/:e/volunteers', async (req, res) => {
  const { code, name, pin } = req.body;
  if (!code?.trim() || !name?.trim() || !/^\d{4,8}$/.test(pin)) fail(400, 'Need a code, name and 4–8 digit PIN');
  await run(db().from('volunteers').upsert({ event_id: req.params.e, volunteer_code: code.trim().toUpperCase(), display_name: name.trim(), pin_hash: hash(pin), is_active: true }, { onConflict: 'event_id,volunteer_code' }));
  res.json({ ok: true });
});
adm.post('/events/:e/players', async (req, res) => {
  const list = [...new Map(String(req.body.text || '').split('\n').map(l => l.split(/[\t,]/).map(s => s.trim()))
    .filter(c => c[0] && c[1]).map(c => [c[1].toUpperCase(), { full_name: c[0], university_roll_number: c[1].toUpperCase(), university_email: c[2] || null, mobile_number: c[3] || null }])).values()];
  for (let i = 0; i < list.length; i += 200) {
    const part = list.slice(i, i + 200);
    await run(db().from('players').upsert(part, { onConflict: 'university_roll_number', ignoreDuplicates: true }));
    const ids = await run(db().from('players').select('id').in('university_roll_number', part.map(p => p.university_roll_number)));
    await run(db().from('event_players').upsert(ids.map(p => ({ event_id: req.params.e, player_id: p.id, is_active: true })), { onConflict: 'event_id,player_id' }));
  }
  res.json({ count: list.length });
});
adm.patch('/events/:e/:kind/:id', async (req, res) => {
  const { e, kind, id } = req.params, b = req.body;
  let table, patch, col = 'id';
  if (kind === 'games') {
    [table, patch] = ['games', { name: b.name, scoring_status: b.scoring_status, is_active: b.is_active }];
    if (b.rules !== undefined) {
      const rules = parseRules(b.rules);
      await run(db().from('games').select('id').eq('id', id).eq('event_id', e).single());
      await run(db().from('scoring_rules').update({ is_active: false }).eq('game_id', id));
      if (rules.length) await run(db().from('scoring_rules').insert(rules.map(r => ({ ...r, game_id: id }))));
      patch.updated_at = new Date().toISOString();
    }
  }
  if (kind === 'volunteers') {
    const v = await run(db().from('volunteers').select('session_version').eq('id', id).eq('event_id', e).single());
    [table, patch] = ['volunteers', { is_active: b.is_active, game_ids: b.game_ids, session_version: v.session_version + 1 }];
  }
  if (kind === 'details') {
    await run(db().from('event_players').select('player_id').eq('event_id', e).eq('player_id', id).single());
    await run(db().from('players').update({ full_name: b.full_name, university_email: b.email, mobile_number: b.mobile }).eq('id', id));
    await audit(e, 'admin', 'update', 'players', id, b); return res.json({ ok: true });
  }
  if (kind === 'players') [table, patch, col] = ['event_players', { is_active: b.is_active }, 'player_id'];
  if (kind === 'scores') [table, patch] = ['score_attempts', { status: b.status, awarded_points: b.awarded_points, flag_note: null }];
  if (!table) fail(404, 'Unknown item');
  await run(db().from(table).update(patch).eq(col, id).eq('event_id', e));
  await audit(e, 'admin', 'update', table, id, b); res.json({ ok: true });
});
app.use('/api/admin', adm);
app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  if (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(err.code)) return res.status(503).json({ error: 'The database is out of date. Run upgrade.sql in Supabase.' });
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong. Check the server log.' });
});
module.exports = app;
