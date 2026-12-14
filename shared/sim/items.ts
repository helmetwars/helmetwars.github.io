import { ITEMS, ITEM_RULES as R, type BoostKind, type ItemKind } from '../game-config/items';
import type { MovementTuning } from '../game-config/movement';
import type { HealthRecovery } from '../game-config/match';
import type { GrenadeKind, Vec3 } from '../types';
import { SNIPER_ONE_SHOT, chestOf, damageFalloff, isCrit, raycastHelmet, meleeReach, type HitTarget } from './combat';
import { clamp, distance, spreadDirection, vec3 } from './math';
import { createWeaponState, currentWeapon, resupply, type WeaponState } from './weapons';
import { GRENADE_RULES } from '../game-config/grenades';
import { ABILITY_RULES } from '../game-config/abilities';
import { LOCKS, MELEE, type CrateLock } from '../game-config/melee';
import type { ToolId } from '../game-config/cosmetics';
import { blastConfig, blastEffect, type Blast, type GrenadeField } from './grenades';
import { hasLineOfSight, raycastSolid, raycastWorld, type Destructible, type MapDefinition, type Solid } from './world';

export interface Pickup {
  id: string;
  kind: ItemKind;
  position: Vec3;
  /** Seconds until it is back; 0 means collectable. */
  cooldown: number;
  /** Seconds left for a crate drop; Infinity for map pickups. */
  life: number;
}

export interface DestructibleState {
  spec: Destructible;
  health: number;
  cooldown: number;
}

/** The local player's health, weapons and boosts, with the items and breakables of the offline modes. */
export interface PracticeState extends GrenadeField {
  /** Grenades you carry, all of one kind: the last you picked up. */
  carried: number;
  carriedKind: GrenadeKind;
  throwCooldown: number;
  meleeCooldown: number;
  /** Seconds you are slowed by a shock. */
  slow: number;
  /** Seconds left of the Rush ability, mirrored from the match. */
  rush: number;
  health: number;
  shield: number;
  /** Ammo, reload and trigger timing, run by the same rules as every other player. */
  weapon: WeaponState;
  /** Seconds since the last damage. */
  sinceHurt: number;
  boosts: Record<BoostKind, number>;
  /** Seconds left wearing the Overlord helmet. */
  overlord: number;
  pickups: Pickup[];
  destructibles: DestructibleState[];
  ammoStationCooldown: number;
  drops: number;
}

export type PracticeEvent =
  | { type: 'pickup'; kind: ItemKind; position: Vec3 }
  | { type: 'broken'; id: string; position: Vec3 }
  /** You swung at a chest your tool cannot open. */
  | { type: 'locked'; id: string; lock: CrateLock }
  | { type: 'explosion'; id: string; position: Vec3 }
  | { type: 'restocked' }
  | { type: 'eliminated' };

export function createPracticeState(map: MapDefinition): PracticeState {
  return {
    health: R.maxHealth,
    shield: 0,
    weapon: createWeaponState(),
    sinceHurt: 0,
    grenades: [],
    smokes: [],
    thrown: 0,
    carried: 0,
    carriedKind: 'frag',
    throwCooldown: 0,
    meleeCooldown: 0,
    slow: 0,
    rush: 0,
    boosts: { speed: 0, jump: 0, damage: 0, armor: 0 },
    overlord: 0,
    pickups: map.items.map((i) => ({ id: i.id, kind: i.kind, position: { ...i.position }, cooldown: 0, life: Infinity })),
    destructibles: map.destructibles.map((spec) => ({ spec, health: healthOf(spec), cooldown: 0 })),
    ammoStationCooldown: 0,
    drops: 0,
  };
}

const healthOf = (d: Destructible) => ({ crate: R.crateHealth, barrel: R.barrelHealth, chest: R.chestHealth })[d.kind];

export function destructibleSolid(d: Destructible): Solid {
  const half = d.size / 2;
  const { x, y, z } = d.position;
  return { kind: d.kind === 'barrel' ? 'barrel' : 'crate', min: vec3(x - half, y, z - half), max: vec3(x + half, y + d.height, z + half) };
}

/** Collision boxes of the crates and barrels still standing. */
export const destructibleSolids = (s: PracticeState) =>
  s.destructibles.filter((d) => d.cooldown <= 0).map((d) => destructibleSolid(d.spec));

/** Movement values with any active boosts applied. */
export function boostedTuning(base: MovementTuning, s: PracticeState): MovementTuning {
  const speed = s.boosts.speed > 0 ? R.speedFactor : 1;
  const jump = s.boosts.jump > 0 ? R.jumpFactor : 1;
  return {
    ...base,
    walkSpeed: base.walkSpeed * speed,
    sprintSpeed: base.sprintSpeed * speed,
    jumpVelocity: base.jumpVelocity * jump,
    doubleJumpVelocity: base.doubleJumpVelocity * jump,
  };
}

/** Applies a pickup. Returns false, leaving it in place, if it would do nothing. */
function collect(s: PracticeState, kind: ItemKind): boolean {
  switch (kind) {
    case 'health':
      if (s.health >= R.maxHealth) return false;
      s.health = Math.min(R.maxHealth, s.health + R.healthRestore);
      return true;
    case 'shield':
      if (s.shield >= R.maxShield) return false;
      s.shield = Math.min(R.maxShield, s.shield + R.shieldAmount);
      return true;
    case 'ammo':
      return resupply(s.weapon);
    case 'speed':
    case 'jump':
    case 'damage':
    case 'armor':
      // Never cut short a longer boost already running.
      s.boosts[kind] = Math.max(s.boosts[kind], R[`${kind}Duration`]);
      return true;
    case 'frag':
    case 'flash':
    case 'smoke':
      if (s.carriedKind === kind && s.carried >= GRENADE_RULES.perLife) return false;
      s.carriedKind = kind;
      s.carried = GRENADE_RULES.perLife;
      return true;
    case 'golden':
      s.overlord = R.overlordDuration;
      s.boosts.speed = Math.max(s.boosts.speed, R.overlordDuration);
      s.boosts.damage = Math.max(s.boosts.damage, R.overlordDuration);
      return true;
    default:
      return true;
  }
}

/** Fills every magazine. */
export function damagePlayer(s: PracticeState, amount: number): PracticeEvent[] {
  let left = s.boosts.armor > 0 ? amount * R.armorFactor : amount;
  const absorbed = Math.min(s.shield, left);
  s.shield -= absorbed;
  left -= absorbed;
  s.health = Math.max(0, s.health - left);
  if (amount > 0) s.sinceHurt = 0;
  return s.health <= 0 && left > 0 ? [{ type: 'eliminated' }] : [];
}

/** Restores health, ammo and boosts after an elimination. */
export function revive(s: PracticeState): void {
  s.health = R.maxHealth;
  s.shield = 0;
  s.sinceHurt = 0;
  s.weapon = createWeaponState(s.weapon.slot, s.weapon.loadout);
  s.carried = 0;
  s.throwCooldown = 0;
  s.meleeCooldown = 0;
  s.slow = 0;
  s.rush = 0;
  s.boosts = { speed: 0, jump: 0, damage: 0, armor: 0 };
  s.overlord = 0;
}

/** Advances timers, pickups and stations for a player whose feet are at `feet`. */
export function stepPractice(
  map: MapDefinition,
  s: PracticeState,
  feet: Vec3 | null,
  dt: number,
  recovery?: HealthRecovery,
): PracticeEvent[] {
  stepTimers(s, dt, recovery);
  stepItemWorld(s, feet ? [feet] : [], dt);
  return collectItems(map, s, feet, dt);
}

/** One player's own boosts, cooldowns and returning health. */
export function stepTimers(s: PracticeState, dt: number, recovery?: HealthRecovery): void {
  for (const key of Object.keys(s.boosts) as BoostKind[]) s.boosts[key] = Math.max(0, s.boosts[key] - dt);
  s.ammoStationCooldown = Math.max(0, s.ammoStationCooldown - dt);
  s.overlord = Math.max(0, s.overlord - dt);
  s.sinceHurt += dt;
  s.throwCooldown = Math.max(0, s.throwCooldown - dt);
  s.meleeCooldown = Math.max(0, s.meleeCooldown - dt);
  s.slow = Math.max(0, s.slow - dt);
  s.rush = Math.max(0, s.rush - dt);
  if (recovery && s.sinceHurt >= recovery.delay && s.health > 0) {
    s.health = Math.min(R.maxHealth, s.health + recovery.perSecond * dt);
  }
}

/** What everyone shares: broken things returning, and pickups restocking or fading. Once per tick. */
export function stepItemWorld(s: PracticeState, occupants: readonly Vec3[], dt: number): void {
  for (const d of s.destructibles) {
    if (d.cooldown <= 0) continue;
    d.cooldown -= dt;
    // Never reappear around a player.
    if (d.cooldown <= 0 && occupants.some((feet) => distance(feet, d.spec.position) < 3)) d.cooldown = 1;
    if (d.cooldown <= 0) d.health = healthOf(d.spec);
  }
  for (const p of s.pickups) {
    p.life -= dt;
    p.cooldown = Math.max(0, p.cooldown - dt);
  }
  s.pickups = s.pickups.filter((p) => p.life > 0);
}

/** Gives one player whatever they are standing on: pickups and stations. */
export function collectItems(map: MapDefinition, s: PracticeState, feet: Vec3 | null, dt: number): PracticeEvent[] {
  const events: PracticeEvent[] = [];
  const near = (p: Vec3, radius: number) =>
    feet !== null && Math.hypot(feet.x - p.x, feet.z - p.z) < radius && Math.abs(feet.y - p.y) < 1.6;
  for (const p of s.pickups) {
    if (p.cooldown > 0 || p.life <= 0 || !near(p.position, 1.5) || !collect(s, p.kind)) continue;
    events.push({ type: 'pickup', kind: p.kind, position: p.position });
    if (p.life === Infinity) p.cooldown = ITEMS[p.kind].respawn;
    else p.life = 0;
  }
  s.pickups = s.pickups.filter((p) => p.life > 0);

  for (const station of map.stations) {
    if (!near(station.position, 1.8)) continue;
    if (station.kind === 'healing') s.health = Math.min(R.maxHealth, s.health + R.healPerSecond * dt);
    if (station.kind === 'ammo' && s.ammoStationCooldown <= 0 && resupply(s.weapon)) {
      s.ammoStationCooldown = R.ammoStationCooldown;
      events.push({ type: 'restocked' });
    }
  }
  return events;
}

/** What a broken crate leaves behind. */
const DROPS: ItemKind[] = ['ammo'];

/** Damages a crate or barrel; barrels explode and can set each other off. */
function hurt(
  s: PracticeState,
  target: DestructibleState,
  amount: number,
  solids: Solid[],
  feet: Vec3,
  rng: () => number,
  events: PracticeEvent[],
  /** The swing of a tool, which is the only thing that damages a chest. */
  tool?: ToolId,
): void {
  if (target.cooldown > 0) return;
  const { spec } = target;
  // Bullets and blasts bounce off a chest.
  if (spec.kind === 'chest' && !(tool && LOCKS[spec.lock!].tools.includes(tool))) {
    if (tool) events.push({ type: 'locked', id: spec.id, lock: spec.lock! });
    return;
  }
  target.health -= amount;
  if (target.health > 0) return;
  target.cooldown = spec.kind === 'chest' ? R.chestRespawn : R.destructibleRespawn;
  if (spec.kind === 'chest') {
    events.push({ type: 'broken', id: spec.id, position: spec.position });
    LOCKS[spec.lock!].loot.forEach((kind, i) =>
      s.pickups.push({
        id: `drop-${s.drops++}`,
        kind,
        position: vec3(spec.position.x + (i ? 0.8 : -0.8), spec.position.y, spec.position.z),
        cooldown: 0.4,
        life: R.dropLifetime,
      }),
    );
    return;
  }
  if (spec.kind === 'crate') {
    events.push({ type: 'broken', id: spec.id, position: spec.position });
    s.pickups.push({
      id: `drop-${s.drops++}`,
      kind: DROPS[Math.floor(rng() * DROPS.length)]!,
      position: { ...spec.position },
      // A short delay so the item is seen before it is collected.
      cooldown: 0.4,
      life: R.dropLifetime,
    });
    return;
  }
  events.push({ type: 'explosion', id: spec.id, position: spec.position });
  const centre = vec3(spec.position.x, spec.position.y + spec.height / 2, spec.position.z);
  const strength = (to: Vec3) =>
    hasLineOfSight(solids, centre, to) ? R.barrelDamage * clamp(1 - distance(centre, to) / R.barrelRadius, 0, 1) : 0;
  const hit = strength(vec3(feet.x, feet.y + 0.9, feet.z));
  if (hit > 0) events.push(...damagePlayer(s, hit));
  for (const other of s.destructibles) {
    const blast = strength(vec3(other.spec.position.x, other.spec.position.y + other.spec.height / 2, other.spec.position.z));
    if (other !== target && blast > 0) hurt(s, other, blast, solids, feet, rng, events);
  }
}

/** Current half-angle of the shot cone, radians. `unsteady` means airborne or running. */
export function practiceSpread(s: PracticeState, aiming: boolean, unsteady: boolean): number {
  const w = currentWeapon(s.weapon);
  const base = aiming ? w.spreadAds + s.weapon.bloom * 0.4 : w.spreadHip + s.weapon.bloom;
  return base + (unsteady ? w.movementSpread : 0);
}

/** Where one pellet ended up. A target is a crate or barrel. */
export interface ShotPellet {
  end: Vec3;
  /** Surface normal at the impact; zero when nothing was struck. */
  normal: Vec3;
  struck: 'nothing' | 'world' | 'target' | 'player';
}

export interface Shot {
  pellets: ShotPellet[];
  /** Damage per opponent hit. The caller applies it. */
  hits: { victimId: string; damage: number; crit: boolean }[];
  /** Damage done to crates and barrels. */
  targetDamage: number;
  events: PracticeEvent[];
}

/**
 * Resolves one trigger pull of the player's current weapon. Call only when `stepWeapon` says it
 * fired. `dir` must be unit length.
 */
export function fireShot(
  s: PracticeState,
  solids: Solid[],
  eye: Vec3,
  dir: Vec3,
  feet: Vec3,
  rng: () => number,
  spread = 0,
  opponents: HitTarget[] = [],
  aiming = false,
): Shot {
  const w = currentWeapon(s.weapon);
  // Aiming down the sight can add damage (the Eagle's marksman bonus).
  const aimed = aiming ? (w.adsDamage ?? 1) : 1;
  s.weapon.bloom = Math.min(w.bloomMax, s.weapon.bloom + w.bloomPerShot);
  const boost = s.boosts.damage > 0 ? R.damageFactor : 1;
  const pellets: ShotPellet[] = [];
  const victims = new Map<string, { damage: number; crit: boolean }>();
  const targets = new Map<DestructibleState, number>();
  // A shot is not stopped by the platform the shooter or the target is standing on: that is their footing, not cover.
  const standsOn = (solid: Solid, p: Vec3) =>
    solid.kind !== 'ground' && Math.abs(solid.max.y - p.y) < 0.2 && p.x >= solid.min.x - 0.5 && p.x <= solid.max.x + 0.5 && p.z >= solid.min.z - 0.5 && p.z <= solid.max.z + 0.5;
  const world = solids.filter((solid) => !standsOn(solid, feet) && !opponents.some((o) => standsOn(solid, o.position)));
  for (let i = 0; i < w.pellets; i++) {
    const direction = spreadDirection(dir, spread, rng);
    const wall = raycastWorld(world, eye, direction, w.range);
    let reach: number = wall?.distance ?? w.range;
    let normal = wall?.normal ?? vec3();
    let target: DestructibleState | null = null;
    for (const d of s.destructibles) {
      if (d.cooldown > 0) continue;
      const hit = raycastSolid(eye, direction, destructibleSolid(d.spec), reach);
      if (hit) {
        reach = hit.distance;
        normal = hit.normal;
        target = d;
      }
    }
    let victim: HitTarget | null = null;
    for (const opponent of opponents) {
      const hit = raycastHelmet(eye, direction, opponent, reach);
      if (hit) {
        reach = hit.distance;
        normal = hit.normal;
        victim = opponent;
        target = null;
      }
    }
    const end = vec3(eye.x + direction.x * reach, eye.y + direction.y * reach, eye.z + direction.z * reach);
    const dealt = w.damage * damageFalloff(w, reach) * boost * aimed;
    if (victim) {
      const crit = isCrit(victim, end);
      const total = victims.get(victim.id) ?? { damage: 0, crit: false };
      total.damage += crit && w.category === "sniper" ? SNIPER_ONE_SHOT : dealt * (crit ? w.critMultiplier : 1);
      total.crit ||= crit;
      victims.set(victim.id, total);
    } else if (target && target.spec.kind !== 'chest') targets.set(target, (targets.get(target) ?? 0) + dealt);
    pellets.push({ end, normal, struck: victim ? 'player' : target && target.spec.kind !== 'chest' ? 'target' : target || wall ? 'world' : 'nothing' });
  }
  const events: PracticeEvent[] = [];
  let targetDamage = 0;
  for (const [target, damage] of targets) {
    targetDamage += Math.round(damage);
    hurt(s, target, damage, solids, feet, rng, events);
  }
  const hits = [...victims].map(([victimId, hit]) => ({ victimId, damage: Math.round(hit.damage), crit: hit.crit }));
  return { pellets, hits, targetDamage, events };
}

export interface Swing {
  /** The opponent struck, if any. The caller applies the damage. */
  victimId: string | null;
  events: PracticeEvent[];
}

/**
 * One swing of your tool: it strikes the nearest opponent in reach and in front, or else a crate
 * or barrel. Returns null if you are not ready to swing. `dir` must be unit length.
 */
export function swingMelee(s: PracticeState, solids: Solid[], eye: Vec3, dir: Vec3, feet: Vec3, rng: () => number, opponents: HitTarget[] = [], tool: ToolId = 'wrench'): Swing | null {
  if (s.meleeCooldown > 0) return null;
  s.meleeCooldown = MELEE.cooldown;
  s.weapon.equip = Math.max(s.weapon.equip, MELEE.recover);
  const victim = meleeReach(solids, eye, dir, opponents, chestOf);
  const events: PracticeEvent[] = [];
  if (!victim) {
    const target = meleeReach(
      solids,
      eye,
      dir,
      s.destructibles.filter((d) => d.cooldown <= 0),
      (d) => vec3(d.spec.position.x, d.spec.position.y + d.spec.height / 2, d.spec.position.z),
    );
    if (target) hurt(s, target, MELEE.damage, solids, feet, rng, events, tool);
  }
  return { victimId: victim?.id ?? null, events };
}

/** Damage a grenade does to the crates and barrels around it. */
export function blastDestructibles(s: PracticeState, solids: Solid[], blast: Blast, feet: Vec3, rng: () => number): PracticeEvent[] {
  const events: PracticeEvent[] = [];
  if (blastConfig(blast.kind).damage <= 0) return events;
  for (const target of s.destructibles) {
    const { damage } = blastEffect(solids, blast, target.spec.position);
    if (damage > 0) hurt(s, target, damage, solids, feet, rng, events);
  }
  return events;
}

/** The Mend ability, for someone whose health is kept here. */
export function mend(s: PracticeState): void {
  if (s.health > 0) s.health = Math.min(R.maxHealth, s.health + ABILITY_RULES.mend);
}
