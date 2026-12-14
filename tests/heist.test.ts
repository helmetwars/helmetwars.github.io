import { describe, expect, it } from 'vitest';
import {
  BOT_BATTLE,
  BOT_NORMAL,
  BotController,
  HEIST,
  Match,
  NO_KILL_LIMIT,
  SCRAPYARD,
  TICK_DT,
  emptyInput,
  stackValue,
  warlordOf,
  type InputCommand,
  type MatchEvent,
} from '@helmet-wars/shared';

const heist = (seed = 1) => new Match(SCRAPYARD, { ...BOT_BATTLE, rules: 'heist', scoreLimit: NO_KILL_LIMIT, durationSeconds: 480 }, seed);

/** Two players stood well apart, with nothing protecting them. */
function pair() {
  const match = heist();
  const a = match.addPlayer('a', 'A', { external: true, helmet: 'striker' });
  const b = match.addPlayer('b', 'B', { external: true, helmet: 'titan' });
  a.protection = b.protection = 0;
  a.move.position = { x: 0, y: 0, z: 0 };
  b.move.position = { x: 10, y: 0, z: 10 };
  return { match, a, b };
}

const run = (match: Match, seconds: number) => {
  const events: MatchEvent[] = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) events.push(...match.step(new Map(), TICK_DT));
  return events;
};

describe('Helmet Heist', () => {
  it('drops your helmet and your whole stack when you fall', () => {
    const { match, b } = pair();
    b.stack = [{ helmet: 'volt', owner: 'c' }, { helmet: 'jet', owner: 'd' }];
    match.damage('a', 'b', 999);
    expect(match.drops.map((d) => d.helmet).sort()).toEqual(['jet', 'titan', 'volt']);
    expect(b.stack).toEqual([]);
  });

  it('stacks what you walk over and leaves your own helmet on', () => {
    const { match, a } = pair();
    match.damage('a', 'b', 999);
    match.drops[0]!.position = { ...a.move.position };
    run(match, 0.1);
    expect(a.stack).toEqual([{ helmet: 'titan', owner: 'b' }]);
    expect(a.helmet).toBe('striker');
  });

  it('banks after standing on the open compactor, and counts your own helmet double', () => {
    const { match, a } = pair();
    const compactor = match.objective.compactor!;
    a.stack = [{ helmet: 'titan', owner: 'b' }, { helmet: 'striker', owner: 'a' }];
    expect(stackValue(a)).toBe(1 + HEIST.ownValue);
    compactor.open = HEIST.openSeconds;
    compactor.next = 0;
    a.move.position = { ...compactor.position };
    run(match, HEIST.bankSeconds - 0.5);
    expect(a.points).toBe(0);
    // Being hurt starts the count again.
    match.damage('b', 'a', 5);
    run(match, HEIST.bankSeconds - 0.5);
    expect(a.points).toBe(0);
    const events = run(match, 1);
    expect(a.points).toBe(1 + HEIST.ownValue);
    expect(a.stack).toEqual([]);
    expect(events.some((e) => e.type === 'objective' && e.action === 'banked')).toBe(true);
  });

  it('opens the compactor on time and shuts it again', () => {
    const { match } = pair();
    const events = run(match, HEIST.firstAt + 1);
    expect(events.some((e) => e.type === 'objective' && e.action === 'opened')).toBe(true);
    expect(match.objective.compactor!.open).toBeGreaterThan(0);
    run(match, HEIST.openSeconds);
    expect(match.objective.compactor!.open).toBe(0);
  });

  it('spends the top helmet to use its ability once', () => {
    const match = heist();
    const p = match.addPlayer('p', 'P', { helmet: 'striker' });
    p.stack = [{ helmet: 'titan', owner: 'b' }];
    match.step(new Map([['p', { ...emptyInput(0), burn: true }]]), TICK_DT);
    expect(p.stack).toEqual([]);
    expect(p.guard).toBeGreaterThan(0);
  });

  it('marks the tallest stack as Warlord, and nobody on a tie', () => {
    const { match, a, b } = pair();
    a.stack = [{ helmet: 'volt', owner: 'x' }, { helmet: 'jet', owner: 'y' }];
    expect(warlordOf(match.players.values())).toBe(a);
    b.stack = [...a.stack];
    expect(warlordOf(match.players.values())).toBeNull();
  });

  it('has bots that gather and bank by themselves', () => {
    const match = heist(7);
    const bots = Array.from({ length: 6 }, (_, i) => {
      match.addPlayer(`bot${i}`, `Bot ${i}`, { isBot: true });
      return new BotController(`bot${i}`, i + 1, BOT_NORMAL);
    });
    let banked = 0;
    while (!match.ended) {
      const inputs = new Map<string, InputCommand>(bots.map((b) => [b.playerId, b.update(match, TICK_DT)]));
      banked += match.step(inputs, TICK_DT).filter((e) => e.type === 'objective' && e.action === 'banked').length;
    }
    console.log(`heist: ${banked} banks, scores ${[...match.players.values()].map((p) => p.points).join(' ')}`);
    expect(banked).toBeGreaterThan(0);
  }, 240_000);
});
