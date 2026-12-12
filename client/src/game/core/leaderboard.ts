/**
 * Sends a finished bot or offline match to the leaderboard. Results come from this browser, so anyone
 * can fake them: the numbers are capped (leaderboardRules.ts), and online matches are the only ones the
 * server checks. The owner accepted this on 2026-11-30 (see CLAUDE.md).
 */
import { isDefaultName } from '@helmet-wars/shared';
import { cleanSubmission, type Submission } from './leaderboardRules';

export { MAX_PER_MATCH, cleanSubmission, type Submission } from './leaderboardRules';

const SUPABASE_URL = ((import.meta.env?.VITE_SUPABASE_URL as string | undefined) ?? '').trim().replace(/\/$/, '');
const SUPABASE_KEY = ((import.meta.env?.VITE_SUPABASE_KEY as string | undefined) ?? '').trim();

/** Sends one match. Does nothing when the leaderboard is not connected. Never throws. */
export async function submitResult(raw: Submission): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return;
  const r = cleanSubmission(raw);
  if (isDefaultName(r.name)) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_result`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_name: r.name, p_won: r.won, p_kills: r.kills, p_deaths: r.deaths, p_seconds: r.seconds }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Offline or blocked: the match still counts on this device.
  }
}
