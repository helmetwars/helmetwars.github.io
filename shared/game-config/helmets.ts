import type { HelmetId } from '../types';
import type { AbilityId } from './abilities';

export interface HelmetConfig {
  id: HelmetId;
  name: string;
  /** What key X does. Every ability is also on one of the free starting helmets. */
  ability: AbilityId;
  /** Paint on the blaster and menu accents. */
  color: string;
  /** Found on the map; cannot be chosen before a match. */
  pickupOnly?: boolean;
}

/** The floating helmet characters. Deliberately no hitbox fields: every helmet uses HITBOX below. */
export const HELMETS: Record<HelmetId, HelmetConfig> = {
  striker: { id: 'striker', name: 'Striker', ability: 'dash', color: '#FF7924' },
  titan: { id: 'titan', name: 'Titan', ability: 'shield', color: '#5E6472' },
  phantom: { id: 'phantom', name: 'Phantom', ability: 'cloak', color: '#8438D6' },
  volt: { id: 'volt', name: 'Volt', ability: 'shock', color: '#1E78E8' },
  jet: { id: 'jet', name: 'Jet', ability: 'boost', color: '#E8412C' },
  knight: { id: 'knight', name: 'Knight', ability: 'shield', color: '#9AA3B5' },
  astro: { id: 'astro', name: 'Astro', ability: 'boost', color: '#2FB9C9' },
  viking: { id: 'viking', name: 'Viking', ability: 'shock', color: '#B9803F' },
  samurai: { id: 'samurai', name: 'Samurai', ability: 'dash', color: '#C7273A' },
  diver: { id: 'diver', name: 'Deep Diver', ability: 'shield', color: '#C98A32' },
  robot: { id: 'robot', name: 'Mech', ability: 'shield', color: '#35D2FF' },
  pumpkin: { id: 'pumpkin', name: 'Pumpkin', ability: 'cloak', color: '#FF7924' },
  shark: { id: 'shark', name: 'Shark', ability: 'dash', color: '#7A8CA8' },
  dragon: { id: 'dragon', name: 'Dragon', ability: 'boost', color: '#2F8F55' },
  alien: { id: 'alien', name: 'Visitor', ability: 'cloak', color: '#8EDB2E' },
  wizard: { id: 'wizard', name: 'Wizard', ability: 'shock', color: '#2B62D8' },
  gladiator: { id: 'gladiator', name: 'Gladiator', ability: 'shield', color: '#C98A32' },
  bunny: { id: 'bunny', name: 'Bunny', ability: 'boost', color: '#FF8FC4' },
  cat: { id: 'cat', name: 'Alley Cat', ability: 'dash', color: '#3A3E49' },
  frog: { id: 'frog', name: 'Hopper', ability: 'boost', color: '#8EDB2E' },
  king: { id: 'king', name: 'The King', ability: 'shield', color: '#7A3CD6' },
  unicorn: { id: 'unicorn', name: 'Unicorn', ability: 'boost', color: '#FF8FC4' },
  cowboy: { id: 'cowboy', name: 'Sheriff', ability: 'dash', color: '#B9803F' },
  reaper: { id: 'reaper', name: 'Reaper', ability: 'cloak', color: '#B63CFF' },
  overlord: { id: 'overlord', name: 'Overlord', ability: 'shield', color: '#FFB51A', pickupOnly: true },
};

/** Helmets a player may choose. */
export const HELMET_IDS = (Object.keys(HELMETS) as HelmetId[]).filter((id) => !HELMETS[id].pickupOnly);

/** One shared competitive hitbox. Height follows the movement state (standing / crouched). */
export const HITBOX = {
  /** A ball around the drawn helmet, the same for every one. Metres. */
  radius: 0.6,
  /** Its centre above the feet when standing: where the helmet floats. */
  centre: 0.89,
  /** How far the centre drops for each metre a crouch takes off the height, as the drawn helmet does. */
  crouchDrop: 0.62,
  /** Hits higher than this above the centre are critical. */
  critAbove: 0.2,
} as const;
