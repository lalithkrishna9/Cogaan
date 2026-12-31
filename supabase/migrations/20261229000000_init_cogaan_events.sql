-- Cogaan Events: fresh schema for a NEW Supabase project. Run once in the SQL Editor.
-- All access goes through Next.js server routes using the service role key.
-- RLS is on with no policies, so the public anon key can read or write nothing.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  poster_path text,               -- path in the event-posters bucket, optional
  venue text,
  event_date date,
  volunteer_pin_hash text,        -- null = volunteer login disabled
  scoring_open boolean not null default true,
  results_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Students are global: one row per roll number, reused across events
create table public.players (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  university_roll_number text not null unique,
  university_email text,
  mobile_number text,
  discovery_source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Who is registered for which event
create table public.event_players (
  event_id uuid not null references public.events(id),
  player_id uuid not null references public.players(id),
  is_active boolean not null default true,
  registered_at timestamptz not null default now(),
  primary key (event_id, player_id)
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  name text not null,
  description text,
  is_active boolean not null default true,
  scoring_status text not null default 'open' check (scoring_status in ('open','paused','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, name),
  unique (id, event_id)
);

create table public.scoring_rules (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  rule_version int not null default 1,
  minimum_score int not null,
  maximum_score int not null,
  points_awarded int not null check (points_awarded between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (minimum_score <= maximum_score)
);

create table public.volunteers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  volunteer_code text not null,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (event_id, volunteer_code),
  unique (id, event_id)
);

-- Composite keys make cross-event scores impossible
create table public.score_attempts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  player_id uuid not null,
  game_id uuid not null,
  volunteer_id uuid not null,
  scoring_method text not null check (scoring_method in ('manual','automatic')),
  raw_score int check (raw_score >= 0),
  awarded_points int not null check (awarded_points between 1 and 100),
  scoring_rule_id uuid references public.scoring_rules(id) on delete set null,
  rule_version int,
  idempotency_key text unique,
  status text not null default 'accepted' check (status in ('accepted','flagged','superseded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, event_id),
  foreign key (event_id, player_id) references public.event_players(event_id, player_id),
  foreign key (game_id, event_id) references public.games(id, event_id),
  foreign key (volunteer_id, event_id) references public.volunteers(id, event_id),
  check (scoring_method = 'manual' or raw_score is not null)
);

create table public.score_correction_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  original_attempt_id uuid not null,
  original_player_id uuid not null references public.players(id),
  original_game_id uuid not null references public.games(id),
  original_raw_score_snapshot int,
  original_points_snapshot int not null,
  original_scoring_method text not null,
  requested_player_id uuid not null,
  requested_game_id uuid not null,
  requested_scoring_method text not null check (requested_scoring_method in ('manual','automatic')),
  requested_raw_score int check (requested_raw_score >= 0),
  requested_points int not null check (requested_points between 1 and 100),
  reason text not null,
  requested_by uuid not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by text,
  reviewed_at timestamptz,
  decision_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (original_attempt_id, event_id) references public.score_attempts(id, event_id),
  foreign key (event_id, requested_player_id) references public.event_players(event_id, player_id),
  foreign key (requested_game_id, event_id) references public.games(id, event_id),
  foreign key (requested_by, event_id) references public.volunteers(id, event_id)
);

create table public.score_correction_history (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id),
  request_id uuid not null references public.score_correction_requests(id),
  attempt_id uuid not null references public.score_attempts(id),
  old_player_id uuid not null references public.players(id),
  new_player_id uuid not null references public.players(id),
  old_game_id uuid not null references public.games(id),
  new_game_id uuid not null references public.games(id),
  old_scoring_method text not null,
  new_scoring_method text not null,
  previous_raw_score int,
  new_raw_score int,
  previous_points int not null,
  new_points int not null,
  approved_by text not null,
  approved_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id),
  actor_role text,
  action_type text not null,
  entity_type text not null,
  entity_id uuid,
  player_id uuid,
  game_id uuid,
  volunteer_id uuid,
  old_values jsonb,
  new_values jsonb,
  reason text,
  request_id uuid,
  created_at timestamptz not null default now()
);

create index on public.score_attempts (event_id, player_id, game_id, status);
create index on public.score_attempts (volunteer_id, created_at desc);
create index on public.score_correction_requests (event_id, status, created_at desc);
create index on public.scoring_rules (game_id, is_active);
create index on public.audit_logs (event_id, created_at desc);

create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['events','players','games','score_attempts','score_correction_requests'] loop
    execute format('create trigger set_updated_at before update on public.%I
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Best attempt per player per game
create view public.player_game_best_scores with (security_invoker = true) as
select distinct on (sa.event_id, sa.player_id, sa.game_id)
  sa.id as attempt_id, sa.event_id, sa.player_id, sa.game_id,
  sa.scoring_method, sa.raw_score, sa.awarded_points, sa.created_at
from public.score_attempts sa
join public.games g on g.id = sa.game_id and g.is_active
where sa.status = 'accepted'
order by sa.event_id, sa.player_id, sa.game_id,
  sa.awarded_points desc, sa.raw_score desc nulls last, sa.created_at;

create view public.event_leaderboard with (security_invoker = true) as
with totals as (
  select ep.event_id, p.id as player_id, p.full_name, p.university_roll_number,
    coalesce(sum(b.awarded_points), 0) as total_points,
    count(b.game_id) as games_played,
    min(b.created_at) as earliest_entry_at
  from public.event_players ep
  join public.players p on p.id = ep.player_id
  left join public.player_game_best_scores b
    on b.event_id = ep.event_id and b.player_id = ep.player_id
  where ep.is_active
  group by ep.event_id, p.id
)
select *, dense_rank() over (
  partition by event_id
  order by total_points desc, earliest_entry_at asc nulls last
) as rank
from totals;

create function public.approve_score_correction(
  p_request_id uuid,
  p_admin text default 'admin',
  p_decision_reason text default 'Approved by administrator'
) returns jsonb language plpgsql as $$
declare r public.score_correction_requests;
begin
  select * into r from public.score_correction_requests where id = p_request_id for update;
  if not found then raise exception 'Correction request % not found', p_request_id; end if;
  if r.status <> 'pending' then raise exception 'Request already %', r.status; end if;

  perform 1 from public.event_players
    where event_id = r.event_id and player_id = r.requested_player_id and is_active;
  if not found then raise exception 'Target player is not active in this event'; end if;

  perform 1 from public.games where id = r.requested_game_id and is_active;
  if not found then raise exception 'Target game is not active'; end if;

  update public.score_attempts set status = 'superseded'
    where event_id = r.event_id and player_id = r.requested_player_id
      and game_id = r.requested_game_id and id <> r.original_attempt_id and status = 'accepted';

  update public.score_attempts set
    player_id = r.requested_player_id, game_id = r.requested_game_id,
    scoring_method = r.requested_scoring_method, raw_score = r.requested_raw_score,
    awarded_points = r.requested_points, status = 'accepted'
    where id = r.original_attempt_id;

  insert into public.score_correction_history (
    event_id, request_id, attempt_id, old_player_id, new_player_id, old_game_id, new_game_id,
    old_scoring_method, new_scoring_method, previous_raw_score, new_raw_score,
    previous_points, new_points, approved_by)
  values (
    r.event_id, r.id, r.original_attempt_id, r.original_player_id, r.requested_player_id,
    r.original_game_id, r.requested_game_id, r.original_scoring_method, r.requested_scoring_method,
    r.original_raw_score_snapshot, r.requested_raw_score,
    r.original_points_snapshot, r.requested_points, p_admin);

  update public.score_correction_requests set
    status = 'approved', reviewed_by = p_admin, reviewed_at = now(), decision_reason = p_decision_reason
    where id = r.id;

  insert into public.audit_logs (
    event_id, actor_role, action_type, entity_type, entity_id, player_id, game_id,
    volunteer_id, old_values, new_values, reason, request_id)
  values (
    r.event_id, 'admin', 'correction_approved', 'score_attempts', r.original_attempt_id,
    r.requested_player_id, r.requested_game_id, r.requested_by,
    jsonb_build_object('player_id', r.original_player_id, 'game_id', r.original_game_id,
      'raw_score', r.original_raw_score_snapshot, 'awarded_points', r.original_points_snapshot),
    jsonb_build_object('player_id', r.requested_player_id, 'game_id', r.requested_game_id,
      'raw_score', r.requested_raw_score, 'awarded_points', r.requested_points),
    r.reason, r.id);

  return jsonb_build_object('success', true, 'request_id', r.id, 'attempt_id', r.original_attempt_id);
end $$;

-- Lock down: server (service_role) only
do $$
declare t text;
begin
  foreach t in array array['events','players','event_players','games','scoring_rules','volunteers',
    'score_attempts','score_correction_requests','score_correction_history','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
revoke execute on function public.approve_score_correction(uuid, text, text) from public, anon, authenticated;
grant execute on function public.approve_score_correction(uuid, text, text) to service_role;

-- Posters: public to view, uploaded only by the server
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-posters', 'event-posters', true, 2097152,
        array['image/jpeg','image/png','image/webp']);
