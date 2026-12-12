/**
 * One ability per helmet, used with key X. There are five, and each belongs to one of the five
 * helmets everyone starts with, so a helmet that is bought or earned never gives anything a free
 * one does not: nothing sold affects combat.
 */
export type AbilityId = 'dash' | 'shield' | 'cloak' | 'shock' | 'boost';

export interface AbilityConfig {
  id: AbilityId;
  name: string;
  note: string;
  /** Seconds before it can be used again. */
  cooldown: number;
}

export const ABILITY_RULES = {
  dashSpeed: 19,
  dashLift: 3.5,
  boostSpeed: 15.5,
  shield: 50,
  shieldSeconds: 10,
  cloakSeconds: 5,
  /** Bots still notice a cloaked player this close. */
  cloakSight: 4,
  /** A bigger shock box: everyone in it is frozen for two seconds. */
  shockRadius: 14,
  shockSeconds: 2,
  /** Damage to each player inside the shock box. */
  shockDamage: 35,
  /** Share of normal speed while shocked: nearly frozen. */
  shockSlow: 0.2,
} as const;

export const ABILITIES: Record<AbilityId, AbilityConfig> = {
  dash: { id: 'dash', name: 'Dash', note: 'Burst forward the way you are moving.', cooldown: 8 },
  shield: { id: 'shield', name: 'Shield', note: 'A shield that soaks up 50 damage for 10 s.', cooldown: 20 },
  cloak: { id: 'cloak', name: 'Cloak', note: 'Nearly invisible for 5 s. Attacking ends it.', cooldown: 16 },
  shock: { id: 'shock', name: 'Shock', note: `Hits enemies within ${ABILITY_RULES.shockRadius} m for ${ABILITY_RULES.shockDamage} damage and nearly stops them for ${ABILITY_RULES.shockSeconds} s.`, cooldown: 14 },
  boost: { id: 'boost', name: 'Boost', note: 'Launch high into the air.', cooldown: 10 },
};
