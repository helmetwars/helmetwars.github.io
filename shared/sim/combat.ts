import { HITBOX } from '../game-config/helmets';
import { MOVEMENT } from '../game-config/movement';
import type { WeaponConfig } from '../game-config/weapons';
import type { Vec3 } from '../types';
import { MELEE } from '../game-config/melee';
/** Damage a sniper headshot deals: more than any player has, so it is always a one-shot kill. */
export const SNIPER_ONE_SHOT = 1000;
import { clamp, distance, lerp, spreadDirection, vec3 } from './math';
import { hasLineOfSight, raycastWorld, type Solid } from './world';

export interface HitTarget {
  id: string;
  position: Vec3;
  height: number;
}

export interface PelletResult {
  end: Vec3;
  normal: Vec3 | null;
  targetId: string | null;
  damage: number;
  crit: boolean;
}

export function damageFalloff(cfg: WeaponConfig, dist: number): number {
  const t = clamp((dist - cfg.falloffStart) / (cfg.falloffEnd - cfg.falloffStart), 0, 1);
  return lerp(1, cfg.minDamage, t);
}

/** Where the middle of someone's helmet is, which is the middle of what you can hit. */
export function hitCentre(t: HitTarget): Vec3 {
  return vec3(t.position.x, t.position.y + HITBOX.centre - (MOVEMENT.standHeight - t.height) * HITBOX.crouchDrop, t.position.z);
}

export const isCrit = (t: HitTarget, at: Vec3): boolean => at.y >= hitCentre(t).y + HITBOX.critAbove;

/** Where a ray from `origin` along the unit vector `dir` strikes this helmet, if it does so within `max`. */
export function raycastHelmet(origin: Vec3, dir: Vec3, t: HitTarget, max: number): { distance: number; normal: Vec3 } | null {
  const c = hitCentre(t);
  const x = origin.x - c.x;
  const y = origin.y - c.y;
  const z = origin.z - c.z;
  const along = x * dir.x + y * dir.y + z * dir.z;
  const gap = along * along - (x * x + y * y + z * z - HITBOX.radius * HITBOX.radius);
  if (gap < 0) return null;
  const root = Math.sqrt(gap);
  // Gone past it entirely.
  if (-along + root < 0) return null;
  const distance = Math.max(0, -along - root);
  if (distance > max) return null;
  return {
    distance,
    normal: vec3((x + dir.x * distance) / HITBOX.radius, (y + dir.y * distance) / HITBOX.radius, (z + dir.z * distance) / HITBOX.radius),
  };
}

/** Server-side hit resolution for one trigger pull. Targets must exclude the shooter. */
export function resolveShot(
  solids: Solid[],
  targets: HitTarget[],
  origin: Vec3,
  aim: Vec3,
  cfg: WeaponConfig,
  spread: number,
  rng: () => number,
): PelletResult[] {
  const results: PelletResult[] = [];
  for (let i = 0; i < cfg.pellets; i++) {
    const dir = spreadDirection(aim, spread, rng);
    const wall = raycastWorld(solids, origin, dir, cfg.range);
    let nearest = wall ? wall.distance : cfg.range;
    let victim: HitTarget | null = null;
    for (const t of targets) {
      const hit = raycastHelmet(origin, dir, t, nearest);
      if (hit && hit.distance < nearest) {
        nearest = hit.distance;
        victim = t;
      }
    }
    const end = vec3(origin.x + dir.x * nearest, origin.y + dir.y * nearest, origin.z + dir.z * nearest);
    let damage = 0;
    let crit = false;
    if (victim) {
      crit = isCrit(victim, end);
      // A sniper hit to the head (or middle) is a one-shot kill.
      damage = crit && cfg.category === 'sniper' ? SNIPER_ONE_SHOT : cfg.damage * damageFalloff(cfg, nearest) * (crit ? cfg.critMultiplier : 1);
    }
    results.push({
      end,
      normal: victim || !wall ? null : wall.normal,
      targetId: victim?.id ?? null,
      damage,
      crit,
    });
  }
  return results;
}

/**
 * The nearest of these that a tool swung from `eye` along `dir` would strike: close, in front and
 * with nothing in between.
 */
export function meleeReach<T>(solids: Solid[], eye: Vec3, dir: Vec3, list: readonly T[], middle: (item: T) => Vec3): T | null {
  let best: T | null = null;
  let nearest: number = MELEE.range;
  for (const item of list) {
    const to = middle(item);
    const d = distance(eye, to);
    if (d >= nearest) continue;
    // Compared level, so the height of what you face does not matter.
    const flat = Math.hypot(to.x - eye.x, to.z - eye.z) * Math.hypot(dir.x, dir.z) || 1;
    const facing = ((to.x - eye.x) * dir.x + (to.z - eye.z) * dir.z) / flat;
    if (facing < MELEE.cone || !hasLineOfSight(solids, eye, to)) continue;
    best = item;
    nearest = d;
  }
  return best;
}

/** Where a swing aims on a person. */
export const chestOf = (t: HitTarget): Vec3 => vec3(t.position.x, t.position.y + t.height * 0.6, t.position.z);
