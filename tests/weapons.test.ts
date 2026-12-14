import { describe, expect, it } from 'vitest';
import {
  FREE_FOR_ALL,
  HEALTH_MODES,
  LOADOUT_OPTIONS,
  Match,
  SCRAPYARD,
  TICK_DT,
  WEAPONS,
  createPracticeState,
  createRng,
  createWeaponState,
  emptyInput,
  stepWeapon,
  damagePlayer,
  fireShot,
  hitsToKill,
  playerHeight,
  stepPractice,
  vec3,
  type WeaponId,
} from '../shared';

/** Fires at a still player from close range until they fall, and counts the trigger pulls. */
function shotsToKill(weapon: WeaponId): number {
  const practice = createPracticeState(SCRAPYARD);
  practice.weapon = createWeaponState(0, [weapon]);
  const match = new Match(SCRAPYARD, FREE_FOR_ALL, 3);
  match.addPlayer('a', 'A');
  const target = match.addPlayer('b', 'B');
  target.move.position = vec3(0, 0, 25);
  target.protection = 0;
  let shots = 0;
  while (target.alive && shots < 40) {
    // Aimed level at the body, 3 m away, with no spread.
    const opponents = [{ id: 'b', position: target.move.position, height: playerHeight(target.move) }];
    const shot = fireShot(practice, [], vec3(0, 0.8, 28), vec3(0, 0, -1), vec3(0, 0, 28), createRng(1), 0, opponents);
    for (const hit of shot.hits) match.damage('a', hit.victimId, hit.damage, hit.crit, weapon);
    shots++;
  }
  return shots;
}

describe('weapon balance', () => {
  it.each(LOADOUT_OPTIONS.flat().filter((id) => WEAPONS[id].category !== 'rpg'))('%s eliminates in the number of hits shown', (weapon) => {
    expect(shotsToKill(weapon)).toBe(hitsToKill(WEAPONS[weapon]));
  });
});

describe('health modes', () => {
  const wait = (mode: keyof typeof HEALTH_MODES, seconds: number) => {
    const s = createPracticeState(SCRAPYARD);
    damagePlayer(s, 60);
    for (let i = 0; i < seconds * 60; i++) stepPractice(SCRAPYARD, s, vec3(500, 0, 500), TICK_DT, HEALTH_MODES[mode].recovery);
    return s.health;
  };

  it('keeps health where it is with eliminations only', () => {
    expect(wait('kills', 30)).toBe(40);
  });

  it('recovers after a pause, up to full', () => {
    expect(wait('recover', 4)).toBe(40);
    expect(wait('recover', 8)).toBeGreaterThan(50);
    expect(wait('recover', 30)).toBe(100);
  });

  it('applies the same rule inside a match', () => {
    for (const [mode, healed] of [['kills', false], ['recover', true]] as const) {
      const match = new Match(SCRAPYARD, { ...FREE_FOR_ALL, recovery: HEALTH_MODES[mode].recovery }, 3);
      const player = match.addPlayer('a', 'A');
      player.health = 40;
      for (let i = 0; i < 8 * 60; i++) match.step(new Map(), TICK_DT);
      expect(player.health > 40).toBe(healed);
    }
  });
});

describe('empty and reloading guns', () => {
  it('lets a fresh trigger pull give up a reload while a round is loaded', () => {
    const w = createWeaponState(0);
    w.ammo[0] = 3;
    stepWeapon(w, { ...emptyInput(0), reload: true }, 1 / 60);
    expect(w.reload).toBeGreaterThan(0);
    const shot = stepWeapon(w, { ...emptyInput(0), fire: true }, 1 / 60);
    expect(shot.fired).toBe(true);
    expect(w.reload).toBe(0);
    expect(w.ammo[0]).toBe(2);
  });

  it('clicks dry when nothing is left anywhere', () => {
    const w = createWeaponState(0);
    w.ammo[0] = 0;
    w.reserve[0] = 0;
    expect(stepWeapon(w, { ...emptyInput(0), fire: true }, 1 / 60).dry).toBe(true);
  });
});
