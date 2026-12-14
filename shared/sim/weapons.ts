import { LOADOUT, WEAPONS, type WeaponConfig } from '../game-config/weapons';
import type { InputCommand, WeaponId } from '../types';

export interface WeaponState {
  slot: number;
  /** The weapon in each slot. */
  loadout: readonly WeaponId[];
  /** Rounds in each slot's magazine. */
  ammo: number[];
  /** Spare rounds for each slot. Reloading draws on these. */
  reserve: number[];
  cooldown: number;
  reload: number;
  equip: number;
  bloom: number;
  prevFire: boolean;
  /** Evolution: 0, 1 or 2. Earned by eliminations in one life. */
  tier: number;
}

/** What each evolution gives: a bigger magazine (not for shotguns) and a quicker reload. Damage never changes. */
export const EVOLUTION = [
  { name: '', magazine: 1, reload: 1 },
  { name: 'Evolved', magazine: 1.25, reload: 0.82 },
  { name: 'Ascended', magazine: 1.5, reload: 0.65 },
] as const;
export const tierFor = (streak: number) => Math.min(EVOLUTION.length - 1, Math.floor(streak / 2));
export function magazineOf(w: WeaponState, slot = w.slot): number {
  const gun = WEAPONS[w.loadout[slot]!]!;
  // A shotgun holds two, however far it has come.
  return gun.category === 'shotgun' ? gun.magazine : Math.round(gun.magazine * EVOLUTION[w.tier]!.magazine);
}
/** Whether a slot has anything left to fire, loaded or spare. */
export const hasAmmo = (w: WeaponState, slot = w.slot) => w.ammo[slot]! > 0 || w.reserve[slot]! > 0;
/** Nothing left in any weapon. */
export const outOfAmmo = (w: WeaponState) => w.loadout.every((_, slot) => !hasAmmo(w, slot));

/** Fills every weapon, magazine and spares. False if they were already full. */
export function resupply(w: WeaponState): boolean {
  const full = w.loadout.map((_, slot) => magazineOf(w, slot));
  const spare = w.loadout.map((id) => WEAPONS[id].reserve);
  if (full.every((n, slot) => w.ammo[slot]! >= n && w.reserve[slot]! >= spare[slot]!)) return false;
  w.ammo = full;
  w.reserve = spare;
  w.reload = 0;
  return true;
}
export const reloadOf = (w: WeaponState) => currentWeapon(w).reloadTime * EVOLUTION[w.tier]!.reload;

/** Evolves a weapon, handing over a full magazine. True if it went up. */
export function evolve(w: WeaponState, tier: number): boolean {
  if (tier <= w.tier) return false;
  w.tier = tier;
  w.ammo[w.slot] = magazineOf(w);
  w.reload = 0;
  return true;
}

export interface WeaponEvents {
  fired: boolean;
  reloadStarted: boolean;
  reloadFinished: boolean;
  /** The trigger was pulled on a gun with nothing left anywhere. */
  dry?: boolean;
  switched: boolean;
}

export function createWeaponState(slot = 0, loadout: readonly WeaponId[] = LOADOUT): WeaponState {
  return {
    slot,
    loadout,
    ammo: loadout.map((id) => WEAPONS[id].magazine),
    reserve: loadout.map((id) => WEAPONS[id].reserve),
    cooldown: 0,
    reload: 0,
    equip: 0,
    bloom: 0,
    prevFire: false,
    tier: 0,
  };
}

export const currentWeapon = (w: WeaponState): WeaponConfig => WEAPONS[w.loadout[w.slot]!];

/** Advances ammo, timers and trigger logic. The caller resolves hits when `fired` is true. */
export function stepWeapon(w: WeaponState, input: InputCommand, dt: number): WeaponEvents {
  const events: WeaponEvents = { fired: false, reloadStarted: false, reloadFinished: false, switched: false };
  // While cooling down, keep the overshoot so fire rate isn't rounded up to whole ticks.
  // An idle weapon rests at zero, so waiting never shortens the next interval.
  w.cooldown = w.cooldown > 1e-9 ? Math.max(w.cooldown - dt, -dt) : 0;
  w.equip = Math.max(0, w.equip - dt);

  if (Number.isInteger(input.slot) && input.slot >= 0 && input.slot < w.loadout.length && input.slot !== w.slot) {
    w.slot = input.slot;
    w.equip = currentWeapon(w).equipTime;
    w.reload = 0;
    w.cooldown = 0;
    w.bloom = 0;
    events.switched = true;
  }

  const cfg = currentWeapon(w);
  w.bloom = Math.max(0, w.bloom - cfg.bloomRecovery * dt);

  if (w.reload > 0) {
    w.reload -= dt;
    if (w.reload <= 0) {
      w.reload = 0;
      const taken = Math.max(0, Math.min(magazineOf(w) - w.ammo[w.slot]!, w.reserve[w.slot]!));
      w.ammo[w.slot]! += taken;
      w.reserve[w.slot]! -= taken;
      events.reloadFinished = true;
    }
  }

  const pressed = input.fire && !w.prevFire;
  w.prevFire = input.fire;

  const empty = w.ammo[w.slot]! <= 0;
  // A fresh trigger pull gives up a reload while there is still a round to fire.
  if (pressed && w.reload > 0 && !empty && !input.reload) w.reload = 0;
  if (pressed && empty && w.reserve[w.slot]! <= 0) events.dry = true;
  const wantsReload = (input.reload && w.ammo[w.slot]! < magazineOf(w)) || (empty && w.equip <= 0);
  if (wantsReload && w.reload <= 0 && w.reserve[w.slot]! > 0) {
    w.reload = reloadOf(w);
    events.reloadStarted = true;
  }

  const trigger = cfg.automatic ? input.fire : pressed;
  if (trigger && w.cooldown <= 1e-9 && w.equip <= 0 && w.reload <= 0 && w.ammo[w.slot]! > 0) {
    w.ammo[w.slot]!--;
    w.cooldown += cfg.fireInterval;
    events.fired = true;
  }
  return events;
}
