import { isNameAllowed } from '@helmet-wars/shared';
import { VIEW_IDS, type ViewId } from '../player/views';
import { TOUCH } from './touch';
import { LOW_PRESET, isLowEnd } from './perf';
import { DIFFICULTIES, HEALTH_MODES, MODES, HELMET_IDS, LOADOUT, cleanLoadout, isMapId, isSwapAbility, type AbilityId, type MapId, type DifficultyId, type HealthMode, type ModeId, type HelmetId, type MovementOverrides, type WeaponId } from '@helmet-wars/shared';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  /** Radians of turn per pixel of mouse movement, x1000. */
  sensitivity: number;
  fov: number;
  helmet: HelmetId;
  /** A Season 2 ability used instead of the helmet's own; empty for its own. */
  ability: AbilityId | '';
  /** The side you like in team modes. */
  team: 'auto' | 'blue' | 'red';
  /** Last chosen match setup. */
  mode: ModeId;
  map: MapId;
  difficulty: DifficultyId;
  /** Opponents in free-for-all. */
  bots: number;
  /** Mouse speed while aiming, relative to the zoomed rate. */
  adsSensitivity: number;
  quality: Quality;
  cameraShake: boolean;
  /** First person, or one of the views from behind. */
  view: ViewId;
  reduceMotion: boolean;
  /** The small bar with frames per second, ping and your name. */
  showFps: boolean;
  /** Size of the in-match screen, 0.8 to 1.2. */
  hudScale: number;
  /** How long an offline match runs: 1, 3, 5, 10 or 15 minutes. */
  matchMinutes: number;
  /** Take a dropped helmet by walking over it (on), or only by pressing interact over it (off). */
  autoPickHelmets: boolean;
  /** Dead players drop their helmet for others to take. Off: no helmet drops at all. */
  helmetDrops: boolean;
  /** Set when your name was changed for breaking the rules, until you dismiss the notice. */
  nameChanged?: boolean;
  /** Show a replay of whoever eliminated you before the respawn screen. */
  replays: boolean;
  /** Your key for each action, changed in Settings → Controls. Missing actions use the defaults. */
  keys: Partial<Record<string, string[]>>;
  /** Show an on-screen emote button in matches, as well as the emote key. */
  emoteButton: boolean;
  /** One weapon per slot. */
  loadout: WeaponId[];
  /** Shown on your profile. */
  name: string;
  /** Equipped paint per helmet, and on the weapons. Empty means the original. */
  skins: Partial<Record<HelmetId, string>>;
  wrap: string;
  /** Equipped skin per gun, and the emote on key B. */
  weaponSkins: Partial<Record<WeaponId, string>>;
  emote: string;
  /** Equipped melee tool, bullet trail and elimination effect. */
  tool: string;
  tracer: string;
  finisher: string;
  health: HealthMode;
  /** Sound levels, 0 to 1. */
  volume: { master: number; music: number; effects: number };
  /** 1 is standard. */
  brightness: number;
  shadows: boolean;
  glow: boolean;
  /** Ambient occlusion. */
  extraShading: boolean;
  dusk: boolean;
  /** Practice-mode changes to movement. Empty means the standard rules. */
  movement: MovementOverrides;
}

export const DEFAULT_SETTINGS: Settings = { keys: {}, autoPickHelmets: true, helmetDrops: true, matchMinutes: 5, replays: true, emoteButton: true, sensitivity: 2.2, fov: 90, helmet: 'striker', ability: '', mode: 'ffa', map: 'scrapyard', difficulty: 'normal', bots: 5, adsSensitivity: 1, quality: 'high', cameraShake: true, view: 'first', reduceMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, showFps: false, hudScale: 1, loadout: [...LOADOUT], name: 'Player', skins: {}, wrap: '', weaponSkins: {}, emote: 'emote:nod', team: 'auto', tool: 'tool:wrench', tracer: 'tracer:default', finisher: 'finisher:default', health: 'recover', volume: { master: 0.8, music: 0.35, effects: 0.8 }, brightness: 1, shadows: true, glow: false, extraShading: false, dusk: false, movement: {} };

const KEY = 'helmet-wars.settings';
const LOW_END_KEY = 'helmet-wars.low-end-checked';

export function loadSettings(): Settings {
  try {
    // Phones start on lighter graphics; anything you choose yourself is kept.
    const start: Settings = TOUCH ? { ...DEFAULT_SETTINGS, quality: 'medium', shadows: false, glow: false } : DEFAULT_SETTINGS;
    const saved = { ...start, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
    // Slow computers and Chromebooks start on Low, once; after that the player's own choice stands.
    if (!localStorage.getItem(LOW_END_KEY)) {
      localStorage.setItem(LOW_END_KEY, '1');
      if (isLowEnd({ cores: navigator.hardwareConcurrency, memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory, agent: navigator.userAgent })) {
        Object.assign(saved, LOW_PRESET);
        saveSettings(saved as Settings);
      }
    }
    if (!HELMET_IDS.includes(saved.helmet)) saved.helmet = DEFAULT_SETTINGS.helmet;
    saved.loadout = cleanLoadout(saved.loadout);
    if (!isSwapAbility(saved.ability)) saved.ability = '';
    if (!Object.hasOwn(MODES, saved.mode)) saved.mode = DEFAULT_SETTINGS.mode;
    if (!VIEW_IDS.includes(saved.view)) saved.view = DEFAULT_SETTINGS.view;
    if (!isMapId(saved.map)) saved.map = DEFAULT_SETTINGS.map;
    if (!Object.hasOwn(DIFFICULTIES, saved.difficulty)) saved.difficulty = DEFAULT_SETTINGS.difficulty;
    if (!['low', 'medium', 'high'].includes(saved.quality)) saved.quality = DEFAULT_SETTINGS.quality;
    if (typeof saved.name !== 'string' || !saved.name.trim()) saved.name = DEFAULT_SETTINGS.name;
    saved.name = saved.name.slice(0, 32);
    // A name that breaks the rules becomes Player N, and the menu says why.
    if (!isNameAllowed(saved.name)) {
      saved.name = `Player ${1 + Math.floor(Math.random() * 999)}`;
      saved.nameChanged = true;
    }
    if (![1, 3, 5, 10, 15].includes(Number(saved.matchMinutes))) saved.matchMinutes = DEFAULT_SETTINGS.matchMinutes;
    if (!['auto', 'blue', 'red'].includes(saved.team)) saved.team = 'auto';
    if (typeof saved.skins !== 'object' || !saved.skins) saved.skins = {};
    if (typeof saved.weaponSkins !== 'object' || !saved.weaponSkins) saved.weaponSkins = {};
    if (typeof saved.emote !== 'string') saved.emote = DEFAULT_SETTINGS.emote;
    for (const key of ['tool', 'tracer', 'finisher'] as const) if (typeof saved[key] !== 'string') saved[key] = DEFAULT_SETTINGS[key];
    if (!Object.hasOwn(HEALTH_MODES, saved.health)) saved.health = DEFAULT_SETTINGS.health;
    saved.volume = { ...DEFAULT_SETTINGS.volume, ...saved.volume };
    return saved;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable (private mode); settings then last for the session only.
  }
}
