import { env } from 'node:process';
import { isDefaultName } from '@helmet-wars/shared';

/**
 * Sends each finished online match's results to the leaderboard in Supabase. Only the server does
 * this: the results come from the match it ran, never from a player's browser.
 *
 * Set on the server (Render environment, never in the repository):
 *   SUPABASE_URL          the project address, e.g. https://xxxx.supabase.co
 *   SUPABASE_SECRET_KEY   a secret key from the Supabase API Keys page
 * Without both, nothing is sent and the leaderboard stays empty.
 */

export interface Result {
  name: string;
  won: boolean;
  kills: number;
  deaths: number;
  /** Seconds in the match. */
  seconds: number;
}

const URL_BASE = env.SUPABASE_URL?.replace(/\/$/, '') ?? '';
const KEY = env.SUPABASE_SECRET_KEY ?? '';

export const leaderboardOn = (): boolean => !!URL_BASE && !!KEY;

/** Makes sure a player who has just joined an online room has a row, even with no kills or wins yet. Never stops anything. */
export function ensurePlayer(name: string): void {
  if (!leaderboardOn() || isDefaultName(name)) return;
  void fetch(`${URL_BASE}/rest/v1/rpc/ensure_player`, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_name: name.slice(0, 32) }),
    signal: AbortSignal.timeout(8000),
  }).catch((error) => console.warn('Leaderboard player row failed:', String(error)));
}

/** Adds each person's result to their row. Failures are logged and never stop a match. */
export async function recordResults(results: Result[]): Promise<void> {
  if (!leaderboardOn()) return;
  for (const r of results) {
    if (isDefaultName(r.name)) continue;
    try {
      const response = await fetch(`${URL_BASE}/rest/v1/rpc/record_result`, {
        method: 'POST',
        headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ p_name: r.name.slice(0, 32), p_won: r.won, p_kills: r.kills, p_deaths: r.deaths, p_seconds: Math.min(3600, Math.max(0, Math.floor(r.seconds))) }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) console.warn(`Leaderboard update failed: HTTP ${response.status}`);
    } catch (error) {
      console.warn('Leaderboard update failed:', String(error));
    }
  }
}
