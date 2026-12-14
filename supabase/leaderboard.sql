-- Helmet Wars leaderboard: minutes played, and keeping stats when a player renames.
-- AFTER running this file, always run lock-leaderboard.sql too: this file alone puts back the unguarded
-- submit_result.
--
-- Run this whole file once in the Supabase SQL editor (project qccwbnvioyaybjbvmfdj). Safe to run again.
-- Assumes the table `leaderboard` already exists with a unique `name` column (the key), and columns
-- matches, wins, kills, deaths (as the game reads them). If `name` is not unique, stop and ask first.

-- 1. Minutes played per player (stored in seconds; the page shows minutes).
alter table public.leaderboard add column if not exists seconds bigint not null default 0;

-- 2. Results. Both functions add one match to a player's row, creating the row the first time.
create or replace function public.record_result(p_name text, p_won boolean, p_kills int, p_deaths int, p_seconds int default 0)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.leaderboard as l (name, matches, wins, kills, deaths, seconds)
  values (p_name, 1, case when p_won then 1 else 0 end, p_kills, p_deaths, greatest(p_seconds, 0))
  on conflict (name) do update set
    matches = l.matches + 1,
    wins = l.wins + excluded.wins,
    kills = l.kills + excluded.kills,
    deaths = l.deaths + excluded.deaths,
    seconds = l.seconds + excluded.seconds;
$$;

-- The browser sends bot and offline matches through this one (client/src/game/core/leaderboard.ts).
create or replace function public.submit_result(p_name text, p_won boolean, p_kills int, p_deaths int, p_seconds int default 0)
returns void
language sql
security definer
set search_path = public
as $$
  select public.record_result(p_name, p_won, p_kills, p_deaths, p_seconds);
$$;

-- 3. Renaming keeps the stats. It moves the row to the new name. It never overwrites someone else's row.
--    Only the server (secret key) may call it: anyone with the public key could otherwise rename anybody.
create or replace function public.rename_player(p_old text, p_new text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_old is null or p_new is null or p_old = p_new then
    return false;
  end if;
  if exists (select 1 from public.leaderboard where name = p_new) then
    return false;
  end if;
  update public.leaderboard set name = p_new where name = p_old;
  return found;
end;
$$;

-- 4. Security. Postgres lets anyone call a new function unless it is revoked. Results from the browser
--    go through submit_result only. record_result is for the server (secret key) only, so that nobody
--    can add results to a name with the public key. Renaming is server-only, as above.
revoke execute on function public.record_result(text, boolean, int, int, int) from public, anon, authenticated;
grant execute on function public.record_result(text, boolean, int, int, int) to service_role;
revoke execute on function public.rename_player(text, text) from public, anon, authenticated;
grant execute on function public.rename_player(text, text) to service_role;

-- 3. Everyone who joins an online room gets a row, even with no kills or wins yet (the leaderboard shows them at 0).
create or replace function public.ensure_player(p_name text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.leaderboard as l (name, matches, wins, kills, deaths, seconds)
  values (p_name, 0, 0, 0, 0, 0)
  on conflict (name) do nothing;
$$;
