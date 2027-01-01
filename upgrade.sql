-- Run once in the Supabase SQL Editor (keeps existing data)
alter table volunteers add column if not exists pin_hash text, add column if not exists session_version int not null default 1;
alter table score_attempts add column if not exists flag_note text;
alter table score_attempts drop constraint if exists score_attempts_status_check;
alter table score_attempts add constraint score_attempts_status_check check (status in ('accepted','flagged','superseded','voided'));
create table if not exists login_attempts (id bigint generated always as identity primary key, key text not null, at timestamptz not null default now());
alter table login_attempts enable row level security;
grant all on login_attempts to service_role;
alter table events add column if not exists archived boolean not null default false, add column if not exists frozen_board jsonb;
alter table volunteers add column if not exists game_ids uuid[];

notify pgrst, 'reload schema';
