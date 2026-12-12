import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_RULES, COSMETICS, WEAPONS, hitsToKill, killLabel } from '../shared';

describe('menu numbers and names', () => {
  it('never shows infinity hits for a launcher', () => {
    expect(hitsToKill(WEAPONS.rocket)).toBe(0);
    expect(killLabel(WEAPONS.rocket)).toBe('2 blasts');
    expect(killLabel(WEAPONS.cluster)).toBe('Bomblets');
    expect(killLabel(WEAPONS.ripper)).toBe(`${hitsToKill(WEAPONS.ripper)} hits`);
  });

  it('gives no two items the same name', () => {
    const names = COSMETICS.map((c) => c.name.toLowerCase());
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it('describes the shock from its rules', () => {
    expect(ABILITIES.shock.note).toContain(`${ABILITY_RULES.shockRadius} m`);
    expect(ABILITIES.shock.note).toContain(`${ABILITY_RULES.shockSeconds} s`);
  });
});
