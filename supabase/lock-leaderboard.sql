-- Helmet Wars: lock the leaderboard (Phase 0g, Dec 12).
-- Run this whole file once in the Supabase SQL editor, after leaderboard.sql. Safe to run again.
--
-- What it fixes:
--   1. submit_result (called by browsers with the public key) now caps every number inside the database,
--      refuses rude names, and takes at most one result per name every 60 seconds. Before, one direct call
--      could add a million kills, or minus numbers that wiped out someone else's kills.
--   2. ensure_player can no longer be called with the public key, so nobody can fill the board with junk rows.
--   3. Row level security on the table: the public key can only read rows, never insert, edit or delete them.
--
-- How to check it worked: Supabase dashboard > Table Editor > leaderboard. The table should show "RLS enabled"
-- and one policy, "Anyone can read the leaderboard". Database > Functions > ensure_player should not list anon.

-- Rude words, in the same plain form as shared/names.ts (generated from its BLOCKED list).
create table if not exists public.blocked_words (word text primary key);
insert into public.blocked_words (word) values
  ('nig'),
  ('asblaster'),
  ('fuk'),
  ('fk'),
  ('shit'),
  ('bitch'),
  ('btch'),
  ('cunt'),
  ('niger'),
  ('niga'),
  ('fagot'),
  ('fag'),
  ('retard'),
  ('rape'),
  ('rapist'),
  ('nazi'),
  ('hitler'),
  ('porn'),
  ('dik'),
  ('cok'),
  ('pusy'),
  ('whore'),
  ('slut'),
  ('bastard'),
  ('kike'),
  ('spic'),
  ('chink'),
  ('gok'),
  ('wetbak'),
  ('trany'),
  ('dyke'),
  ('twat'),
  ('wank'),
  ('prik'),
  ('jiz'),
  ('anus'),
  ('bob'),
  ('tits'),
  ('penis'),
  ('vagina'),
  ('nude'),
  ('nsfw'),
  ('hentai'),
  ('molest'),
  ('pedo'),
  ('pedofile'),
  ('incest'),
  ('terorist'),
  ('jihad'),
  ('kys'),
  ('stfu'),
  ('gtfo'),
  ('dumbas'),
  ('ashole'),
  ('arsehole'),
  ('motherfuker'),
  ('bulshit'),
  ('coksuker'),
  ('dildo'),
  ('dipshit'),
  ('shitface')
on conflict (word) do nothing;
alter table public.blocked_words enable row level security;

-- The same tidying as plain() in shared/names.ts: lower case, look-alike symbols as letters, letters only,
-- repeats collapsed, ph as f and ck as k.
create or replace function public.plain_name(p_name text)
returns text
language sql
immutable
as $$
  select replace(replace(
    regexp_replace(
      regexp_replace(translate(lower(coalesce(p_name, '')), '@43105$7!|', 'aaeiosstii'), '[^a-z]', '', 'g'),
      '(.)\1+', '\1', 'g'),
    'ph', 'f'), 'ck', 'k');
$$;

create or replace function public.name_allowed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (select 1 from public.blocked_words b where position(b.word in public.plain_name(p_name)) > 0);
$$;

-- When each name last sent a result from a browser.
alter table public.leaderboard add column if not exists last_submit timestamptz;

-- Browser results: capped, filtered and rate limited here, so calling the function directly changes nothing.
create or replace function public.submit_result(p_name text, p_won boolean, p_kills int, p_deaths int, p_seconds int default 0)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')), 32);
begin
  -- No rude names, no default names ("Player 12") and no bot names (shared/names.ts).
  if v_name = '' or lower(v_name) ~ '^player ?[0-9]*$'
     or lower(v_name) in ('rivet', 'bolt', 'sprocket', 'crank', 'torque', 'gasket', 'piston')
     or not public.name_allowed(v_name) then
    return;
  end if;
  if exists (select 1 from public.leaderboard where name = v_name and last_submit > now() - interval '60 seconds') then
    return;
  end if;
  insert into public.leaderboard as l (name, matches, wins, kills, deaths, seconds, last_submit)
  values (v_name, 1, case when p_won then 1 else 0 end,
          least(greatest(coalesce(p_kills, 0), 0), 60),
          least(greatest(coalesce(p_deaths, 0), 0), 60),
          least(greatest(coalesce(p_seconds, 0), 0), 3600),
          now())
  on conflict (name) do update set
    matches = l.matches + 1,
    wins = l.wins + excluded.wins,
    kills = l.kills + excluded.kills,
    deaths = l.deaths + excluded.deaths,
    seconds = l.seconds + excluded.seconds,
    last_submit = now();
end;
$$;
revoke execute on function public.submit_result(text, boolean, int, int, int) from public;
grant execute on function public.submit_result(text, boolean, int, int, int) to anon, authenticated, service_role;

-- Only the server (secret key) may create rows for players who join online.
revoke execute on function public.ensure_player(text) from public, anon, authenticated;
grant execute on function public.ensure_player(text) to service_role;

-- The table itself: everyone may read, nobody with the public key may write. The functions above still write,
-- because they run as their owner (security definer). The server's secret key skips these rules.
alter table public.leaderboard enable row level security;
drop policy if exists "Anyone can read the leaderboard" on public.leaderboard;
create policy "Anyone can read the leaderboard" on public.leaderboard for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.leaderboard from anon, authenticated;
