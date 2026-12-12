import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_PER_MATCH, MAX_SECONDS } from '../client/src/game/core/leaderboardRules';
import { isNameAllowed, plain } from '../shared';

const sql = readFileSync(new URL('../supabase/lock-leaderboard.sql', import.meta.url), 'utf8');
const words = [...sql.split('insert into public.blocked_words')[1]!.split('on conflict')[0]!.matchAll(/\('([a-z]+)'\)/g)].map((m) => m[1]!);

// The SQL itself runs only in Supabase. These checks keep its copied values in step with the game.
describe('lock-leaderboard.sql', () => {
  it('blocks words the game blocks, already in plain form', () => {
    expect(words.length).toBeGreaterThan(50);
    for (const word of words) {
      expect(plain(word), word).toBe(word);
      expect(isNameAllowed(word), word).toBe(false);
    }
  });

  it('caps a match at the same numbers as the browser', () => {
    expect(sql).toContain(`coalesce(p_kills, 0), 0), ${MAX_PER_MATCH})`);
    expect(sql).toContain(`coalesce(p_deaths, 0), 0), ${MAX_PER_MATCH})`);
    expect(sql).toContain(`coalesce(p_seconds, 0), 0), ${MAX_SECONDS})`);
  });
});
