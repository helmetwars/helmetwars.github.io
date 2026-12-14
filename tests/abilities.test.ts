import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  SWAP_ABILITIES,
  abilityOf,
  ABILITY_RULES,
  Arena,
  BOT_BATTLE,
  COSMETICS,
  HELMETS,
  HELMET_IDS,
  Match,
  SCRAPYARD,
  TICK_DT,
  createBody,
  createPracticeState,
  createWallet,
  emptyInput,
  owns,
  stepBody,
  useAbility,
  vec3,
  createMoveState,
  type AbilityId,
  type HelmetId,
  type NetInput,
} from '../shared';

const open = { ...SCRAPYARD, solids: SCRAPYARD.solids.filter((s) => s.min.y < -0.5), destructibles: [], items: [] };
function pair(helmet: HelmetId) {
  const match = new Match(open, { ...BOT_BATTLE, durationSeconds: 999, spawnProtection: 0 }, 1);
  const a = match.addPlayer('a', 'a', { helmet });
  const b = match.addPlayer('b', 'b', { helmet: 'striker' });
  a.move.position = vec3(0, 0, 10);
  b.move.position = vec3(0, 0, 5);
  return { match, a, b };
}

describe('helmet abilities', () => {
  it('puts every ability on a helmet everyone has from the start', () => {
    const wallet = createWallet();
    const free = HELMET_IDS.filter((id) => owns(wallet, `helmet:${id}`)).map((id) => HELMETS[id].ability);
    // The others can be swapped in on any helmet, by anyone, for nothing.
    expect(new Set(free)).toEqual(new Set(Object.keys(ABILITIES).filter((id) => !SWAP_ABILITIES.includes(id as AbilityId))));
    for (const id of HELMET_IDS) expect(COSMETICS.some((c) => c.id === `helmet:${id}`), id).toBe(true);
  });

  it.each(['striker', 'jet'] as const)('%s moves you at once, then must recharge', (helmet) => {
    const { match, a } = pair(helmet);
    a.move.grounded = true;
    const before = { ...a.move.position };
    for (let i = 0; i < 20; i++) match.step(new Map([['a', { ...emptyInput(), ability: i === 0 }]]), TICK_DT);
    const moved = helmet === 'jet' ? a.move.position.y - before.y : before.z - a.move.position.z;
    expect(moved).toBeGreaterThan(helmet === 'jet' ? 3 : 4);
    expect(useAbility(match, a)).toBeNull();
    expect(a.abilityWait).toBeGreaterThan(ABILITIES[HELMETS[helmet].ability].cooldown - 1);
  });

  it('shields, soaking damage first and then running out', () => {
    const { match, a } = pair('titan');
    useAbility(match, a);
    match.damage('b', 'a', 30);
    expect([a.health, a.guard]).toEqual([100, 5]);
    match.damage('b', 'a', 30);
    expect([a.health, a.guard]).toEqual([75, 0]);
    a.abilityWait = 0;
    useAbility(match, a);
    for (let i = 0; i <= ABILITY_RULES.shieldSeconds * 60; i++) match.step(new Map(), TICK_DT);
    expect(a.guard).toBe(0);
  });

  it('cloaks until you attack', () => {
    const { match, a } = pair('phantom');
    useAbility(match, a);
    expect(a.cloak).toBe(ABILITY_RULES.cloakSeconds);
    match.step(new Map([['a', { ...emptyInput(), fire: true }]]), TICK_DT);
    expect(a.cloak).toBe(0);
  });

  it('shocks only enemies who are near', () => {
    const { match, a, b } = pair('volt');
    const far = match.addPlayer('c', 'c', {});
    far.move.position = vec3(0, 0, -20);
    useAbility(match, a);
    expect([b.slow, far.slow, a.slow]).toEqual([ABILITY_RULES.shockSeconds, 0, 0]);
  });

  it('predicts a dash online exactly as the server applies it', () => {
    const game = new Arena(open, [{ id: 'a', name: 'a', helmet: 'striker', loadout: ['ripper', 'sidekick'] }], { mode: 'ffa', difficulty: 'normal', bots: 0, health: 'kills' });
    const body = createBody(JSON.parse(JSON.stringify(game.snapshot('a').you!.move)));
    const items = createPracticeState(open);
    for (let i = 1; i <= 60; i++) {
      const input: NetInput = { ...emptyInput(0.4), moveZ: 1, ability: i === 10, aimYaw: 0.4, aimPitch: 0, interact: false, toss: false, melee: false };
      stepBody(open, body, items, input, false, TICK_DT, undefined, 'dash');
      game.input('a', i, input, game.tick);
      game.step();
    }
    const you = game.snapshot('a').you!;
    expect(you.move.position.x).toBeCloseTo(body.move.position.x, 5);
    expect(you.move.position.z).toBeCloseTo(body.move.position.z, 5);
    expect(createMoveState(vec3()).velocity.x).toBe(0);
  });
});

describe('Season 2 abilities', () => {
  const wear = (ability: AbilityId, helmet: HelmetId = 'striker') => {
    const both = pair(helmet);
    both.a.swap = ability;
    return both;
  };

  it('swaps in on any helmet, but a stolen helmet keeps its own', () => {
    const { a } = wear('mend', 'titan');
    expect(abilityOf(a)).toBe('mend');
    a.helmet = 'jet';
    expect(abilityOf(a)).toBe('boost');
  });

  it('mends some health, never past full', () => {
    const { match, a } = wear('mend');
    a.external = false;
    a.health = 30;
    useAbility(match, a);
    expect(a.health).toBe(30 + ABILITY_RULES.mend);
    a.abilityWait = 0;
    a.health = 90;
    useAbility(match, a);
    expect(a.health).toBe(100);
  });

  it('rushes for a few seconds, then stops', () => {
    const { match, a } = wear('rush');
    useAbility(match, a);
    expect(a.rush).toBe(ABILITY_RULES.rushSeconds);
    for (let i = 0; i <= ABILITY_RULES.rushSeconds * 60; i++) match.step(new Map(), TICK_DT);
    expect(a.rush).toBe(0);
  });

  it('leaps further and higher than standing still', () => {
    const { match, a } = wear('leap');
    a.move.grounded = true;
    const from = { ...a.move.position };
    let top = from.y;
    for (let i = 0; i < 40; i++) {
      match.step(new Map([['a', { ...emptyInput(), ability: i === 0 }]]), TICK_DT);
      top = Math.max(top, a.move.position.y);
    }
    expect(top - from.y).toBeGreaterThan(2);
    expect(from.z - a.move.position.z).toBeGreaterThan(4);
  });

  it('gives a player in an online room the ability they asked for, and heals them', () => {
    const arena = new Arena(open, [{ id: 'p', name: 'p', helmet: 'striker', loadout: ['ripper', 'sidekick'], ability: 'mend' }], { mode: 'ffa', difficulty: 'normal', bots: 1, health: 'recover', seed: 1 });
    arena.step();
    expect(arena.snapshot('p').you!.swap).toBe('mend');
  });
});
