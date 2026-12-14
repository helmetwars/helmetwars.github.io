import type { ProjectileKind } from '../types';
import { PROJECTILES } from './projectiles';
import type { WeaponId } from '../types';
import { FREE_FOR_ALL } from './match';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  /** The class shown under the name. */
  kind: string;
  /** Which armory filter lists it. */
  category: 'rifle' | 'smg' | 'shotgun' | 'sniper' | 'pistol' | 'lmg' | 'rpg';
  /** Damage per pellet at close range. */
  damage: number;
  pellets: number;
  critMultiplier: number;
  /** Seconds between shots. */
  fireInterval: number;
  automatic: boolean;
  magazine: number;
  /** Spare rounds carried at the start of a life. When they are gone, ammo must be found. */
  reserve: number;
  reloadTime: number;
  equipTime: number;
  /** Spread half-angles in radians. */
  spreadHip: number;
  spreadAds: number;
  /** Extra spread added per shot, decaying over time. */
  bloomPerShot: number;
  bloomMax: number;
  bloomRecovery: number;
  /** Extra spread while moving fast or airborne. Zero for every weapon: moving does not widen the spread (owner's request, 2026-11-30). */
  movementSpread: number;
  /** Camera kick per shot, radians. */
  recoilPitch: number;
  recoilYaw: number;
  /** Damage fades linearly from 1 at falloffStart to minDamage at falloffEnd. */
  falloffStart: number;
  falloffEnd: number;
  minDamage: number;
  range: number;
  adsFov: number;
  adsMoveMultiplier: number;
  /** Damage multiplier while aiming down the sight. Default 1 (none). */
  adsDamage?: number;
}

const deg = (d: number) => (d * Math.PI) / 180;

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  ripper: {
    id: 'ripper',
    name: 'Ripper', kind: 'Assault Rifle', category: 'rifle',
    damage: 12,
    pellets: 1,
    critMultiplier: 1.5,
    fireInterval: 0.1,
    automatic: true,
    magazine: 30, reserve: 180,
    reloadTime: 1.7,
    equipTime: 0.35,
    spreadHip: deg(1.3),
    spreadAds: deg(0.35),
    bloomPerShot: deg(0.35),
    bloomMax: deg(2.2),
    bloomRecovery: deg(9),
    movementSpread: deg(0),
    recoilPitch: deg(0.45),
    recoilYaw: deg(0.2),
    falloffStart: 24,
    falloffEnd: 55,
    minDamage: 0.6,
    range: 120,
    adsFov: 62,
    adsMoveMultiplier: 0.7,
  },
  boomstick: {
    id: 'boomstick',
    name: 'Boomstick', kind: 'Shotgun', category: 'shotgun',
    damage: 8,
    pellets: 9,
    critMultiplier: 1.25,
    fireInterval: 0.85,
    automatic: false,
    magazine: 2, reserve: 40,
    reloadTime: 2.1,
    equipTime: 0.4,
    spreadHip: deg(4.5),
    spreadAds: deg(3.4),
    bloomPerShot: 0,
    bloomMax: 0,
    bloomRecovery: deg(10),
    movementSpread: deg(0),
    recoilPitch: deg(2.6),
    recoilYaw: deg(0.6),
    falloffStart: 7,
    falloffEnd: 20,
    minDamage: 0.25,
    range: 45,
    adsFov: 68,
    adsMoveMultiplier: 0.8,
  },
  longshot: {
    id: 'longshot',
    name: 'Longshot', kind: 'Sniper', category: 'sniper',
    damage: 50,
    pellets: 1,
    critMultiplier: 1.8,
    fireInterval: 1.2,
    automatic: false,
    magazine: 5, reserve: 10,
    reloadTime: 2.4,
    equipTime: 0.5,
    spreadHip: deg(5),
    spreadAds: deg(0.03),
    bloomPerShot: 0,
    bloomMax: 0,
    bloomRecovery: deg(10),
    movementSpread: deg(0),
    recoilPitch: deg(3.5),
    recoilYaw: deg(0.5),
    falloffStart: 200,
    falloffEnd: 201,
    minDamage: 1,
    range: 200,
    adsFov: 28,
    adsMoveMultiplier: 0.5,
  },
  zipper: {
    id: 'zipper', name: 'Zipper', kind: 'SMG', category: 'smg', damage: 8, pellets: 1, critMultiplier: 1.4, fireInterval: 0.066, automatic: true,
    magazine: 40, reserve: 120, reloadTime: 1.5, equipTime: 0.28, spreadHip: deg(1.7), spreadAds: deg(0.9), bloomPerShot: deg(0.22),
    bloomMax: deg(2.4), bloomRecovery: deg(11), movementSpread: deg(0), recoilPitch: deg(0.28), recoilYaw: deg(0.28),
    falloffStart: 14, falloffEnd: 36, minDamage: 0.55, range: 80, adsFov: 68, adsMoveMultiplier: 0.85,
  },
  sidekick: {
    id: 'sidekick', name: 'Sidekick', kind: 'Pistol', category: 'pistol', damage: 25, pellets: 1, critMultiplier: 1.6, fireInterval: 0.38, automatic: false,
    magazine: 8, reserve: 36, reloadTime: 1.3, equipTime: 0.22, spreadHip: deg(0.8), spreadAds: deg(0.15), bloomPerShot: deg(1.1),
    bloomMax: deg(2.5), bloomRecovery: deg(7), movementSpread: deg(0), recoilPitch: deg(1.7), recoilYaw: deg(0.35),
    falloffStart: 18, falloffEnd: 40, minDamage: 0.55, range: 90, adsFov: 60, adsMoveMultiplier: 0.85,
  },
  tagger: {
    id: 'tagger', name: 'Tagger', kind: 'Rifle', category: 'rifle', damage: 14, pellets: 1, critMultiplier: 1.5, fireInterval: 0.13, automatic: true,
    magazine: 25, reserve: 75, reloadTime: 1.9, equipTime: 0.35, spreadHip: deg(1.5), spreadAds: deg(0.2), bloomPerShot: deg(0.34),
    bloomMax: deg(2.2), bloomRecovery: deg(10), movementSpread: deg(0), recoilPitch: deg(0.5), recoilYaw: deg(0.22),
    falloffStart: 28, falloffEnd: 70, minDamage: 0.6, range: 120, adsFov: 58, adsMoveMultiplier: 0.7,
  },
  stinger: {
    id: 'stinger', name: 'Stinger', kind: 'SMG', category: 'smg', damage: 12, pellets: 1, critMultiplier: 1.4, fireInterval: 0.1, automatic: true,
    magazine: 25, reserve: 75, reloadTime: 1.4, equipTime: 0.3, spreadHip: deg(1.5), spreadAds: deg(0.65), bloomPerShot: deg(0.2),
    bloomMax: deg(1.9), bloomRecovery: deg(11), movementSpread: deg(0), recoilPitch: deg(0.3), recoilYaw: deg(0.16),
    falloffStart: 10, falloffEnd: 34, minDamage: 0.55, range: 90, adsFov: 66, adsMoveMultiplier: 0.82,
  },
  hauler: {
    id: 'hauler', name: 'Hauler', kind: 'LMG', category: 'lmg', damage: 11, pellets: 1, critMultiplier: 1.4, fireInterval: 0.088, automatic: true,
    magazine: 50, reserve: 150, reloadTime: 3.0, equipTime: 0.7, spreadHip: deg(2.6), spreadAds: deg(0.6), bloomPerShot: deg(0.25),
    bloomMax: deg(2.6), bloomRecovery: deg(8), movementSpread: deg(0), recoilPitch: deg(0.55), recoilYaw: deg(0.35),
    falloffStart: 24, falloffEnd: 60, minDamage: 0.6, range: 120, adsFov: 62, adsMoveMultiplier: 0.55,
  },
  eagle: {
    id: 'eagle', name: 'Eagle', kind: 'Marksman Rifle', category: 'rifle', damage: 26, pellets: 1, critMultiplier: 1.7, fireInterval: 0.32, automatic: false, adsDamage: 1.2,
    magazine: 12, reserve: 24, reloadTime: 2, equipTime: 0.42, spreadHip: deg(3), spreadAds: deg(0.06), bloomPerShot: deg(0.7),
    bloomMax: deg(2.2), bloomRecovery: deg(6), movementSpread: deg(0), recoilPitch: deg(1.5), recoilYaw: deg(0.35),
    falloffStart: 60, falloffEnd: 120, minDamage: 0.7, range: 160, adsFov: 38, adsMoveMultiplier: 0.6,
  },
  whisper: {
    id: 'whisper', name: 'Whisper', kind: 'Silenced SMG', category: 'smg', damage: 10, pellets: 1, critMultiplier: 1.5, fireInterval: 0.08, automatic: true,
    magazine: 32, reserve: 96, reloadTime: 1.45, equipTime: 0.28, spreadHip: deg(1.4), spreadAds: deg(0.4), bloomPerShot: deg(0.18),
    bloomMax: deg(1.8), bloomRecovery: deg(11), movementSpread: deg(0), recoilPitch: deg(0.24), recoilYaw: deg(0.16),
    falloffStart: 16, falloffEnd: 38, minDamage: 0.5, range: 75, adsFov: 60, adsMoveMultiplier: 0.85,
  },
  thumper: {
    id: 'thumper', name: 'Thumper', kind: 'Auto Shotgun', category: 'shotgun', damage: 4, pellets: 8, critMultiplier: 1.25, fireInterval: 0.32, automatic: true,
    magazine: 2, reserve: 40, reloadTime: 2.9, equipTime: 0.5, spreadHip: deg(5.2), spreadAds: deg(4), bloomPerShot: deg(0.5),
    bloomMax: deg(2), bloomRecovery: deg(8), movementSpread: deg(0), recoilPitch: deg(1.5), recoilYaw: deg(0.6),
    falloffStart: 6, falloffEnd: 18, minDamage: 0.25, range: 40, adsFov: 70, adsMoveMultiplier: 0.75,
  },
  buzzsaw: {
    id: 'buzzsaw', name: 'Buzzsaw', kind: 'Minigun', category: 'lmg', damage: 7, pellets: 1, critMultiplier: 1.3, fireInterval: 0.055, automatic: true,
    magazine: 120, reserve: 120, reloadTime: 4.6, equipTime: 0.9, spreadHip: deg(3.2), spreadAds: deg(1.5), bloomPerShot: deg(0.12),
    bloomMax: deg(2.2), bloomRecovery: deg(7), movementSpread: deg(0), recoilPitch: deg(0.22), recoilYaw: deg(0.3),
    falloffStart: 20, falloffEnd: 45, minDamage: 0.5, range: 100, adsFov: 68, adsMoveMultiplier: 0.45,
  },
  cannon: {
    id: 'cannon', name: 'Cannon', kind: 'Revolver', category: 'pistol', damage: 34, pellets: 1, critMultiplier: 1.7, fireInterval: 0.7, automatic: false,
    magazine: 5, reserve: 18, reloadTime: 2.2, equipTime: 0.34, spreadHip: deg(1.2), spreadAds: deg(0.1), bloomPerShot: deg(1.8),
    bloomMax: deg(3), bloomRecovery: deg(5), movementSpread: deg(0), recoilPitch: deg(3.2), recoilYaw: deg(0.6),
    falloffStart: 22, falloffEnd: 48, minDamage: 0.55, range: 100, adsFov: 58, adsMoveMultiplier: 0.8,
  },
  // RPG: fires a projectile, not a hitscan shot. Damage comes from the blast (game-config/projectiles.ts).
  // The rocket and cluster models are placeholders: they reuse existing gun models until Meshy or Blender makes theirs.
  // Heavy pistols. Placeholder models: they reuse the pistol models until new ones exist.
  deadeye: {
    id: 'deadeye', name: 'Deadeye', kind: 'Heavy Pistol', category: 'pistol', damage: 70, pellets: 1, critMultiplier: 1.6, fireInterval: 0.9, automatic: false,
    magazine: 4, reserve: 12, reloadTime: 2.2, equipTime: 0.4, spreadHip: deg(0.8), spreadAds: deg(0.05), bloomPerShot: deg(0.4),
    bloomMax: deg(1.5), bloomRecovery: deg(6), movementSpread: deg(0), recoilPitch: deg(3), recoilYaw: deg(0.4),
    falloffStart: 60, falloffEnd: 140, minDamage: 0.8, range: 160, adsFov: 40, adsMoveMultiplier: 0.7, adsDamage: 1.1,
  },
  vanguard: {
    id: 'vanguard', name: 'Vanguard', kind: 'Heavy Pistol', category: 'pistol', damage: 14, pellets: 1, critMultiplier: 1.4, fireInterval: 0.11, automatic: true,
    magazine: 24, reserve: 72, reloadTime: 1.9, equipTime: 0.35, spreadHip: deg(1.4), spreadAds: deg(0.45), bloomPerShot: deg(0.2),
    bloomMax: deg(2), bloomRecovery: deg(9), movementSpread: deg(0), recoilPitch: deg(0.7), recoilYaw: deg(0.3),
    falloffStart: 16, falloffEnd: 40, minDamage: 0.6, range: 100, adsFov: 62, adsMoveMultiplier: 0.8,
  },
  rocket: {
    id: 'rocket', name: 'Rocket', kind: 'RPG', category: 'rpg', damage: 0, pellets: 0, critMultiplier: 1, fireInterval: 1.4, automatic: false,
    magazine: 2, reserve: 6, reloadTime: 2.8, equipTime: 0.5, spreadHip: deg(0.2), spreadAds: deg(0.2), bloomPerShot: 0,
    bloomMax: 0, bloomRecovery: deg(10), movementSpread: deg(0), recoilPitch: deg(4), recoilYaw: deg(0.4),
    falloffStart: 1, falloffEnd: 2, minDamage: 0, range: 200, adsFov: 50, adsMoveMultiplier: 0.6,
  },
  cluster: {
    id: 'cluster', name: 'Cluster', kind: 'RPG', category: 'rpg', damage: 0, pellets: 0, critMultiplier: 1, fireInterval: 1.4, automatic: false,
    magazine: 2, reserve: 6, reloadTime: 2.8, equipTime: 0.5, spreadHip: deg(0.2), spreadAds: deg(0.2), bloomPerShot: 0,
    bloomMax: 0, bloomRecovery: deg(10), movementSpread: deg(0), recoilPitch: deg(4), recoilYaw: deg(0.4),
    falloffStart: 1, falloffEnd: 2, minDamage: 0, range: 200, adsFov: 50, adsMoveMultiplier: 0.6,
  },
};

/** Body hits at close range needed to eliminate a full-health player (every pellet landing). */
export const hitsToKill = (w: WeaponConfig, health = FREE_FOR_ALL.maxHealth) =>
  // Launchers have no bullet damage, so there is no number of hits: 0 rather than Infinity.
  w.damage > 0 ? Math.ceil(health / (w.damage * w.pellets)) : 0;

/** A gun's hits to eliminate, in words. A launcher counts blasts, or says its bomblets do the work. */
export function killLabel(w: WeaponConfig, health = FREE_FOR_ALL.maxHealth): string {
  if (w.category !== 'rpg') return `${hitsToKill(w, health)} hits`;
  const blast = PROJECTILES[w.id as ProjectileKind]?.damage ?? 0;
  if (blast <= 0) return 'Bomblets';
  const blasts = Math.ceil(health / blast);
  return blasts === 1 ? '1 blast' : `${blasts} blasts`;
}

/** The damage one shot does at best: bullets for a gun, the blast (or all its bomblets) for a launcher. */
export function shotDamage(w: WeaponConfig): number {
  if (w.category !== 'rpg') return w.damage * w.pellets;
  const shot = PROJECTILES[w.id as ProjectileKind];
  if (!shot) return 0;
  return shot.split ? shot.split * PROJECTILES.bomblet.damage : shot.damage;
}

/**
 * Key 1 holds your primary and key 2 your sidearm, both chosen before you deploy.
 * Every weapon is free to everyone: nothing earned or bought changes combat.
 */
export const LOADOUT_OPTIONS: readonly (readonly WeaponId[])[] = [
  ['ripper', 'zipper', 'boomstick', 'longshot', 'tagger', 'stinger', 'hauler', 'eagle', 'whisper', 'thumper', 'buzzsaw', 'rocket', 'cluster'],
  ['sidekick', 'cannon', 'deadeye', 'vanguard'],
];

/** The default choice for each slot. */
export const LOADOUT: readonly WeaponId[] = LOADOUT_OPTIONS.map((options) => options[0]!);

/** A valid loadout, replacing anything that does not belong in its slot. */
export const cleanLoadout = (chosen: readonly unknown[] = []): WeaponId[] =>
  LOADOUT_OPTIONS.map((options, slot) => options.find((id) => id === chosen[slot]) ?? options[0]!);
