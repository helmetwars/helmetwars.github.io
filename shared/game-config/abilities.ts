/**
 * One ability at a time, used with key X. Every helmet has its own, and each of those five belongs
 * to one of the five helmets everyone starts with. The Season 2 abilities can be swapped in for a
 * helmet's own on any helmet, by everyone, free. So a helmet that is bought or earned never gives
 * anything a free one does not: nothing sold affects combat.
 */
export type AbilityId = 'dash' | 'shield' | 'cloak' | 'shock' | 'boost' | 'mend' | 'rush' | 'leap';

/** The abilities anyone may choose instead of their helmet's own. */
export const SWAP_ABILITIES: readonly AbilityId[] = ['mend', 'rush', 'leap'];

export const isSwapAbility = (id: unknown): id is AbilityId => SWAP_ABILITIES.includes(id as AbilityId);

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
  shield: 35,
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
  /** Health given back by Mend. */
  mend: 40,
  rushSeconds: 4,
  /** Share of normal speed while rushing. */
  rushSpeed: 1.35,
  leapSpeed: 13,
  leapLift: 10.5,
} as const;

export const ABILITIES: Record<AbilityId, AbilityConfig> = {
  dash: { id: 'dash', name: 'Dash', note: 'Burst forward the way you are moving.', cooldown: 8 },
  shield: { id: 'shield', name: 'Shield', note: 'A shield that soaks up 35 damage for 10 s.', cooldown: 20 },
  cloak: { id: 'cloak', name: 'Cloak', note: 'Nearly invisible for 5 s. Attacking ends it.', cooldown: 16 },
  shock: { id: 'shock', name: 'Shock', note: `Hits enemies within ${ABILITY_RULES.shockRadius} m for ${ABILITY_RULES.shockDamage} damage and nearly stops them for ${ABILITY_RULES.shockSeconds} s.`, cooldown: 14 },
  boost: { id: 'boost', name: 'Boost', note: 'Launch high into the air.', cooldown: 10 },
  mend: { id: 'mend', name: 'Mend', note: `Get ${ABILITY_RULES.mend} health back at once.`, cooldown: 18 },
  rush: { id: 'rush', name: 'Rush', note: `Move ${Math.round((ABILITY_RULES.rushSpeed - 1) * 100)}% faster for ${ABILITY_RULES.rushSeconds} s.`, cooldown: 15 },
  leap: { id: 'leap', name: 'Leap', note: 'Jump a long way the way you are moving.', cooldown: 10 },
};
