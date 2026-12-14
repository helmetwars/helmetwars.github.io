import { describe, expect, it } from 'vitest';
import {
  BOT_BATTLE,
  BotController,
  DIFFICULTIES,
  MELEE,
  Match,
  SCRAPYARD,
  Skirmish,
  TICK_DT,
  YOU,
  createMoveState,
  createPracticeState,
  createRng,
  fireShot,
  stepPractice,
  vec3,
  type DifficultyId,
} from '../shared';

/** Plays bots of the given difficulties against each other and returns each side's eliminations. */
function contest(levels: DifficultyId[], seconds: number, seed: number) {
  const match = new Match(SCRAPYARD, { ...BOT_BATTLE, durationSeconds: seconds, scoreLimit: 999 }, seed);
  const bots = levels.map((level, i) => {
    match.addPlayer(`${level}-${i}`, `${level} ${i}`, { isBot: true });
    return new BotController(`${level}-${i}`, seed * 31 + i, DIFFICULTIES[level].bot);
  });
  let shots = 0;
  let hits = 0;
  while (!match.ended) {
    const inputs = new Map(bots.map((b) => [b.playerId, b.update(match, TICK_DT)]));
    for (const e of match.step(inputs, TICK_DT)) {
      if (e.type === 'shot') shots++;
      if (e.type === 'damage') hits++;
    }
  }
  const kills = (level: DifficultyId) => match.standings().filter((p) => p.id.startsWith(level)).reduce((t, p) => t + p.kills, 0);
  return { match, kills, accuracy: hits / Math.max(1, shots), total: match.standings().reduce((t, p) => t + p.kills, 0) };
}

describe('bots', () => {
  it('rank by difficulty when they fight each other', () => {
    let easy = 0;
    let normal = 0;
    let hard = 0;
    for (const seed of [2, 5, 9]) {
      const result = contest(['easy', 'easy', 'normal', 'normal', 'hard', 'hard'], 120, seed);
      easy += result.kills('easy');
      normal += result.kills('normal');
      hard += result.kills('hard');
    }
    expect(hard).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(easy);
  }, 120000);

  it.each(['easy', 'normal', 'hard'] as const)('keep finding and fighting each other on %s', (level) => {
    const result = contest([level, level, level, level, level], 90, 4);
    expect(result.total).toBeGreaterThan(level === "easy" ? 5 : level === "normal" ? 8 : 12);
    for (const p of result.match.players.values()) {
      expect(p.kills + p.deaths, p.name).toBeGreaterThan(0);
      expect(Math.abs(p.move.position.x)).toBeLessThan(40);
      expect(Math.abs(p.move.position.z)).toBeLessThan(40);
    }
  }, 60000);
});

describe('skirmish', () => {
  const start = (difficulty: DifficultyId = 'normal', bots = 3) => {
    const practice = createPracticeState(SCRAPYARD);
    return { practice, game: new Skirmish(SCRAPYARD, practice, { bots, difficulty, helmet: 'striker', seed: 6 }) };
  };

  it('lets bots hunt down a player who just stands there', () => {
    const { practice, game } = start('hard', 5);
    const move = createMoveState(game.you.move.position);
    let hurt = false;
    for (let i = 0; i < 60 * 90 && game.you.deaths === 0; i++) {
      stepPractice(SCRAPYARD, practice, move.position, TICK_DT);
      game.step(move, 0, TICK_DT);
      hurt ||= practice.health < 100;
    }
    expect(hurt).toBe(true);
    expect(game.you.deaths).toBeGreaterThan(0);
  }, 60000);

  it('applies the player\u2019s shots to a bot, counting the kill', () => {
    const { practice, game } = start('easy', 1);
    const bot = [...game.match.players.values()].find((p) => p.isBot)!;
    bot.move.position = vec3(0, 0, 25);
    bot.protection = 0;
    const eye = vec3(0, 1.35, 31);
    const rng = createRng(1);
    for (let i = 0; i < 20 && bot.alive; i++) {
      const shot = fireShot(practice, [], eye, vec3(0, -0.07, -0.9975), vec3(0, 0, 31), rng, 0, game.targets());
      expect(shot.pellets[0]!.struck).toBe('player');
      game.applyShot(shot);
    }
    expect(bot.alive).toBe(false);
    expect(game.you.kills).toBe(1);
    expect(game.match.players.get(YOU)).toBe(game.you);
  });

  it('counts shield as protection and lets a bot take the Overlord helmet', () => {
    const { practice, game } = start('normal', 1);
    const move = createMoveState(vec3(-35, 0, -34));
    practice.shield = 50;
    game.step(move, 0, TICK_DT);
    expect(game.you.health).toBe(150);
    const bot = [...game.match.players.values()].find((p) => p.isBot)!;
    const golden = practice.pickups.find((p) => p.kind === 'golden')!;
    bot.move.position = { ...golden.position };
    game.step(move, 0, TICK_DT);
    expect(bot.overlord).toBeGreaterThan(14);
  });

  it('deals even sides in team modes, seats you where you ask and stops friendly fire', () => {
    const practice = createPracticeState(SCRAPYARD);
    const game = new Skirmish(SCRAPYARD, practice, { mode: 'teams', difficulty: 'normal', helmet: 'striker', bots: 5, team: 1, seed: 4 });
    const all = [...game.match.players.values()];
    const size = (team: number) => all.filter((p) => p.team === team).length;
    expect([size(0), size(1), game.you.team]).toEqual([3, 3, 1]);
    expect(game.targets()).toHaveLength(3);
    const friend = all.find((p) => p.isBot && p.team === 1)!;
    friend.protection = 0;
    expect(game.match.damage(YOU, friend.id, 50)).toEqual([]);
    // Switching brings a bot the other way, so the sides stay even.
    expect(game.switchTeam()).toBe(true);
    expect([game.you.team, size(0), size(1)]).toEqual([0, 3, 3]);
    expect(game.match.switchTeam(YOU) && size(1)).toBe(3);
  });

  it('arms people as the mode says, and fires nothing in a brawl', () => {
    const snipers = new Skirmish(SCRAPYARD, createPracticeState(SCRAPYARD), { mode: 'snipers', difficulty: 'hard', helmet: 'striker', bots: 3 });
    for (const p of snipers.match.players.values()) if (p.isBot) expect(p.weapon.loadout).toEqual(['longshot']);
    const brawl = new Skirmish(SCRAPYARD, createPracticeState(SCRAPYARD), { mode: 'tools', difficulty: 'hard', helmet: 'striker', bots: 5, seed: 8 });
    const move = createMoveState(vec3(-30, 0, -34));
    let shots = 0;
    let swings = 0;
    for (let i = 0; i < 60 * 60; i++) {
      for (const e of brawl.step(move, 0, TICK_DT).match) {
        if (e.type === 'shot') shots++;
        if (e.type === 'swing') swings++;
      }
    }
    expect(shots).toBe(0);
    expect(swings).toBeGreaterThan(5);
  }, 60000);

  it('waits for you to choose when to come back', () => {
    const { practice, game } = start('easy', 1);
    game.you.protection = 0;
    game.match.damage('bot-0', YOU, 1000);
    const move = createMoveState(vec3(-30, 0, -34));
    for (let i = 0; i < 8 * 60; i++) game.step(move, 0, TICK_DT);
    expect(game.you.alive).toBe(false);
    game.match.deploy(YOU);
    expect(game.you.alive).toBe(true);
    expect(practice.health).toBeGreaterThan(0);
  });

  it('restores full health after an elimination', () => {
    const { practice, game } = start('easy', 1);
    const bot = [...game.match.players.values()].find((p) => p.isBot)!;
    bot.protection = 0;
    bot.health = 5;
    bot.move.position = vec3(0, 0, 25);
    practice.health = 12;
    const shot = fireShot(practice, [], vec3(0, 0.8, 28), vec3(0, 0, -1), vec3(0, 0, 28), createRng(1), 0, game.targets());
    game.applyShot(shot);
    expect(bot.alive).toBe(false);
    expect(practice.health).toBe(100);
  });

  it.each(SCRAPYARD.ladders.map((l) => l.id))('climbs up and down ladder %s', (id) => {
    const match = new Match(SCRAPYARD, { ...BOT_BATTLE, durationSeconds: 999 }, 1);
    const me = match.addPlayer('bot', 'bot', { isBot: true });
    const bot = new BotController('bot', 5, DIFFICULTIES.normal.bot);
    const node = (end: 'foot' | 'top') => SCRAPYARD.nav.find((n) => n.id === `${id}-${end}`)!;
    const ladder = SCRAPYARD.ladders.find((l) => l.id === id)!;
    const travel = (from: 'foot' | 'top', to: 'foot' | 'top', arrived: () => boolean) => {
      (bot as unknown as { path: unknown[] }).path = [node(from), node(to)];
      for (let i = 0; i < 10 * 60 && !arrived(); i++) match.step(new Map([['bot', bot.update(match, TICK_DT)]]), TICK_DT);
      return arrived();
    };
    me.move = createMoveState(node('foot').position);
    me.move.grounded = true;
    expect(travel('foot', 'top', () => me.move.grounded && me.move.position.y > ladder.top - 0.8), `up ${JSON.stringify(me.move.position)}`).toBe(true);
    // A few steps to finish getting on, then back down.
    for (let i = 0; i < 20; i++) match.step(new Map([['bot', bot.update(match, TICK_DT)]]), TICK_DT);
    me.move = createMoveState(node('top').position);
    me.move.grounded = true;
    (bot as unknown as { climbing: null }).climbing = null;
    expect(travel('top', 'foot', () => me.move.grounded && me.move.position.y < 0.2), `down ${JSON.stringify(me.move.position)}`).toBe(true);
  });

  it('swings its tool at someone close', () => {
    const match = new Match(SCRAPYARD, { ...BOT_BATTLE, durationSeconds: 999 }, 2);
    const a = match.addPlayer('a', 'a', { isBot: true });
    const b = match.addPlayer('b', 'b', { isBot: true });
    const bot = new BotController('a', 9, DIFFICULTIES.hard.bot);
    let swung = false;
    let struck = 0;
    for (let i = 0; i < 6 * 60 && !(swung && struck); i++) {
      // Hold the other one right in front, unarmed.
      b.protection = 0;
      b.health = 100;
      a.move.position = vec3(0, 0, 28);
      b.move.position = vec3(0, 0, 26.6);
      a.weapon.cooldown = 1;
      for (const e of match.step(new Map([['a', bot.update(match, TICK_DT)]]), TICK_DT)) {
        if (e.type === 'swing') swung = true;
        if (e.type === 'damage' && e.amount === MELEE.damage) struck++;
      }
    }
    expect([swung, struck > 0]).toEqual([true, true]);
  });

  it.each([['easy', 10], ['normal', 12], ['hard', 15]] as const)('does less damage to people than to bots on %s', (difficulty, expected) => {
    const { game } = start(difficulty, 2);
    const [first, second] = [...game.match.players.values()].filter((p) => p.isBot);
    game.you.protection = second!.protection = 0;
    const damage = (victim: string) => game.match.damage(first!.id, victim, 20).find((e) => e.type === 'damage');
    expect(damage(YOU)).toMatchObject({ amount: expected });
    expect(damage(second!.id)).toMatchObject({ amount: 20 });
  });
});
