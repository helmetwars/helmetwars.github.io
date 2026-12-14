export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type WeaponId = 'ripper' | 'zipper' | 'boomstick' | 'sidekick' | 'longshot' | 'tagger' | 'stinger' | 'hauler' | 'eagle' | 'whisper' | 'thumper' | 'buzzsaw' | 'cannon' | 'rocket' | 'cluster' | 'deadeye' | 'vanguard';
export type GrenadeKind = 'frag' | 'flash' | 'smoke';
/** Launcher shots that fly in the air: the rocket and the cluster, and the bomblets a cluster splits into. */
export type ProjectileKind = 'rocket' | 'cluster' | 'bomblet';
/** Anything that goes off: a thrown grenade or a projectile. */
export type BlastKind = GrenadeKind | ProjectileKind;
export type HelmetId =
  | 'striker' | 'titan' | 'phantom' | 'volt' | 'jet'
  | 'knight' | 'astro' | 'viking' | 'samurai'
  | 'diver' | 'robot' | 'pumpkin' | 'shark' | 'dragon' | 'alien' | 'wizard' | 'gladiator' | 'bunny'
  | 'cat' | 'frog' | 'king' | 'unicorn' | 'cowboy' | 'reaper'
  | 'overlord';

/**
 * Everything a player may ask the simulation to do in one tick.
 * This is the only thing a client will send to the authoritative server:
 * no positions, damage or hit results.
 */
export interface InputCommand {
  /** -1 (left) .. 1 (right) */
  moveX: number;
  /** -1 (back) .. 1 (forward) */
  moveZ: number;
  yaw: number;
  pitch: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  fire: boolean;
  ads: boolean;
  reload: boolean;
  /** Use your helmet's ability. */
  ability?: boolean;
  /** Helmet Heist: spend the top helmet of your stack on its ability, once. */
  burn?: boolean;
  /** Swing your melee tool. */
  melee?: boolean;
  /** Requested weapon slot, or -1 to keep the current one. */
  slot: number;
}

export function emptyInput(yaw = 0): InputCommand {
  return {
    moveX: 0,
    moveZ: 0,
    yaw,
    pitch: 0,
    jump: false,
    sprint: false,
    crouch: false,
    fire: false,
    ads: false,
    reload: false,
    slot: -1,
  };
}
