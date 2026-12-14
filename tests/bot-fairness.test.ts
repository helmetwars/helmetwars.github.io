import { BotController, DIFFICULTIES, BOT_BATTLE, Match, SCRAPYARD, TICK_DT, createMoveState, emptyInput, vec3, type DifficultyId } from '@helmet-wars/shared';
import { describe, expect, it } from 'vitest';

/** Bare ground: nothing to hide behind. */
const OPEN = { ...SCRAPYARD, solids: [{ kind: 'crate' as const, min: vec3(-60, -1, -60), max: vec3(60, 0, 60) }], destructibles: [], nav: [] };

/** Seconds one bot of a level takes to eliminate a player who stands still 14 m away, averaged over a few seeds. */
function timeToWin(level: DifficultyId): number {
  let total = 0;
  const seeds = [1, 2, 3, 4, 5, 6];
  for (const seed of seeds) {
    const match = new Match(OPEN, { ...BOT_BATTLE, durationSeconds: 999, botDamage: DIFFICULTIES[level].damageToPeople }, seed);
    const bot = match.addPlayer('bot', 'Bot', { isBot: true });
    const you = match.addPlayer('you', 'You');
    bot.move = createMoveState(vec3(0, 0, 28));
    you.move = createMoveState(vec3(0, 0, 14));
    bot.yaw = 0;
    const brain = new BotController('bot', seed, DIFFICULTIES[level].bot);
    let ticks = 0;
    while (you.alive && ticks < 60 * 60) {
      you.protection = bot.protection = 0;
      bot.move.position = vec3(0, 0, 28);
      match.step(new Map([['bot', brain.update(match, TICK_DT)], ['you', emptyInput()]]), TICK_DT);
      ticks++;
    }
    total += ticks / 60;
  }
  return total / seeds.length;
}

describe('bot fairness', () => {
  it('gives you longer against an easier bot', () => {
    const times = (['easy', 'normal', 'hard'] as const).map(timeToWin);
    console.log(`seconds to eliminate a standing player: easy ${times[0]!.toFixed(1)}, normal ${times[1]!.toFixed(1)}, hard ${times[2]!.toFixed(1)}`);
    expect(times[0]!).toBeGreaterThan(times[1]!);
    expect(times[1]!).toBeGreaterThan(times[2]!);
  }, 60000);
});

describe('no ganging up', () => {
  it('lets at most two bots go for one player', () => {
    const match = new Match(OPEN, { ...BOT_BATTLE, durationSeconds: 999 }, 1);
    const you = match.addPlayer('you', 'You');
    you.move = createMoveState(vec3(0, 0, 0));
    const brains = [0, 1, 2, 3, 4].map((i) => {
      const bot = match.addPlayer(`bot${i}`, `Bot ${i}`, { isBot: true, team: 1 });
      bot.move = createMoveState(vec3(i * 2 - 4, 0, 7));
      bot.yaw = 0;
      return new BotController(bot.id, i + 1, DIFFICULTIES.hard.bot);
    });
    for (let i = 0; i < 30; i++) for (const brain of brains) brain.update(match, TICK_DT);
    expect(brains.filter((b) => b.engaging?.id === 'you').length).toBeLessThanOrEqual(2);
  });
});
