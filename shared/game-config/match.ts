import type { WeaponId } from '../types';
/** A kill goal too high to reach: the match then ends when the timer runs out (unlimited kills). */
export const NO_KILL_LIMIT = 9999;

/** Most sides a team match can have. */
export const MAX_TEAMS = 7;

export interface MatchConfig {
  durationSeconds: number;
  /** How many sides a team match has, 2 to MAX_TEAMS. Absent: two. */
  teams?: number;
  /** Dead players leave their helmet on the ground. Off: nothing to take. */
  helmetDrops?: boolean;
  scoreLimit: number;
  maxHealth: number;
  respawnDelay: number;
  spawnProtection: number;
  /** Share of their damage that bots do to people. Absent: full damage. Bot against bot is unchanged. */
  botDamage?: number;
  /** How weapons are handed out. */
  rules?: ModeRules;
  /** Players below this height are eliminated. */
  killPlaneY: number;
  /** Everyone keeps the first weapon: no switching. */
  singleWeapon?: boolean;
  /** Health creeps back after a while without being hit. Absent: only eliminations heal. */
  recovery?: HealthRecovery;
}

export interface HealthRecovery {
  /** Seconds without damage before health starts to return. */
  delay: number;
  perSecond: number;
}

export type HealthMode = 'kills' | 'recover';
export const HEALTH_MODES: Record<HealthMode, { name: string; note: string; recovery?: HealthRecovery }> = {
  kills: { name: 'Eliminations only', note: 'Lost health comes back only when you eliminate someone.' },
  recover: { name: 'Recovers', note: 'Health also climbs back by itself after 5 s without being hit.', recovery: { delay: 5, perSecond: 6 } },
};

export const FREE_FOR_ALL: MatchConfig = {
  durationSeconds: 5 * 60,
  scoreLimit: NO_KILL_LIMIT,
  maxHealth: 100,
  respawnDelay: 3,
  spawnProtection: 1.5,
  killPlaneY: -10,
};

export interface BotDifficulty {
  reactionTime: number;
  turnSpeed: number;
  /** Aim error in radians when a target is first seen, and after settling. */
  aimErrorStart: number;
  aimErrorSettled: number;
  settleTime: number;
  sightRange: number;
  /** Seconds of firing, then of holding back, with automatic weapons. */
  burst: number;
  pause: number;
  /** How hard the bot dodges sideways in a fight, 0..1. */
  dodge: number;
  /** Chance per tick of a combat jump. */
  jumpiness: number;
  /** Share of aim attempts that go for the helmet's weak spot. */
  headAim: number;
  /** Goes looking for health below this. */
  retreatHealth: number;
  /** Chance per tick, in a fight, of using its helmet's ability when ready. */
  ability: number;
  /** Chance per tick of swinging its tool at someone within reach. */
  melee: number;
  /** Whether it follows an enemy who has just slipped out of sight. */
  chases: boolean;
}

export const BOT_EASY: BotDifficulty = {
  reactionTime: 1.2, turnSpeed: 2.4, aimErrorStart: 0.4, aimErrorSettled: 0.19, settleTime: 3, sightRange: 28,
  burst: 0.4, pause: 1, dodge: 0.35, jumpiness: 0.002, headAim: 0, retreatHealth: 16, melee: 0.02, ability: 0.002, chases: false,
};

export const BOT_NORMAL: BotDifficulty = {
  reactionTime: 0.95, turnSpeed: 4, aimErrorStart: 0.32, aimErrorSettled: 0.13, settleTime: 2.4, sightRange: 42,
  burst: 0.6, pause: 0.8, dodge: 0.75, jumpiness: 0.007, headAim: 0, retreatHealth: 32, melee: 0.04, ability: 0.007, chases: true,
};

export const BOT_HARD: BotDifficulty = {
  reactionTime: 0.6, turnSpeed: 6.5, aimErrorStart: 0.2, aimErrorSettled: 0.07, settleTime: 1.6, sightRange: 56,
  burst: 0.55, pause: 0.5, dodge: 1, jumpiness: 0.012, headAim: 0.1, retreatHealth: 44, melee: 0.08, ability: 0.012, chases: true,
};

/** How bots are kept beatable. */
export const BOT_FAIRNESS = {
  /** Most bots that go for one player at once. A giant boss is not protected. */
  maxOnOne: 2,
  /** A bot's first shots after spotting someone go past them: how many, and by how far in metres. */
  warnShots: 2,
  warnMiss: 1.4,
  /** Offline only: after this many deaths in a row without an elimination, bots aim this many times worse at you. */
  mercyDeaths: 3,
  mercyError: 1.6,
} as const;

export type DifficultyId = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: Record<DifficultyId, { name: string; bot: BotDifficulty; damageToPeople: number }> = {
  easy: { name: 'Easy', bot: BOT_EASY, damageToPeople: 0.5 },
  normal: { name: 'Normal', bot: BOT_NORMAL, damageToPeople: 0.6 },
  hard: { name: 'Hard', bot: BOT_HARD, damageToPeople: 0.75 },
};

/** Offline battle against bots: everyone carries all three weapons. */
export const BOT_BATTLE: MatchConfig = { ...FREE_FOR_ALL };

/** Helmet Heist. */
export const HEIST = {
  /** Seconds from the start of one compactor opening to the next, and how long it stays open. */
  every: 75,
  openSeconds: 20,
  /** The first opening comes a little sooner. */
  firstAt: 45,
  radius: 3,
  /** Seconds on the compactor without being hurt to bank your stack. */
  bankSeconds: 4,
  /** What your own helmet, taken back, is worth. */
  ownValue: 2,
  maxStack: 12,
  /** Scattered helmets ring the fallen at this distance, and lie this long. */
  scatter: 1.2,
  dropSeconds: 30,
  /** A stack this tall can make you the Warlord, marked for everyone. */
  warlordStack: 2,
  /** The compactor opens at least this far from anyone alive. */
  clearOfPlayers: 10,
  /** Bots head to bank once they carry between these many. */
  botBank: [3, 6],
  /** A bot this hurt burns a helmet if that might save it. */
  botBurnHealth: 35,
} as const;

export type ModeId = 'heist' | 'ffa' | 'teams' | 'hill' | 'capture' | 'boss' | 'snipers' | 'tools' | 'custom';

/** How a mode arms people. `standard` lets everyone choose. */
export type ModeRules = 'standard' | 'hill' | 'capture' | 'boss' | 'snipers' | 'tools' | 'heist';

export const OBJECTIVES = {
  hillRadius: 5,
  flagReach: 1.6,
  /** Seconds a dropped helmet waits before going home. */
  flagReturn: 15,
  stealReach: 1.3,
  /** Seconds a fallen helmet lies there, and the longest wait for a stolen ability. */
  stealSeconds: 15,
  stolenWait: 2,
  /** How many times a normal player's health the boss has, and per extra opponent. */
  bossHealth: 4,
  bossHealthEach: 0.8,
} as const;

export interface ModeConfig {
  name: string;
  note: string;
  /** Two sides, chosen by the game; anyone may switch. */
  teams: boolean;
  rules: ModeRules;
  /** Eliminations that win, counted by side in team modes. */
  scoreLimit: number;
}

/** The weapons a player carries under a mode's rules. */
export function modeLoadout(rules: ModeRules | undefined, chosen: readonly WeaponId[]): readonly WeaponId[] {
  if (rules === 'snipers') return ['longshot'];
  // Nothing is fired in a brawl; the pistol only fills the empty hand in menus.
  if (rules === 'tools') return ['sidekick'];
  return chosen;
}

/** Playable now against bots; online against people once the multiplayer server exists. */
export const MODES: Record<ModeId, ModeConfig> = {
  heist: { name: 'Helmet Heist', note: 'Stack stolen helmets and bank them', teams: false, rules: 'heist', scoreLimit: NO_KILL_LIMIT },
  ffa: { name: 'Free for all', note: 'Everyone for themselves', teams: false, rules: 'standard', scoreLimit: NO_KILL_LIMIT },
  teams: { name: 'Team battle', note: 'Two sides, first to 30', teams: true, rules: 'standard', scoreLimit: 30 },
  snipers: { name: 'Sharpshooters', note: 'Sniper rifles only', teams: true, rules: 'snipers', scoreLimit: NO_KILL_LIMIT },
  tools: { name: 'Tool brawl', note: 'No guns, only your tool', teams: false, rules: 'tools', scoreLimit: 15 },
  hill: { name: 'King of the Hill', note: 'Hold the circle to score', teams: false, rules: 'hill', scoreLimit: 60 },
  capture: { name: 'Capture the Helmet', note: 'Steal theirs, first to 3', teams: true, rules: 'capture', scoreLimit: 3 },
  boss: { name: 'Boss battle', note: 'All against a giant boss', teams: true, rules: 'boss', scoreLimit: 1 },
  custom: { name: 'Custom', note: 'Your own setup', teams: false, rules: 'standard', scoreLimit: NO_KILL_LIMIT },
};
