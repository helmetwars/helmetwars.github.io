import { Controller, connectedPad, rumble } from '../movement/gamepad';
import { lockMouse } from './mouse';
import {
  GRENADES,
  GRENADE_RULES,
  HEALTH_MODES,
  HEIST,
  stackValue,
  warlordOf,
  ITEMS,
  ITEM_RULES,
  MOVEMENT,
  MAPS,
  type MapDefinition,
  type MapId,
  type PracticeState,
  LOCKS,
  type ToolId,
  TICK_DT,
  WEAPONS,
  blastConfig,
  blastDestructibles,
  blastEffect,
  createMoveState,
  createPracticeState,
  createRng,
  createWeaponState,
  currentWeapon,
  damagePlayer,
  destructibleSolids,
  emptyInput,
  eyeHeight,
  findZipRide,
  fireShot,
  hitsToKill,
  horizontalSpeed,
  lerp,
  lookDirection,
  practiceSpread,
  raycastWorld,
  raycastHelmet,
  revive,
  stepGrenades,
  Skirmish,
  YOU,
  type MatchEvent,
  type ModeId,
  stepPractice,
  stepWeapon,
  fireProjectile,
  throwGrenade,
  wrapAngle,
  tuneMovement,
  HELMETS,
  reloadOf,
  magazineOf,
  EVOLUTION,
  vec3,
  type Activity,
  type Blast,
  type BoostKind,
  type HelmetId,
  type ItemKind,
  type MoveState,
  type PracticeEvent,
  type Solid,
  type WeaponId,
  type EmoteId,
  cosmetic,
  type ZipRide,
  stepBody,
  abilityOf,
  mend,
  ABILITIES,
  ABILITY_RULES,
  type AbilityId,
  type GrenadeKind,
  type InputCommand,
  stepTimers,
  swingMelee,
  ladderAt,
  type Shot,
} from '@helmet-wars/shared';
import * as THREE from 'three';
import { EXPOSURE, addEnvironment, type Environment } from '../maps/environment';
import { buildScrapyardScene, type SceneArt } from '../maps/scrapyardScene';
import { TOUCH } from './touch';
import { Tutorial, type Deed, type LessonState } from './tutorial';
import { DEFAULT_BINDINGS, PlayerInput, type Action } from '../movement/input';
import { PracticeView } from '../items/practiceView';
import { loadHelmet, loadKit } from '../player/helmet';
import type { RemoteMatch } from '../networking/remoteMatch';
import { EMOTE_SECONDS } from '../player/emotes';
import { VIEWS, nextView, type ViewId } from '../player/views';
import { MenuHero, type HeroPlace } from '../player/menuHero';
import { Opponents } from '../player/opponents';
import { PlayerModel } from '../player/playerModel';
import { HelmetPortrait } from '../player/portrait';
import { SCOPES, ScopeAim } from '../weapons/scope';
import { Viewmodel } from '../weapons/viewmodel';
import { createGlow } from './postprocessing';
import { sound } from '../audio/sound';
import { ModeView } from '../items/modeView';
import { AirdropView } from '../items/airdropView';
import { sideName } from './teams';
import { Memory, REPLAY_EVERY, type Moment } from './replay';
import type { Settings } from './settings';

export interface HudState {
  /** Your emote while it plays: shown over your portrait, in whatever view you are in. */
  emote: { id: EmoteId; line: string; seq: number } | null;
  /** The tutorial's current step, while one is running. */
  lesson: LessonState | null;
  /** Evolution of the weapon in hand; empty before the first. */
  evolved: string;
  /** What the mode asks of you right now, and the boss's remaining health from 0 to 1. */
  goal: { text: string; boss?: { name: string; share: number }; heist?: HeistHud } | null;
  speed: number;
  stance: 'Standing' | 'Crouched' | 'Sliding' | 'Airborne' | 'Zipline';
  health: number;
  shield: number;
  maxHealth: number;
  maxShield: number;
  ammo: number;
  /** Spare rounds for the weapon in hand. */
  reserve: number;
  magazine: number;
  reloading: boolean;
  weapons: { name: string; hits: number; ammo: number; reserve: number; magazine: number; active: boolean }[];
  grenade: { kind: GrenadeKind; name: string; count: number };
  /** Null in free practice. */
  battle: BattleState | null;
  weapon: WeaponId;
  /** Set while looking through a scope. */
  scope: ScopeState | null;
  boosts: { kind: BoostKind; seconds: number }[];
  /** Latest pickup or event, or empty. */
  message: string;
  airJumps: number;
  position: [number, number, number];
  fps: number;
  drawCalls: number;
  triangles: number;
  view: 'Art' | 'Greybox';
  overview: boolean;
  thirdPerson: boolean;
  ability: { id: AbilityId; name: string; wait: number; ready: number; active: string };
  /** Seconds until the decoy can be used again; 0 when ready or not offline. */
  decoy: number;
  /** The guns you can take from the airdrop box you are standing at, or null when there is no choice. */
  airdrop: WeaponId[] | null;
  /** Tool brawl: no guns to show. */
  toolsOnly: boolean;
  /** Your display name. */
  name: string;
  helmet: HelmetId;
  map: MapState;
  /** What pressing E would do right now, if anything. */
  prompt: string;
}

/** What the on-screen map draws. Positions are metres on the ground plane. */
export interface MapState {
  id: MapId;
  x: number;
  z: number;
  yaw: number;
  /** Pickups that can be collected right now. */
  pickups: { x: number; z: number; kind: ItemKind }[];
  /** Players wearing the Overlord helmet. Only you until multiplayer exists. */
  holders: { name: string; x: number; z: number; seconds: number }[];
  /** Places everyone is shown, such as the open compactor. */
  rings: { x: number; z: number; color: string }[];
}

/** What Helmet Heist shows about you and the compactor. */
export interface HeistHud {
  carried: number;
  value: number;
  banked: number;
  /** 0 to 1 while standing on the compactor. */
  banking: number;
  warlord: string | null;
  to: { bearing: number; metres: number } | null;
}

export interface BattleState {
  mode: ModeId;
  seconds: number;
  scoreLimit: number;
  teams: [number, number] | null;
  /** Your side, in a team mode. */
  team: number | null;
  /** Best first. */
  players: { name: string; helmet: HelmetId; kills: number; score: number; deaths: number; you: boolean; ally: boolean }[];
  /** Latest eliminations, newest last. */
  feed: FeedEntry[];
}

export interface FeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: WeaponId | null;
  /** Done with a tool rather than a gun. */
  melee: boolean;
  yours: boolean;
}

/** Who got you, for the elimination screen. */
/** Your elimination of someone, for the banner. */
export interface Kill {
  name: string;
  weapon: string;
  /** Eliminations this life, and how many in quick succession. */
  streak: number;
  multi: number;
}

export interface Downed {
  map?: MapId;
  /** Seconds of replay to show before the screen, and who it follows. */
  replay?: number;
  /** The mode hands out weapons, so there is nothing to choose. */
  fixed?: boolean;
  /** There is another side to join. */
  teams?: boolean;
  by: string;
  /** Their helmet; yours if you did it to yourself. */
  helmet: HelmetId;
}

/** How a match went, for the results screen and your career. */
/** Something tried on the menu helmet. */
export interface Look {
  helmet?: HelmetId;
  skin?: string;
  wrap?: string;
  weapon?: WeaponId;
  weaponSkin?: string;
  tool?: string;
  emote?: EmoteId;
}

export interface MatchResult {
  map: MapId;
  mode: ModeId;
  won: boolean;
  /** False if you left before the end. */
  finished: boolean;
  kills: number;
  deaths: number;
  /** Damage you dealt to others and took, over the match. */
  dealt: number;
  taken: number;
  /** Seconds the match has run. */
  seconds: number;
  shots: number;
  hits: number;
  bestStreak: number;
  weaponKills: Partial<Record<WeaponId, number>>;
  scores: { name: string; helmet: HelmetId; kills: number; deaths: number; dealt: number; taken: number; you: boolean }[];
  winner: string;
}

/** Everything built for one map. */
interface World {
  group: THREE.Group;
  environment: Environment;
  items: PracticeView;
  art: SceneArt | null;
  /** Resolves with the models that could not be loaded. */
  ready: Promise<string[]>;
}

export interface ScopeState {
  kind: 'sniper' | 'marksman';
  /** Magnification, for the readout. */
  zoom: number;
  zooms: number;
  /** Metres to whatever is under the crosshair, or null beyond range. */
  range: number | null;
  breath: number;
  steadying: boolean;
  /** Share of the bolt cycle still to go after a shot. */
  chambering: number;
}

export interface ShotFeedback {
  /** Damage dealt to a crate or barrel. */
  damage: number;
  destroyed: boolean;
  /** A critical hit on a player. */
  crit?: boolean;
}

/** Seconds on the loadout screen before you may drop back in. */
export const REDEPLOY_DELAY = 3;
/** The shortest time between drawn frames on Low: 30 a second. */
const LOW_FRAME_MS = 1000 / 30;
const YOU_REPLAY = 'replay:you';
/** Damage above which a hit cracks as well as hurts. */
const BIG_HIT = 25;
/** The share of your health below which the heartbeat and red edges come on. */
const LOW_HEALTH = 0.25;
const HEARTBEAT_SECONDS = 0.85;
const critHit = (events: readonly MatchEvent[]) => events.some((e) => e.type === 'damage' && e.victimId !== YOU && e.crit);

/**
 * Offline practice on Scrapyard: one local player running the shared simulation. Online matches
 * need the multiplayer server, which does not exist yet.
 */
export class Game {
  readonly input: PlayerInput;
  onHud: (hud: HudState) => void = () => {};
  onToggleDusk: () => void = () => {};
  onHit: (hit: ShotFeedback) => void = () => {};
  /** Something done in practice that counts toward quests and coins. */
  onActivity: (activity: Activity) => void = () => {};
  /** You were eliminated; the caller shows the respawn screen and then calls `redeploy`. */
  onDown: (down: Downed) => void = () => {};
  /** You changed the camera view with its key. */
  onView: (view: ViewId) => void = () => {};
  /** `angle` is where the attacker is, clockwise from straight ahead, in radians. */
  /** Every hit on you. The angle points at whoever hit you; null when no one in view did (self-damage). */
  onHurt: (angle: number | null, amount: number) => void = () => {};
  /** A match finished, or you left one. */
  onResult: (result: MatchResult) => void = () => {};

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(90, 1, 0.15, 450);
  private readonly overviewCamera = new THREE.OrthographicCamera(-44, 44, 44, -44, 1, 400);
  private readonly marker = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2, 12), new THREE.MeshBasicMaterial({ color: '#ff2fa0' }));
  /** The map being shown and played, with everything built for it. */
  private map: MapDefinition;
  private current: World;
  private wanted: MapId;
  /** Maps already built, kept so going back to one is instant. */
  private readonly worlds = new Map<MapId, World>();
  private readonly glow: ReturnType<typeof createGlow>;
  private zip: ZipRide | null = null;
  private zipJumpHeld = false;
  private readonly practice: PracticeState;
  private readonly rng = createRng(Date.now() >>> 0);
  private readonly gun = new Viewmodel();
  private readonly portrait = new HelmetPortrait();
  private readonly body = new PlayerModel();
  /** Practice has no match to count your ability down, so it is counted here. */
  private practiceWait = 0;
  /** Seconds left of an emote; the view steps back so you can see it. */
  private emoting = 0;
  /** Set by the on-screen emote button, which does what the emote key does. */
  private emoteRequest = false;
  private said: HudState['emote'] = null;
  /** Camera kick still waiting to drift back, radians. */
  private recoil = 0;
  private crosshair = -1;
  private readonly beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.34, 40, 16, 1, true).translate(0, 22, 0),
    new THREE.MeshBasicMaterial({ color: '#ffb51a', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  private worn = '';
  /** Behind the home screen: the camera circles the yard and your helmet floats in front. */
  private menu = true;
  private orbit = 0.5;
  readonly hero = new MenuHero();
  private heroShown = true;
  private scoped = false;
  private readonly sight = new ScopeAim();
  /** Set while eliminated, with what did it. */
  private down = '';
  private downClock = 0;
  private readonly controller = new Controller();
  /** The controller's Start button. */
  onPadPause: () => void = () => {};
  private fallen = 0;
  private beat = 0;
  private message = '';
  private readonly opponents = new Opponents();
  private battle: Skirmish | RemoteMatch | null = null;
  /** The lesson, while one is running. */
  private tutorial: Tutorial | null = null;
  private lookedAt = 0;
  /** Set when the match is running on the online server. */
  private online: RemoteMatch | null = null;
  private mode: ModeId = 'ffa';
  private feed: (FeedEntry & { age: number })[] = [];
  private feedCount = 0;
  private tally = { shots: 0, hits: 0, bestStreak: 0, weaponKills: {} as Partial<Record<WeaponId, number>> };
  private reported = false;
  /** The world stands still while the pause menu is open. */
  paused = false;
  /** A cosmetic being looked at in the shop or locker. */
  private preview: Look | null = null;
  private messageTime = 0;
  private readonly resizer: ResizeObserver;
  private readonly abort = new AbortController();

  private move!: MoveState;
  private previous = new THREE.Vector3();
  private eye: number = MOVEMENT.standEye;
  private spawnIndex = 0;
  private useArt = true;
  private overview = false;
  private accumulator = 0;
  private last = 0;
  private frames = 0;
  private hudClock = 0;
  private fpsClock = 0;
  private fps = 0;
  private disposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private settings: Settings,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // The map is static, so its shadow map only needs rendering when something changes.
    this.renderer.shadowMap.autoUpdate = false;

    this.wanted = settings.map;
    this.map = MAPS[settings.map];
    this.practice = createPracticeState(this.map);
    this.current = this.world(settings.map);
    this.current.group.visible = true;
    // Passes accumulate, so the HUD counts the whole frame.
    this.renderer.info.autoReset = false;
    this.glow = createGlow(this.renderer, this.scene, this.camera);

    this.camera.rotation.order = 'YXZ';
    this.overviewCamera.position.set(0, 100, 0);
    this.overviewCamera.up.set(0, 0, -1);
    this.overviewCamera.lookAt(0, 0, 0);
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.beacon.visible = false;
    this.scene.add(this.marker, this.body.root, this.beacon, this.opponents.group);

    this.input = new PlayerInput(canvas, () => this.settings.sensitivity);
    this.begin(false);
    this.applySettings(settings);

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();

    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.input.enabled || e.repeat) return;
        if (e.code === 'KeyG') this.toggleGreybox();
        if (e.code === 'KeyO') this.overview = !this.overview;
        if (e.code === 'KeyT') {
          const view = nextView(this.settings.view);
          this.settings = { ...this.settings, view };
          this.onView(view);
          this.say(`View: ${VIEWS[view].name}`);
        }
        if (e.code === 'KeyL') this.onToggleDusk();
        if (e.code === 'KeyP' && !this.battle) this.respawn(this.spawnIndex + 1);
        if (e.code === 'KeyN') this.tutorial?.skip();
      },
      { signal: this.abort.signal },
    );
  }

  private get items(): PracticeView {
    return this.current.items;
  }

  private get environment(): Environment {
    return this.current.environment;
  }

  /** A map's sky, scenery and items, built the first time it is asked for. */
  private world(id: MapId): World {
    let world = this.worlds.get(id);
    if (!world) {
      const group = new THREE.Group();
      group.visible = false;
      this.scene.add(group);
      const items = new PracticeView(MAPS[id]);
      const made: World = { group, environment: addEnvironment(this.scene, MAPS[id], 'day', group), items, art: null, ready: Promise.resolve([]) };
      made.ready = Promise.all([buildScrapyardScene(MAPS[id]), items.load()]).then(([art]) => {
        made.art = art;
        group.add(art.art, art.greybox, items.group);
        return art.missing;
      });
      // A failed load may be tried again.
      made.ready.catch(() => this.worlds.delete(id));
      this.worlds.set(id, (world = made));
    }
    return world;
  }

  /** Builds a map ahead of time. */
  async preload(id: MapId): Promise<void> {
    await this.world(id).ready.catch((error) => console.warn('Could not load the map:', error));
  }

  /** Moves everything to another map. Resolves once it is on screen. */
  async useMap(id: MapId): Promise<void> {
    this.wanted = id;
    const next = this.world(id);
    await next.ready;
    // Another map may have been chosen while this one was loading.
    if (this.disposed || this.wanted !== id || next === this.current) return;
    this.current.group.visible = false;
    this.current = next;
    this.map = MAPS[id];
    next.group.visible = true;
    this.begin(false);
    this.showArt();
    this.environment.sun.castShadow = this.settings.shadows;
    this.light();
  }

  private showArt(): void {
    const art = this.current.art;
    if (!art) return;
    this.useArt = art.missing.length === 0;
    art.art.visible = this.useArt;
    art.greybox.visible = !this.useArt;
    this.renderer.shadowMap.needsUpdate = true;
  }

  async start(): Promise<string[]> {
    const [missing] = await Promise.all([
      this.current.ready,
      // Both kits you can need straight away, so swapping never stutters.
      loadKit('overlord').catch((error) => console.warn('Could not load the Overlord helmet:', error)),
      this.wear(this.settings.helmet, this.settings.loadout[0]!),
      Promise.all([loadHelmet('astro'), loadHelmet('phantom')]).then(([a, b]) => this.hero.setFriends(a, b), () => {}),
    ]);
    if (this.disposed) return [];
    this.scene.add(this.modes.group, this.airdrop.group);
    this.showArt();
    this.light();
    // On Low, draw at most 30 frames a second: slow computers and Chromebooks keep up, and the game
    // still runs at the same speed because the simulation catches up on the next frame.
    let drawnAt = -Infinity;
    this.renderer.setAnimationLoop((time) => {
      if (this.settings.quality === 'low' && time - drawnAt < LOW_FRAME_MS - 2) return;
      drawnAt = time;
      this.frame(time);
    });
    return missing;
  }

  /** Shows a helmet and weapon on you, with your equipped paint: in game, portrait and menu. */
  private async wear(id: HelmetId, weapon: WeaponId): Promise<void> {
    const look = this.menu ? this.preview : null;
    const helmet = look?.helmet ?? id;
    const held = look?.weapon ?? weapon;
    const skin = look?.skin ?? this.settings.skins[helmet] ?? '';
    const wrap = look?.wrap ?? this.settings.wrap;
    // A previewed weapon skin takes the place of the one worn on that gun.
    const weaponSkins = look?.weaponSkin ? { ...this.settings.weaponSkins, [held]: look.weaponSkin } : look?.wrap ? {} : this.settings.weaponSkins;
    const tool = look?.tool ?? this.settings.tool;
    const wanted = `${helmet}:${held}:${skin}:${wrap}:${JSON.stringify(weaponSkins)}:${tool}`;
    if (this.worn === wanted) return;
    this.worn = wanted;
    try {
      const kit = await loadKit(helmet, skin, wrap, weaponSkins, tool);
      if (this.worn !== wanted) return;
      this.body.setKit(kit, held);
      this.gun.setGun(kit.guns[held], held);
      this.gun.setTool(kit.tool);
      this.portrait.setHelmet(kit.helmet.clone());
      this.hero.setKit(kit, held);
    } catch (error) {
      console.warn(`Could not load the ${helmet} helmet:`, error);
      this.worn = '';
    }
  }

  /** Shows something on the menu helmet without equipping it. */
  setPreview(preview: Look | null): void {
    this.preview = preview;
    this.hero.emote = preview?.emote;
  }

  /** Where the floating helmet sits on this page, or none. */
  placeHero(place: HeroPlace | null): void {
    this.heroShown = !!place;
    if (place) this.hero.place = place;
  }

  /** Seeing yourself from behind, as chosen with T. */
  private get outside(): boolean {
    return this.settings.view !== 'first';
  }

  /** Switches between the menu backdrop and playing. */
  showMenu(menu: boolean): void {
    const changed = menu !== this.menu;
    this.menu = menu;
    if (changed) {
      this.setPixelRatio(this.settings.quality);
      this.light();
    }
  }

  /** Draws at the quality's resolution. The menu is only a backdrop, so it is drawn smaller to keep at least 30 frames a second. */
  private setPixelRatio(quality: 'low' | 'medium' | 'high'): void {
    const base = { low: 0.6, medium: 1, high: Math.min(window.devicePixelRatio, 1.25) }[quality];
    this.renderer.setPixelRatio(this.menu ? Math.min(base, 0.75) : base);
  }

  /** The home screen is always in daylight; practice follows the setting. */
  private light(): void {
    this.environment.setMood(this.settings.dusk && !this.menu ? 'dusk' : 'day');
    this.environment.reflections(this.renderer);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Starts the yard afresh: against bots with the saved match setup, or alone to practice. */
  begin(match: boolean): void {
    Object.assign(this.practice, createPracticeState(this.map));
    this.practice.weapon = createWeaponState(0, this.settings.loadout);
    this.opponents.clear();
    this.feed = [];
    this.memory.clear();
    this.replay = null;
    this.tally = { shots: 0, hits: 0, bestStreak: 0, weaponKills: {} };
    this.reported = false;
    this.down = '';
    this.paused = false;
    const { difficulty, helmet, health, bots, name } = this.settings;
    this.mode = this.settings.mode;
    this.online = null;
    this.tutorial = null;
    this.battle = match
      ? new Skirmish(this.map, this.practice, {
          mode: this.mode, difficulty, helmet, ability: this.settings.ability, health, bots, name, seed: Date.now() >>> 0, loadout: this.settings.loadout,
          minutes: this.settings.matchMinutes,
          helmetDrops: this.settings.helmetDrops,
          team: { auto: undefined, blue: 0, red: 1 }[this.settings.team],
        })
      : null;
    if (this.battle) this.arrive(this.battle.you.move.position, this.battle.you.yaw);
    else this.respawn(0);
  }

  /** Starts practice with a lesson on top. */
  beginTutorial(): void {
    this.begin(false);
    this.tutorial = new Tutorial(TOUCH);
    this.lookedAt = this.input.yaw;
  }

  /** Counts something you did towards the lesson. */
  private did(deed: Deed, amount = 1): void {
    if (!this.tutorial?.note(deed, amount)) return;
    sound.objective(true);
    this.onHud(this.hud());
  }

  /** Joins a match running on the server. */
  beginOnline(remote: RemoteMatch): void {
    this.begin(false);
    this.online = this.battle = remote;
    this.mode = remote.mode;
    Object.assign(this.practice, createPracticeState(this.map));
    this.practice.weapon = createWeaponState(0, this.settings.loadout);
    const { move, yaw } = remote.start;
    this.arrive(move.position, yaw);
    this.move = move;
  }

  /** Back on your feet, carrying whatever is now chosen. */
  redeploy(): void {
    if (this.online) {
      // The server brings you back; you stand up when it says so.
      this.online.deploy(this.settings.loadout, this.settings.helmet, this.settings.tool, this.settings.ability);
      return;
    }
    revive(this.practice);
    this.practice.weapon = createWeaponState(0, this.settings.loadout);
    this.down = '';
    if (this.battle) {
      const battle = this.battle as Skirmish;
      battle.you.chosen = [...this.settings.loadout];
      battle.you.helmet = battle.you.home = this.settings.helmet;
      battle.you.swap = this.settings.ability || undefined;
      this.battle.match.deploy(YOU);
      battle.arm();
      this.arrive(this.battle.you.move.position, this.battle.you.yaw);
    } else {
      this.practice.grenades = [];
      this.respawn(this.spawnIndex + 1);
    }
  }

  private arrive(position: { x: number; y: number; z: number }, yaw: number): void {
    this.zip = null;
    this.move = createMoveState(vec3(position.x, position.y, position.z));
    this.previous.copy(this.move.position);
    this.input.yaw = yaw;
    this.input.pitch = 0;
    this.recoil = 0;
  }

  /** Whether there is another side you can fairly move to. */
  get canSwitchTeam(): boolean {
    return !!this.battle && this.battle.match.canSwitch(this.battle.you.id);
  }

  /** The player followed while you are down. */
  private watched = '';
  onKill: (kill: Kill) => void = () => {};
  private readonly memory = new Memory();
  private replay: { killer: string; frames: Moment[]; clock: number } | null = null;
  /** Game time, and when you last eliminated someone. */
  private clock = 0;
  private lastKill = -99;
  private multi = 0;
  private readonly modes = new ModeView();
  private readonly airdrop = new AirdropView();
  private airdropShown = false;
  /** Distance walked since the last footstep, yours and everyone else's. */
  private stride = 0;
  private readonly walked = new Map<string, { x: number; z: number; far: number }>();

  /** Follows the next living player while you are down, or stops. Returns their name. */
  watch(on: boolean): string | null {
    const others = on ? [...(this.battle?.match.players.values() ?? [])].filter((p) => !p.external && p.alive) : [];
    if (!others.length) {
      this.watched = '';
      return null;
    }
    const next = others[(others.findIndex((p) => p.id === this.watched) + 1) % others.length]!;
    this.watched = next.id;
    return next.name;
  }

  /** Changes sides. Online the server decides; the new spawn arrives from it. */
  switchTeam(): void {
    if (this.online) return this.online.switchTeam();
    const battle = this.battle as Skirmish | null;
    if (!battle || !battle.switchTeam()) return;
    this.down = '';
    this.arrive(battle.you.move.position, battle.you.yaw);
    this.say(`You joined the ${sideName(battle.you.team!)} team`);
  }

  /** Hands in the result of the current match once: at its end, or as you leave. */
  report(finished: boolean): void {
    if (!this.battle || this.reported) return;
    const { you, match } = this.battle;
    if (!finished && you.kills + you.deaths === 0) return;
    this.reported = true;
    const standings = match.standings();
    const leader = standings.reduce((best, p) => (match.score(p) > match.score(best) ? p : best), standings[0]!);
    const won = finished && (you.team === null ? leader === you : leader.team === you.team);
    this.onResult({
      map: this.map.id as MapId,
      mode: this.mode,
      won,
      finished,
      kills: you.kills,
      deaths: you.deaths,
      dealt: you.damageDealt,
      taken: you.damageTaken,
      seconds: Math.round(match.config.durationSeconds - match.timeLeft),
      ...this.tally,
      scores: standings.map((p) => ({ name: p.name, helmet: p.helmet, kills: p.kills, deaths: p.deaths, dealt: p.damageDealt, taken: p.damageTaken, you: p.external })),
      winner: won ? 'Victory' : you.team === null ? `${leader.name} wins` : 'Defeat',
    });
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    this.input.setBindings({ ...DEFAULT_BINDINGS, ...(settings.keys as Partial<Record<Action, string[]>>) });
    sound.set(settings.volume);
    // On the menus, the backdrop follows the map you choose.
    if (this.menu && !this.battle && settings.map !== this.wanted) this.useMap(settings.map).catch((error) => console.warn('Could not load the map:', error));
    this.renderer.toneMappingExposure = EXPOSURE * settings.brightness;
    this.setPixelRatio(settings.quality);
    this.renderer.shadowMap.enabled = settings.shadows;
    this.environment.sun.castShadow = settings.shadows;
    this.gun.shake = settings.cameraShake && !settings.reduceMotion;
    this.hero.still = settings.reduceMotion;
    this.resize();
    this.light();
  }

  respawn(index: number): void {
    this.spawnIndex = index % this.map.spawns.length;
    const spawn = this.map.spawns[this.spawnIndex]!;
    this.zip = null;
    this.move = createMoveState(spawn.position);
    this.previous.copy(spawn.position);
    this.input.yaw = spawn.yaw;
    this.input.pitch = 0;
    this.recoil = 0;
  }

  private toggleGreybox(): void {
    const art = this.current.art;
    if (!art) return;
    this.useArt = !this.useArt;
    art.art.visible = this.useArt;
    art.greybox.visible = !this.useArt;
    this.renderer.shadowMap.needsUpdate = true;
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.glow.resize(w, h);
    const aspect = w / h;
    this.gun.resize(aspect);
    this.camera.aspect = aspect;
    this.overviewCamera.left = -44 * Math.max(1, aspect);
    this.overviewCamera.right = 44 * Math.max(1, aspect);
    this.overviewCamera.top = 44 * Math.max(1, 1 / aspect);
    this.overviewCamera.bottom = -44 * Math.max(1, 1 / aspect);
    this.overviewCamera.updateProjectionMatrix();
  }

  private tick(): void {
    if (this.battle?.match.ended) return;
    if (this.battle) this.opponents.remember(this.battle.match);
    this.previous.copy(this.move.position);
    const interact = this.input.pressed('interact') && !this.down;
    // Decoy: a grey copy of you that draws fire for a few seconds (offline).
    // Reading steps of the lesson: time passing counts as reading.
    if (this.tutorial) this.did('read', TICK_DT);
    if (this.input.pressed('decoy') && this.battle && !this.down && !this.menu && !this.online && (this.battle as Skirmish).decoy()) this.did('decoy');
    if (this.battle) {
      // Dead helmets: picked up on contact, or only when you press interact over them.
      this.battle.you.autoPick = this.settings.autoPickHelmets;
      this.battle.you.wantsPickup = interact;
    }
    if (this.battle && !this.online) (this.battle as Skirmish).pickupAirdrop = interact;
    const toss = this.input.pressed('grenade');
    if (toss && !this.down) this.did('grenade');
    const abilityPressed = this.input.pressed('ability');
    const burnPressed = this.input.pressed('burn');
    const swingPressed = this.input.pressed('melee');
    const brawl = this.battle?.match.config.rules === 'tools';
    const wantsEmote = this.input.pressed('emote') || this.emoteRequest;
    this.emoteRequest = false;
    if (wantsEmote && !this.down && this.emoting <= 0) {
      this.did('emote');
      const worn = cosmetic(this.settings.emote);
      if (worn?.emote) {
        this.body.perform(worn.emote, worn.name);
        this.portrait.perform(worn.emote);
        this.said = { id: worn.emote, line: worn.name, seq: (this.said?.seq ?? 0) + 1 };
        this.emoting = EMOTE_SECONDS;
        sound.click();
        this.online?.emote(worn.id);
      }
    }
    this.emoting -= TICK_DT;
    // While eliminated or in a menu nothing you press reaches the game.
    const input = this.input.enabled ? this.input.sample() : emptyInput(this.input.yaw);
    this.practiceWait = Math.max(0, this.practiceWait - TICK_DT);
    // Online the server counts it down; this keeps the dial moving between its updates.
    if (this.online) this.online.you.abilityWait = Math.max(0, this.online.you.abilityWait - TICK_DT);
    // Helmet Heist: spend the top stacked helmet on its ability.
    let impulse: AbilityId | null = null;
    const top = this.battle?.you.stack.at(-1);
    if (burnPressed && !this.down && top) {
      input.burn = true;
      impulse = HELMETS[top.helmet].ability;
      // Offline it happens now; online the server does it, and this only predicts the movement.
      if (!this.online) {
        const burned = (this.battle as Skirmish).burn();
        if (burned) this.react([burned.event]);
      }
      this.say(`Burned the ${HELMETS[top.helmet].name} helmet: ${ABILITIES[impulse].name}`);
    }
    if (abilityPressed && !this.down && !impulse) {
      this.useAbility(input);
      this.did('ability');
    }
    if (!this.down) {
      const body = { move: this.move, zip: this.zip, zipJumpHeld: this.zipJumpHeld };
      const tuning = tuneMovement(this.battle ? {} : this.settings.movement);
      if (impulse) input.ability = true;
      const moved = stepBody(this.map, body, this.practice, input, interact, TICK_DT, tuning, impulse ?? this.ability());
      ({ move: this.move, zip: this.zip, zipJumpHeld: this.zipJumpHeld } = body);
      if (moved.rode) this.onActivity('rides');
      if (moved.move?.launched) {
        this.items.burst(this.move.position, '#24cedd', 1.6);
        sound.launch();
      }
      if (moved.move?.jumped || moved.move?.doubleJumped) sound.jump();
      if (this.tutorial) {
        this.did('look', Math.abs(wrapAngle(this.input.yaw - this.lookedAt)));
        this.lookedAt = this.input.yaw;
        if (input.moveX || input.moveZ) this.did('move', horizontalSpeed(this.move) * TICK_DT);
        if (moved.move?.jumped || moved.move?.doubleJumped) this.did('jump');
        if (this.move.sliding) this.did('slide');
        if (this.input.aiming) this.did('aim', TICK_DT);
        if (moved.move?.launched) this.did('pad');
      }
      if ((moved.move?.landed ?? 0) > 6) sound.land();
      // A footfall every couple of metres.
      if (this.move.grounded && !this.move.sliding) this.stride += horizontalSpeed(this.move) * TICK_DT;
      if (this.stride > 2.3) {
        this.stride = 0;
        if (!this.move.crouched) sound.step();
      }
    }
    if (this.move.position.y < -10 && !this.online) this.respawn(this.spawnIndex);

    // Online, the server keeps your health and items; only the timers run here between its updates.
    if (this.online) stepTimers(this.practice, TICK_DT);
    else {
      const recovery = HEALTH_MODES[this.settings.health].recovery;
      this.handle(stepPractice(this.map, this.practice, this.down ? null : this.move.position, TICK_DT, recovery), 'an exploding barrel');
    }
    this.messageTime = Math.max(0, this.messageTime - TICK_DT);
    const scroll = this.input.takeScroll();
    const sighted = SCOPES[currentWeapon(this.practice.weapon).id];
    if (this.scoped && sighted) {
      // The wheel zooms while you look through the scope.
      if (scroll) this.sight.zoom = Math.max(0, Math.min(sighted.zooms.length - 1, this.sight.zoom - scroll));
      const unsteady = !this.move.grounded ? 4 : 1 + Math.min(1, horizontalSpeed(this.move) / MOVEMENT.walkSpeed) * 2.5 - (this.move.crouched ? 0.5 : 0);
      // Crouch to hold your breath.
      this.sight.step(sighted, input.crouch, unsteady, TICK_DT);
    } else {
      this.sight.rest(TICK_DT);
      if (input.slot < 0 && scroll) input.slot = (this.practice.weapon.slot + scroll + this.practice.weapon.loadout.length) % this.practice.weapon.loadout.length;
    }
    // In a brawl the fire button swings too.
    const strike = (swingPressed || (!!brawl && input.fire)) && !this.down && this.practice.meleeCooldown <= 0;
    if (strike) this.strike();
    const weapon = stepWeapon(this.practice.weapon, this.down ? emptyInput(input.yaw) : input, TICK_DT);
    if (weapon.fired && !this.down && !brawl) this.fire(this.map.solids, input.ads);
    if (weapon.switched || weapon.reloadStarted) this.onHud(this.hud());
    if (weapon.switched) sound.switch();
    if (weapon.dry && !this.down) sound.dry();
    if (weapon.fired && !this.down) rumble('fire');
    if (weapon.fired && !this.down) this.did('shoot');
    if (weapon.reloadStarted) this.did('reload');
    if (weapon.switched) this.did('switch');
    if (weapon.reloadStarted) sound.reload(reloadOf(this.practice.weapon));
    if (toss && !this.online) this.toss();
    if (this.online && !this.down) {
      const aim = this.aimDirection();
      this.online.send(
        { ...input, ability: input.ability && !input.burn, aimYaw: Math.atan2(-aim.x, -aim.z), aimPitch: Math.asin(Math.max(-1, Math.min(1, aim.y))), interact, toss, melee: strike },
        this.move.position,
      );
    }
    this.soundscape();
    this.clock += TICK_DT;
    if (this.battle && !this.down) this.memory.record(() => this.moment());
    for (const entry of this.feed) entry.age += TICK_DT;
    this.feed = this.feed.filter((entry) => entry.age < 6);
    if (this.online) this.listen(this.online);
    else if (this.battle) {
      // The match flies the grenades, so that they hurt everyone alike.
      const events = (this.battle as Skirmish).step(this.move, this.input.yaw, TICK_DT);
      // Choosing an airdrop gun: free the mouse so the cards can be clicked.
      const picking = (this.battle as Skirmish).airdropPicking;
      if (picking && !this.airdropShown) document.pointerLockElement && document.exitPointerLock();
      this.airdropShown = picking;
      // An airdrop gun goes into your primary slot.
      const drop = (this.battle as Skirmish).airdropGun;
      if (drop) {
        this.did('airdrop');
        (this.battle as Skirmish).airdropGun = null;
        this.practice.weapon = createWeaponState(0, [drop, this.settings.loadout[1]!]);
        this.say(`Airdrop: ${WEAPONS[drop].name}`);
      }
      for (const blast of events.blasts) this.showBlast(blast);
      if (events.push && !this.down) this.shove(events.push);
      this.handle(events.practice.filter((e) => e.type !== 'eliminated'), 'an exploding barrel');
      // Health hit zero here: the elimination was dropped above, so go down now, or you sit at 0 HP alive.
      if (events.practice.some((e) => e.type === 'eliminated') && !this.down) this.fall({ by: 'an exploding barrel', helmet: this.settings.helmet });
      this.react(events.match);
    } else this.explode([...this.map.solids, ...destructibleSolids(this.practice)]);
    if (!input.fire && this.recoil > 0) {
      const back = Math.min(this.recoil, ITEM_RULES.recoilRecoveryRate * TICK_DT);
      this.recoil -= back;
      this.input.pitch -= back;
    }
  }

  /** Online: takes in what the server says happened. */
  private listen(online: RemoteMatch): void {
    const body = { move: this.move, zip: this.zip, zipJumpHeld: this.zipJumpHeld };
    const news = online.sync(body, this.practice);
    ({ move: this.move, zip: this.zip, zipJumpHeld: this.zipJumpHeld } = body);
    if (news.spawned) {
      this.down = '';
      revive(this.practice);
      this.practice.weapon = createWeaponState(0, this.settings.loadout);
      this.arrive(news.spawned.position, news.spawned.yaw);
    }
    for (const blast of news.blasts) this.showBlast(blast);
    if (news.push && !this.down) this.shove(news.push);
    this.handle(news.practice.filter((e) => e.type !== 'eliminated'), 'an exploding barrel', true);
    this.react(news.match);
  }

  /** Where you are aiming, scope sway included. */
  private aimDirection() {
    const look = lookDirection(this.input.yaw + this.sight.yaw, this.input.pitch + this.sight.pitch);
    if (!this.outside || this.down) return look;
    // From behind, the crosshair sits on the camera's line: aim your eyes at whatever is under it.
    const camera = this.camera.position;
    const eye = this.eyes();
    const range = currentWeapon(this.practice.weapon).range;
    // Start level with your head, so nothing behind you counts.
    const skip = camera.distanceTo(new THREE.Vector3().copy(eye));
    const from = vec3(camera.x + look.x * skip, camera.y + look.y * skip, camera.z + look.z * skip);
    let reach = raycastWorld([...this.map.solids, ...destructibleSolids(this.practice)], from, look, range)?.distance ?? range;
    for (const target of this.battle?.targets() ?? []) {
      const hit = raycastHelmet(from, look, target, reach);
      if (hit) reach = hit.distance;
    }
    const to = new THREE.Vector3(from.x + look.x * reach - eye.x, from.y + look.y * reach - eye.y, from.z + look.z * reach - eye.z).normalize();
    return vec3(to.x, to.y, to.z);
  }

  private eyes() {
    const feet = this.move.position;
    return vec3(feet.x, feet.y + eyeHeight(this.move), feet.z);
  }

  private toss(): void {
    const s = this.practice;
    if (this.down || s.throwCooldown > 0) return;
    if (s.carried <= 0) {
      this.say('No grenades: pick up a frag, flash or smoke crate on the map');
      return;
    }
    s.carried--;
    s.throwCooldown = GRENADE_RULES.cooldown;
    throwGrenade(s, s.carriedKind, 'you', this.eyes(), lookDirection(this.input.yaw, this.input.pitch));
    this.onHud(this.hud());
  }

  /** The ability of the helmet you went into this match with. */
  private ability(): AbilityId {
    return abilityOf(this.battle?.you ?? { helmet: this.settings.helmet, swap: this.settings.ability || undefined });
  }

  private abilityWait(): number {
    return this.battle ? this.battle.you.abilityWait : this.practiceWait;
  }

  /** Marks this tick's input as using your ability, if it is ready. */
  private useAbility(input: InputCommand): void {
    if (this.abilityWait() > 0) return;
    const ability = this.ability();
    input.ability = true;
    if (this.online) {
      // Predicted; the server applies it and confirms.
      this.online.you.abilityWait = ABILITIES[ability].cooldown;
    } else if (this.battle) {
      const used = (this.battle as Skirmish).ability();
      if (used) this.react([used]);
    } else {
      this.practiceWait = ABILITIES[ability].cooldown;
      if (ability === 'mend') mend(this.practice);
      if (ability === 'rush') this.practice.rush = ABILITY_RULES.rushSeconds;
    }
    // With a match running the event itself makes the noise.
    if (!this.battle || this.online) sound.ability(ability);
    this.say(ABILITIES[ability].name);
  }

  /** Swings your tool. Offline it is settled here; online the server decides what it hit. */
  private strike(): void {
    const state = this.online ? { ...this.practice, pickups: [], destructibles: this.practice.destructibles.map((d) => ({ ...d })) } : this.practice;
    const swing = swingMelee(state, this.map.solids, this.eyes(), this.aimDirection(), this.move.position, this.rng, this.battle?.targets(), this.toolShape());
    if (!swing) return;
    this.practice.meleeCooldown = state.meleeCooldown;
    this.gun.swing();
    this.body.swing();
    this.did('swing');
    sound.swing();
    if (this.online) {
      this.handle(swing.events.filter((e) => e.type === 'locked'), '');
      return;
    }
    this.handle(swing.events, 'an exploding barrel');
    if (!swing.victimId) return;
    const outcome = (this.battle as Skirmish).strike(swing.victimId);
    const dealt = outcome.reduce((sum, e) => sum + (e.type === 'damage' && e.victimId !== YOU ? e.amount : 0), 0);
    if (dealt > 0) this.onHit({ damage: dealt, crit: critHit(outcome), destroyed: outcome.some((e) => e.type === 'eliminated' && e.attackerId === YOU) });
    this.react(outcome);
  }

  /** The two colors someone's bullet trail or elimination effect is drawn in. */
  private colorsOf(id: string | null, kind: 'tracer' | 'finisher'): [string, string] {
    const chosen = id === YOU ? this.settings[kind] : this.battle?.looks.get(id ?? '')?.[kind];
    return cosmetic(chosen || `${kind}:default`)?.colors ?? cosmetic(`${kind}:default`)!.colors!;
  }

  private moment(): Moment['at'] {
    const at: Moment['at'] = new Map();
    for (const p of this.battle!.match.players.values()) {
      if (p.external || !p.alive) continue;
      at.set(p.id, { ...p.move.position, yaw: p.yaw, pitch: p.pitch });
    }
    at.set(YOU_REPLAY, { ...this.move.position, yaw: this.input.yaw, pitch: this.input.pitch });
    return at;
  }

  /** Puts the weapons chosen in settings in your hands now, offline. */
  applyLoadout(): void {
    if (this.online) return;
    this.practice.weapon = createWeaponState(0, this.settings.loadout);
    if (this.battle) this.battle.you.chosen = [...this.settings.loadout];
  }

  /** The on-screen emote button: same as pressing the emote key. */
  requestEmote(): void {
    this.emoteRequest = true;
  }

  /** Ends the replay early. */
  skipReplay(): void {
    this.replay = null;
  }

  /** Others' footsteps, and where your ears are. */
  private soundscape(): void {
    sound.hear(this.eyes(), this.input.yaw);
    for (const p of this.battle?.match.players.values() ?? []) {
      if (p.external || !p.alive || p.cloak > 0) continue;
      const last = this.walked.get(p.id) ?? { x: p.move.position.x, z: p.move.position.z, far: 0 };
      const moved = Math.hypot(p.move.position.x - last.x, p.move.position.z - last.z);
      // A jump of metres in one tick is a respawn, not a stride.
      last.far += moved < 1 && p.move.grounded && !p.move.crouched ? moved : 0;
      last.x = p.move.position.x;
      last.z = p.move.position.z;
      if (last.far > 2.3) {
        last.far = 0;
        sound.step(p.move.position);
      }
      this.walked.set(p.id, last);
    }
  }

  private showBlast(blast: Blast): void {
    const config = blastConfig(blast.kind);
    if (config.smoke) return;
    sound.explosion(blast.position);
    this.items.burst(blast.position, config.color, config.radius * 0.75);
    this.items.burst(blast.position, '#ffffff', config.radius * 0.3);
    this.items.debris(blast.position, config.color, 10);
  }

  private shove(push: { x: number; y: number; z: number }): void {
    this.zip = null;
    Object.assign(this.move.velocity, push);
    this.move.grounded = false;
  }

  /** Practice: flies the grenades and applies whatever goes off. */
  private explode(solids: Solid[]): void {
    const targets = (this.battle?.targets() ?? []).map((t) => ({ id: t.id, position: vec3(t.position.x, t.position.y + 0.9, t.position.z) }));
    for (const blast of stepGrenades(this.practice, solids, TICK_DT, targets)) {
      this.showBlast(blast);
      const effect = blastEffect(this.map.solids, blast, this.move.position);
      if (effect.push) this.shove(effect.push);
      if (effect.damage > 0) this.handle(damagePlayer(this.practice, effect.damage), 'your own grenade');
      this.handle(blastDestructibles(this.practice, this.map.solids, blast, this.move.position, this.rng), 'an exploding barrel');
      // Offline, the bots are in the match: a blast hurts them too.
      const match = this.battle?.match;
      if (match && !this.online) {
        const thrower = match.players.get(blast.owner);
        for (const p of [...match.players.values()]) {
          if (!p.alive || p.id === YOU) continue;
          // A teammate is not hurt by a blast.
          if (thrower && blast.owner !== p.id && match.allies(thrower, p)) continue;
          const hit = blastEffect(this.map.solids, blast, p.move.position);
          if (hit.damage > 0) this.react(match.damage(blast.owner, p.id, hit.damage));
        }
      }
    }
  }

  /** Turns what happened in the match into sights, the feed and your screens. */
  private react(events: MatchEvent[]): void {
    const battle = this.battle!;
    const match = battle.match;
    const name = (id: string | null) => (id && match.players.get(id)?.name) || 'The yard';
    for (const event of events) {
      if (event.type === 'swing' && event.playerId !== YOU) {
        this.opponents.swing(event.playerId);
        sound.swing(match.players.get(event.playerId)?.move.position);
      }
      if (event.type === 'emote' && event.playerId !== YOU) this.opponents.emote(event.playerId, event.emote);
      // Bots like to have a word after an elimination.
      if (event.type === 'eliminated' && !this.online && event.attackerId && event.attackerId !== event.victimId && match.players.get(event.attackerId)?.isBot && this.rng() < 0.35) {
        const lines = ['emote:nod', 'emote:laugh', 'emote:wiggle', 'emote:slam', 'emote:dance', 'emote:bounce', 'emote:victory', 'emote:salute', 'emote:bow', 'emote:tornado'];
        this.opponents.emote(event.attackerId, lines[Math.floor(this.rng() * lines.length)]!);
      }
      if (event.type === 'steal') {
        const gained = HELMETS[event.helmet];
        if (event.playerId === YOU && match.objective.compactor) {
          sound.steal();
          this.say(event.from === YOU ? 'Your own helmet back: it counts double' : `${gained.name} helmet on your stack`);
          this.onActivity('pickups');
        } else if (event.playerId === YOU) {
          sound.steal();
          this.say(`You stole the ${gained.name} helmet: ${ABILITIES[gained.ability].name} on X`);
          this.onActivity('pickups');
        } else if (event.from === YOU) this.say(`${name(event.playerId)} took your helmet`);
      }
      if (event.type === 'objective' && event.action === 'opened') {
        this.say('The Scrap Compactor is open: bank your stack');
        sound.objective(true);
      }
      if (event.type === 'objective' && event.action === 'banked') {
        this.say(event.playerId === YOU ? 'Stack banked' : `${name(event.playerId)} banked a stack`);
        sound.objective(event.playerId === YOU);
      }
      if (event.type === 'evolve' && event.playerId === YOU) {
        sound.evolve();
        this.say(`Weapon ${EVOLUTION[event.tier]!.name.toLowerCase()}: bigger magazine, faster reload`);
      }
      if (event.type === 'objective') {
        const good = battle.you.team === null ? event.playerId === YOU : event.action === 'returned' ? event.team === battle.you.team : event.action === 'held' || event.action === 'scored' ? event.team === battle.you.team : event.team !== battle.you.team;
        sound.objective(good);
        const who = event.playerId === YOU ? 'You' : event.playerId ? name(event.playerId) : '';
        const side = event.team === battle.you.team ? 'your' : 'their';
        if (event.action === 'scored') this.say(`${who} brought the helmet home`);
        else if (event.action === 'taken') this.say(`${who} took ${side} helmet`);
        else if (event.action === 'dropped') this.say(`${side === 'your' ? 'Your' : 'Their'} helmet was dropped`);
        else if (event.action === 'returned') this.say(`${side === 'your' ? 'Your' : 'Their'} helmet is back home`);
      }
      if (event.type === 'ability') {
        const at = event.playerId === YOU ? this.move.position : match.players.get(event.playerId)?.move.position;
        // Online your own was already heard as you pressed the key.
        if (event.playerId !== YOU || !this.online) sound.ability(event.ability, event.playerId === YOU ? undefined : at);
        const color = { dash: '#ffb347', shield: '#5cc8ff', cloak: '#b48cff', shock: '#35e0ff', boost: '#ff8a5c', mend: '#5cf08a', rush: '#ffe04a', leap: '#ff6fd0' }[event.ability];
        // Nothing is drawn in your own face: seen from inside, you get the sound of it in words.
        if (at && (event.playerId !== YOU || this.outside)) {
          if (event.ability === 'shock') this.items.shockBox(at, color, ABILITY_RULES.shockRadius);
          else this.items.burst(at, color, 1.2);
          this.items.debris(at, color, event.ability === 'shock' ? 14 : 6);
        }
        // Your shock shows on the enemies it caught.
        if (event.ability === 'shock' && event.playerId === YOU) {
          for (const p of match.players.values()) if (!p.external && p.alive && p.slow > 0) this.items.burst(p.move.position, color, 1.1);
        }
      }
      // Your own shots are drawn as you fire them.
      // A rocket launcher throws no bullets, so there is nothing to trace.
      if (event.type === 'shot' && event.playerId !== YOU && !event.pellets.length) {
        this.opponents.fire(event.playerId);
        sound.shot(event.weapon, event.origin);
      } else if (event.type === 'shot' && event.playerId !== YOU) {
        const shooter = match.players.get(event.playerId)!;
        const from = new THREE.Vector3().copy(event.origin);
        const first = new THREE.Vector3().copy(event.pellets[0]!.end);
        from.addScaledVector(first.sub(from).normalize(), 1.3).y -= shooter.move.crouched ? 0.3 : 0.7;
        this.opponents.fire(event.playerId);
        this.items.flash(from);
        sound.shot(event.weapon, event.origin);
        for (const pellet of event.pellets.slice(0, 5)) {
          const end = new THREE.Vector3().copy(pellet.end);
          this.items.tracer(from, end, this.colorsOf(event.playerId, 'tracer'));
          if (pellet.normal) this.items.impact(end, new THREE.Vector3().copy(pellet.normal), false);
        }
      } else if (event.type === 'damage' && this.online && event.attackerId === YOU && event.victimId !== YOU) {
        // Online, only the server knows whether you hit.
        this.onHit({ damage: event.amount, crit: event.crit, destroyed: events.some((e) => e.type === 'eliminated' && e.victimId === event.victimId) });
      } else if (event.type === 'damage' && event.victimId === YOU) {
        sound.hurt();
        if (event.amount > BIG_HIT) sound.crack();
        // Online, the attacker is another player, so they count too: the screen flashes for every hit.
        const attacker = event.attackerId === YOU ? undefined : match.players.get(event.attackerId);
        if (attacker) {
          const dx = attacker.move.position.x - this.move.position.x;
          const dz = attacker.move.position.z - this.move.position.z;
          this.onHurt(wrapAngle(this.input.yaw - Math.atan2(-dx, -dz)), event.amount);
        } else this.onHurt(null, event.amount);
      } else if (event.type === 'eliminated') {
        const yours = event.attackerId === YOU || event.victimId === YOU;
        const killer = event.attackerId ? name(event.attackerId) : name(event.victimId);
        this.feed.push({ id: ++this.feedCount, killer, victim: name(event.victimId), weapon: event.weapon, melee: !!event.melee, yours, age: 0 });
        this.feed = this.feed.slice(-4);
        const victim = match.players.get(event.victimId)!;
        // The eliminator's chosen effect.
        const [burst, pieces] = this.colorsOf(event.attackerId, 'finisher');
        this.items.burst(victim.move.position, burst, 1.3);
        this.items.burst(victim.move.position, pieces, 0.5);
        this.items.debris(victim.move.position, pieces, 9);
        if (event.attackerId === YOU && event.victimId !== YOU) {
          const streak = Math.max(1, battle.you.streak);
          this.multi = this.clock - this.lastKill < 4 ? this.multi + 1 : 1;
          this.lastKill = this.clock;
          sound.kill(streak);
          rumble('kill');
          if (this.multi > 1 || streak === 3 || streak === 5 || streak === 8) sound.fanfare();
          this.onKill({ name: victim.name, weapon: event.weapon ? WEAPONS[event.weapon].name : event.melee ? 'Tool' : 'Blast', streak, multi: this.multi });
          if (event.weapon) this.tally.weaponKills[event.weapon] = (this.tally.weaponKills[event.weapon] ?? 0) + 1;
          this.tally.bestStreak = Math.max(this.tally.bestStreak, battle.you.streak);
        }
        if (event.victimId === YOU) {
          const attacker = event.attackerId ? match.players.get(event.attackerId) : undefined;
          this.fall(attacker ? { by: attacker.name, helmet: attacker.helmet } : { by: 'an explosion', helmet: this.settings.helmet }, attacker?.external ? undefined : attacker?.id);
        }
      } else if (event.type === 'ended') this.report(true);
    }
  }

  private fall(down: Downed, killer?: string): void {
    if (this.down) return;
    this.down = down.by;
    // Show it from over their shoulder, if we saw enough of it.
    const frames = killer && this.settings.replays ? this.memory.take().filter((m) => m.at.has(killer) && m.at.has(YOU_REPLAY)) : [];
    this.replay = frames.length > 30 ? { killer: killer!, frames, clock: 0 } : null;
    this.memory.clear();
    sound.death();
    this.watched = '';
    this.downClock = 0;
    this.zip = null;
    this.input.enabled = false;
    this.input.reset();
    this.items.debris(this.move.position, '#ffb51a', 10);
    this.onDown({ ...down, map: this.map.id as MapId, replay: this.replay ? (this.replay.frames.length * REPLAY_EVERY) / 60 : 0, fixed: ['snipers', 'tools'].includes(this.battle?.match.config.rules ?? ''), teams: this.canSwitchTeam });
  }

  private spread(aiming: boolean): number {
    const unsteady = !this.move.grounded || horizontalSpeed(this.move) > MOVEMENT.walkSpeed * 1.1;
    return practiceSpread(this.practice, aiming, unsteady);
  }

  private fire(solids: Solid[], aiming: boolean): void {
    const feet = this.move.position;
    const eye = this.eyes();
    const weapon = currentWeapon(this.practice.weapon);
    const aim = this.aimDirection();
    // Online this only draws the shot: breakables are copied so nothing here changes them.
    const state = this.online ? { ...this.practice, pickups: [], destructibles: this.practice.destructibles.map((d) => ({ ...d })) } : this.practice;
    if (WEAPONS[weapon.id].category === 'rpg') {
      // RPG: a projectile that goes off on impact. Online the server flies it and this only shows it.
      if (!this.online) fireProjectile(this.practice, weapon.id === 'cluster' ? 'cluster' : 'rocket', 'you', eye, aim);
      this.tally.shots++;
      this.gun.fire();
      this.body.fire();
      return;
    }
    const shot = fireShot(state, solids, eye, aim, feet, this.rng, this.spread(aiming), this.battle?.targets(), aiming);
    this.tally.shots++;
    if (shot.hits.length) this.tally.hits++;
    const toward = new THREE.Vector3().copy(shot.pellets[0]!.end).sub(new THREE.Vector3().copy(eye)).normalize();
    const muzzle = this.outside
      ? new THREE.Vector3().copy(eye).addScaledVector(toward, 1.35).setY(eye.y - 0.8)
      : this.gun.muzzleInWorld(this.camera);
    this.gun.fire();
    this.body.fire();
    // A shotgun blast only needs a few of its pellets drawn.
    for (const pellet of shot.pellets.slice(0, 6)) {
      const end = new THREE.Vector3().copy(pellet.end);
      this.items.tracer(muzzle, end, this.colorsOf(YOU, 'tracer'));
      if (pellet.struck !== 'nothing') this.items.impact(end, new THREE.Vector3().copy(pellet.normal), pellet.struck !== 'world');
    }
    // Kick the view; part of it drifts back once you stop.
    const kick = weapon.recoilPitch * (aiming ? 0.65 : 1);
    this.input.pitch = Math.min(1.5, this.input.pitch + kick);
    this.input.yaw += (this.rng() - 0.5) * 2 * weapon.recoilYaw;
    this.recoil += kick * ITEM_RULES.recoilRecovery;
    sound.shot(weapon.id);
    if (!this.online) this.score(shot);
    this.onHud(this.hud());
  }

  /** Offline, your shot is settled here. */
  private score(shot: Shot): void {
    this.handle(shot.events, 'an exploding barrel');
    const outcome = (this.battle as Skirmish | null)?.applyShot(shot) ?? [];
    let dealt = 0;
    for (const e of outcome) if (e.type === 'damage' && e.victimId !== YOU) dealt += e.amount;
    if (dealt > 0) {
      this.onHit({ damage: dealt, crit: critHit(outcome), destroyed: outcome.some((e) => e.type === 'eliminated' && e.attackerId === YOU) });
    } else if (shot.targetDamage > 0) {
      this.onHit({ damage: shot.targetDamage, destroyed: shot.events.some((e) => e.type === 'broken' || e.type === 'explosion') });
    }
    if (outcome.length) this.react(outcome);
  }

  private say(text: string): void {
    this.message = text;
    this.messageTime = 2.5;
  }

  /** `cause` names what to blame if these events include your elimination. */
  private handle(events: PracticeEvent[], cause: string, shared = false): void {
    for (const event of events) {
      if (event.type === 'pickup') {
        const item = ITEMS[event.kind];
        this.say(event.kind === 'golden' ? `${item.name} captured: your location is on the map` : `${item.name}: ${item.note}`);
        this.items.burst(event.position, item.color, 0.9);
        sound.pickup();
        this.onActivity('pickups');
      } else if (event.type === 'broken') {
        this.did('break');
        this.items.debris(event.position, '#ffae1f', 12);
        if (!shared) this.onActivity('broken');
      } else if (event.type === 'explosion') {
        sound.explosion(event.position);
        this.items.burst(event.position, '#ff7a1e', 5);
        this.items.burst(event.position, '#ffe08a', 2.6);
        this.items.debris(event.position, '#d8483c', 10);
        // Online these may be someone else's doing.
        if (!shared) this.onActivity('broken');
      } else if (event.type === 'locked') {
        // Online your own screen has already said so.
        if (!shared) this.say(`${LOCKS[event.lock].name}: needs ${LOCKS[event.lock].needs}`);
      } else if (event.type === 'restocked') {
        if (!shared) this.say('Ammo station: ammo refilled');
      } else if (this.battle) {
        // Your own barrel or grenade: the match counts it.
        this.battle.you.protection = 0;
        this.react(this.battle.match.damage(null, YOU, 10000));
      } else this.fall({ by: cause, helmet: this.settings.helmet });
    }
  }

  private toolShape(): ToolId {
    return cosmetic(this.settings.tool)?.tool ?? 'wrench';
  }

  /** What a chest within reach needs of you. */
  private chestPrompt(): string {
    const at = this.move.position;
    const near = this.practice.destructibles.find(
      (d) => d.spec.kind === 'chest' && d.cooldown <= 0 && Math.hypot(d.spec.position.x - at.x, d.spec.position.z - at.z) < 3 && Math.abs(d.spec.position.y - at.y) < 1.5,
    );
    if (!near) return '';
    const lock = LOCKS[near.spec.lock!];
    return lock.tools.includes(this.toolShape()) ? `${TOUCH ? 'Tap Tool' : 'V'} to open the ${lock.name.toLowerCase()}` : `${lock.name}: needs ${lock.needs}`;
  }

  private zipInReach(): ZipRide | null {
    return findZipRide(this.map.ziplines, this.move.position, this.input.yaw, this.map.solids);
  }

  /** Third-person view from behind the right shoulder, pulled in when something is in the way. */
  private shoulderCamera(): void {
    const yaw = this.input.yaw;
    const forward = new THREE.Vector3().copy(lookDirection(yaw, this.input.pitch));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const view = VIEWS[this.settings.view];
    const head = this.camera.position.clone();
    head.y += view.up;
    // Aiming draws in closer, on the same side.
    const near = this.input.aiming;
    const offset = forward.multiplyScalar(-view.back * (near ? 0.62 : 1)).addScaledVector(right, view.side * (near ? 0.8 : 1));
    const wanted = offset.length();
    const toward = offset.normalize();
    const hit = raycastWorld(this.map.solids, head, toward, wanted + 0.3);
    this.camera.position.copy(head).addScaledVector(toward, hit ? Math.max(0.2, Math.min(wanted, hit.distance - 0.3)) : wanted);
    this.camera.position.y = Math.max(0.3, this.camera.position.y);
  }

  /** The crosshair opens up with the real spread of the next shot. */
  private drawCrosshair(): void {
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const gap = Math.round((Math.tan(this.spread(this.input.aiming)) / half) * (this.canvas.clientHeight / 2));
    if (gap === this.crosshair) return;
    this.crosshair = gap;
    this.canvas.parentElement?.style.setProperty('--spread', `${gap}px`);
  }

  private flashEl: HTMLDivElement | null = null;

  /** A flash grenade turns the screen white while you are blinded, fading as the time runs out. */
  private blindOverlay(seconds: number): void {
    if (!this.flashEl) {
      this.flashEl = document.createElement('div');
      this.flashEl.className = 'flash-overlay';
      document.body.appendChild(this.flashEl);
    }
    const opacity = seconds > 0 ? Math.min(1, seconds / 1.5) : 0;
    this.flashEl.style.opacity = String(opacity);
  }

  /** Music dips while you are down; low health muffles the world and beats like a heart. */
  private mixForHealth(dt: number): void {
    const playing = !!this.battle && !this.menu && !this.battle.match.ended;
    const low = playing && !this.down && this.practice.health <= ITEM_RULES.maxHealth * LOW_HEALTH;
    this.fallen = playing && this.down ? this.fallen + dt : 0;
    sound.duck(playing && !!this.down);
    sound.muffle(low || (this.fallen > 0 && this.fallen < 0.6));
    this.beat = low ? this.beat - dt : 0;
    if (low && this.beat <= 0) {
      sound.heartbeat();
      this.beat = HEARTBEAT_SECONDS;
    }
  }

  private frame(time: number): void {
    const dt = Math.min((time - (this.last || time)) / 1000, 0.25);
    this.last = time;
    this.controller.poll(connectedPad(), dt, this.input, () => this.onPadPause());
    this.mixForHealth(dt);
    this.blindOverlay(this.battle?.you.blind ?? 0);

    // Lobby: a placeholder menu loop. Silent while a match is live behind the menu.
    const live = !!this.battle && !this.battle.match.ended;
    sound.music(this.menu ? (live ? 'off' : 'menu') : this.battle?.match.ended ? 'off' : 'match');
    // An online match carries on while your menu is open.
    const running = !this.menu && (!this.paused || !!this.online);
    if (running) {
      this.accumulator += dt;
      while (this.accumulator >= TICK_DT) {
        this.tick();
        this.accumulator -= TICK_DT;
      }
    }
    const alpha = Math.min(1, this.accumulator / TICK_DT);
    const p = this.move.position;
    const x = lerp(this.previous.x, p.x, alpha);
    const y = lerp(this.previous.y, p.y, alpha);
    const z = lerp(this.previous.z, p.z, alpha);

    this.eye = lerp(this.eye, eyeHeight(this.move), 1 - Math.exp(-18 * dt));
    this.camera.position.set(x, y + this.eye, z);
    this.camera.rotation.set(this.input.pitch + this.sight.pitch, this.input.yaw + this.sight.yaw, 0);
    if (this.outside) this.shoulderCamera();

    const speed = horizontalSpeed(this.move);
    const step = running ? dt : 0;
    this.body.root.visible = this.outside || this.overview || !!this.down;
    this.body.setBrawl(this.battle?.match.config.rules === 'tools');
    this.body.setEffects((this.battle?.you.cloak ?? 0) > 0 && !this.down, (this.battle?.you.guard ?? 0) > 0);
    const height = this.move.crouched ? MOVEMENT.crouchHeight : MOVEMENT.standHeight;
    this.body.update(x, y, z, this.input.yaw, this.input.pitch, speed, this.move.grounded, height, step);
    if (this.battle) this.opponents.sync(this.battle.match, alpha, step, this.battle.looks, (piece, floor) => this.items.piece(piece, floor));
    this.opponents.group.visible = !this.menu;
    this.modes.group.visible = !this.menu;
    this.modes.sync(this.battle?.match ?? null, YOU, step);
    this.airdrop.sync(!this.menu && this.battle && !this.online ? (this.battle as Skirmish).airdrop?.position ?? null : null, step);
    const hand = this.practice.weapon;
    const weapon = currentWeapon(hand);
    // Reloading works the weapon's parts; drawing a new one raises it into place.
    const reload = hand.reload > 0 ? Math.max(0.001, 1 - hand.reload / reloadOf(hand)) : 0;
    const draw = hand.reload <= 0 && hand.equip > 0 ? 1 - hand.equip / weapon.equipTime / 2 : 0;
    this.gun.brawl = this.battle?.match.config.rules === 'tools';
    this.gun.update({ speed, grounded: this.move.grounded, aiming: this.input.aiming, reload, draw, yaw: this.input.yaw, pitch: this.input.pitch }, step);
    const config = SCOPES[weapon.id];
    const scoped = !!config && this.input.aiming && reload === 0 && draw === 0 && !this.down && !this.outside && !this.menu;
    if (scoped !== this.scoped) {
      this.scoped = scoped;
      // Each time you raise it, the scope starts at its widest.
      if (scoped) this.sight.zoom = 0;
      this.onHud(this.hud());
    }
    const zoomFov = scoped ? config.zooms[this.sight.zoom]! : this.input.aiming ? weapon.adsFov : this.settings.fov;
    // Turning slows in step with the magnification.
    this.input.aimScale = (scoped ? zoomFov / this.settings.fov : 0.65) * this.settings.adsSensitivity;
    const hurt = 1 - Math.min(1, this.practice.health / ITEM_RULES.maxHealth);
    // Your own pieces are seen from outside; in first person your portrait shows them.
    for (const piece of this.body.setDamage(hurt)) if (this.outside) this.items.piece(piece, y);
    this.portrait.setDamage(hurt);
    this.portrait.update(this.input.yaw, this.input.pitch, step);
    // The beam stands over whoever wears the Overlord helmet.
    const rival = this.battle && [...this.battle.match.players.values()].find((p) => !p.external && p.alive && p.overlord > 0);
    if (rival) this.beacon.position.copy(rival.move.position);
    else this.beacon.position.set(x, y, z);
    this.beacon.visible = !!rival || (this.practice.overlord > 0 && !this.down);
    void this.wear(this.practice.overlord > 0 ? 'overlord' : this.battle && !this.menu ? this.battle.you.helmet : this.settings.helmet, this.menu ? this.settings.loadout[0]! : weapon.id);
    // The setting is horizontal at 16:9, which is what players expect from shooters.
    const vertical = (2 * Math.atan(Math.tan((zoomFov * Math.PI) / 360) / (16 / 9)) * 180) / Math.PI;
    this.camera.fov = lerp(this.camera.fov, vertical, 1 - Math.exp(-16 * dt));
    if (this.down && !this.menu) {
      // Circle the spot where you fell while you choose what to bring back.
      this.downClock += dt;
      const angle = this.input.yaw + this.downClock * 0.35;
      const head = new THREE.Vector3(x, y + 1.5, z);
      const toward = new THREE.Vector3(Math.sin(angle) * 7.5, 1.4, Math.cos(angle) * 7.5);
      const wanted = toward.length();
      // Pull in rather than look from inside a wall.
      const wall = raycastWorld(this.map.solids, head, toward.normalize(), wanted);
      this.camera.position.copy(head).addScaledVector(toward, wall ? Math.max(1.2, wall.distance - 0.4) : wanted);
      this.camera.lookAt(x, y + 1.7, z);
      this.camera.fov = 58;
      const followed = this.battle?.match.players.get(this.watched);
      if (followed) {
        // Over their shoulder, pulled in short of any wall.
        const { position } = followed.move;
        const from = new THREE.Vector3(position.x, position.y + 1.9, position.z);
        const back = new THREE.Vector3(Math.sin(followed.yaw) * 4.5, 1.1, Math.cos(followed.yaw) * 4.5);
        const length = back.length();
        const wall = raycastWorld(this.map.solids, from, back.normalize(), length);
        this.camera.position.copy(from).addScaledVector(back, wall ? Math.max(0.8, wall.distance - 0.3) : length);
        this.camera.lookAt(from.x - Math.sin(followed.yaw) * 4, from.y - 0.2, from.z - Math.cos(followed.yaw) * 4);
        this.camera.fov = 66;
      }
    }
    if (this.down && this.replay && !this.menu) this.playReplay(dt);
    this.camera.updateProjectionMatrix();

    this.marker.visible = this.overview;
    this.marker.position.set(x, 30, z);
    this.marker.rotation.set(-Math.PI / 2, this.input.yaw, 0, 'YXZ');
    // Effects keep playing behind the loadout screen.
    this.items.sync(this.practice, step, this.overview && !this.menu ? undefined : this.camera.position);
    // Fog would wash out the top-down view, so push it out of range there.
    const fog = this.scene.fog as THREE.Fog;
    fog.near = this.overview ? 900 : 95;
    fog.far = this.overview ? 1000 : 260;
    if (this.menu) {
      // Standing in the yard, facing the A warehouse and the crane, drifting gently.
      if (this.hero.place.aerial) {
        // A slow circle over the whole yard.
        if (!this.settings.reduceMotion) this.orbit += dt * 0.06;
        this.camera.position.set(Math.sin(this.orbit) * 56, 31, Math.cos(this.orbit) * 56);
        this.camera.lookAt(0, 0, 0);
        this.camera.fov = 42;
        fog.near = 55;
      } else {
        if (!this.settings.reduceMotion) this.orbit += dt * 0.06;
        const sway = Math.sin(this.orbit * 2);
        this.camera.position.set(-20.5 + sway * 1.6, 3.6, 17);
        this.camera.lookAt(-12 + sway, 3.4, -24);
        this.camera.fov = 52;
      }
      this.camera.updateProjectionMatrix();
      this.body.root.visible = this.beacon.visible = this.marker.visible = false;
      fog.near = 95;
      fog.far = 260;
    }
    this.renderer.info.reset();
    const view = this.overview && !this.menu ? this.overviewCamera : this.camera;
    if (this.menu || this.settings.glow || this.settings.extraShading) {
      this.glow.setGlow(this.settings.glow);
      this.glow.render(view, this.settings.extraShading && !this.menu, this.menu, this.menu && this.heroShown && !!this.hero.place.aerial);
    } else this.renderer.render(this.scene, view);
    if (this.menu) {
      if (this.heroShown) this.hero.render(this.renderer, this.scene.environment, this.camera.aspect, dt);
    } else if (!this.down) {
      if (!this.overview && !this.outside && !this.scoped) this.gun.render(this.renderer, this.scene.environment);
      // A phone's corners belong to the thumbs.
      if (!this.overview && !TOUCH) this.portrait.render(this.renderer);
      this.drawCrosshair();
    }

    this.frames++;
    this.fpsClock += dt;
    if (this.fpsClock >= 0.25) {
      this.fps = Math.round(this.frames / this.fpsClock);
      this.frames = 0;
      this.fpsClock = 0;
    }
    // Often enough for the map arrow to move smoothly.
    this.hudClock += dt;
    if (this.hudClock >= 0.1) {
      this.hudClock = 0;
      this.onHud(this.hud());
    }
  }

  /** Poses you and your eliminator as they were, seen from over their shoulder. */
  private playReplay(dt: number): void {
    const replay = this.replay!;
    replay.clock += dt;
    const step = (replay.clock * 60) / REPLAY_EVERY;
    const i = Math.floor(step);
    if (i >= replay.frames.length - 1) {
      this.replay = null;
      return;
    }
    const blend = (id: string) => {
      const a = replay.frames[i]!.at.get(id)!;
      const b = replay.frames[i + 1]!.at.get(id) ?? a;
      const t = step - i;
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * t, pitch: lerp(a.pitch, b.pitch, t) };
    };
    const them = blend(replay.killer);
    const you = blend(YOU_REPLAY);
    this.body.root.visible = true;
    this.body.update(you.x, you.y, you.z, you.yaw, you.pitch, 0, true, MOVEMENT.standHeight, dt);
    this.opponents.pose(replay.killer, them, dt);
    const head = new THREE.Vector3(them.x, them.y + 1.9, them.z);
    const toward = new THREE.Vector3(you.x - them.x, 0, you.z - them.z).normalize();
    const back = new THREE.Vector3(-toward.x * 3.2 - toward.z * 1.1, 0.9, -toward.z * 3.2 + toward.x * 1.1);
    const length = back.length();
    const wall = raycastWorld(this.map.solids, head, back.normalize(), length);
    this.camera.position.copy(head).addScaledVector(back, wall ? Math.max(0.6, wall.distance - 0.3) : length);
    this.camera.lookAt(you.x, you.y + 1, you.z);
    this.camera.fov = 60;
  }

  /** A line telling you what the mode wants of you right now. */
  private goal(): HudState['goal'] {
    if (!this.battle) return null;
    const { match, you } = this.battle;
    const { hill, flags, boss, compactor } = match.objective;
    if (compactor) {
      const open = compactor.open > 0;
      const dx = compactor.position.x - this.move.position.x;
      const dz = compactor.position.z - this.move.position.z;
      const carried = you.stack.length;
      const warlord = warlordOf(match.players.values());
      const when = open ? `Compactor open ${Math.ceil(compactor.open)}s` : `Compactor in ${Math.ceil(compactor.next)}s`;
      return {
        text: you.banking > 0 ? 'Banking: hold still and stay unhurt' : open && carried ? `${when}: bank your stack` : carried ? when : `Take fallen helmets. ${when}`,
        heist: {
          carried,
          value: stackValue(you),
          banked: you.points,
          banking: Math.min(1, you.banking / HEIST.bankSeconds),
          warlord: warlord ? (warlord.id === you.id ? 'You are the Warlord' : `Warlord: ${warlord.name} (${warlord.stack.length})`) : null,
          // Which way the open compactor is, and how far.
          to: open ? { bearing: wrapAngle(this.input.yaw - Math.atan2(-dx, -dz)), metres: Math.round(Math.hypot(dx, dz)) } : null,
        },
      };
    }
    if (hill) {
      const mine = hill.holder === (you.team === null ? YOU : `team:${you.team}`);
      return { text: mine ? 'The circle is yours: stay in it' : hill.holder ? 'They hold the circle: take it' : 'Stand in the circle alone to score' };
    }
    if (flags && you.team !== null) {
      const own = flags.find((f) => f.team === you.team)!;
      const theirs = flags.find((f) => f.team !== you.team)!;
      if (theirs.carrier === YOU) return { text: own.carrier || own.away > 0 ? 'Get your helmet back before you can score' : 'You have their helmet: run it home' };
      return { text: own.carrier ? 'Your helmet has been taken: stop them' : theirs.carrier ? 'Your side has their helmet: protect the carrier' : 'Take their helmet and bring it to your base' };
    }
    if (boss !== undefined) {
      const them = match.players.get(boss ?? '');
      if (!them) return null;
      return { text: boss === YOU ? 'You are the boss: survive' : 'Bring the boss down before time runs out', boss: { name: them.name, share: Math.max(0, them.health / match.healthOf(them)) } };
    }
    return null;
  }

  private mapState(): MapState {
    const { x, z } = this.move.position;
    const compactor = this.battle?.match.objective.compactor;
    const warlord = compactor ? warlordOf(this.battle!.match.players.values()) : null;
    return {
      rings: [
        ...(compactor && compactor.open > 0 ? [{ x: compactor.position.x, z: compactor.position.z, color: '#4dff7a' }] : []),
        ...(warlord && warlord.id !== this.battle!.you.id ? [{ x: warlord.move.position.x, z: warlord.move.position.z, color: '#ffd447' }] : []),
      ],
      id: this.map.id as MapId,
      x,
      z,
      yaw: this.input.yaw,
      pickups: this.practice.pickups.filter((p) => p.cooldown <= 0).map((p) => ({ x: p.position.x, z: p.position.z, kind: p.kind })),
      holders: [
        ...(this.practice.overlord > 0 && !this.down ? [{ name: 'You', x, z, seconds: Math.ceil(this.practice.overlord) }] : []),
        ...[...(this.battle?.match.players.values() ?? [])]
          .filter((p) => !p.external && p.alive && p.overlord > 0)
          .map((p) => ({ name: p.name, x: p.move.position.x, z: p.move.position.z, seconds: Math.ceil(p.overlord) })),
      ],
    };
  }

  private battleState(): BattleState | null {
    if (!this.battle) return null;
    const { match, you } = this.battle;
    return {
      mode: this.mode,
      seconds: Math.ceil(match.timeLeft),
      scoreLimit: match.config.scoreLimit,
      // Your side first, then the best of the other sides.
      teams: you.team === null ? null : [match.teamScores[you.team]!, Math.max(...match.teamScores.filter((_, side) => side !== you.team))],
      team: you.team,
      players: match.standings().map((p) => ({
        name: p.name,
        helmet: p.overlord > 0 ? 'overlord' : p.helmet,
        kills: p.kills,
        score: match.score(p),
        deaths: p.deaths,
        you: p.external,
        ally: match.allies(you, p),
      })),
      feed: this.feed.map(({ age: _age, ...entry }) => entry),
    };
  }

  private scopeState(): ScopeState | null {
    const weapon = currentWeapon(this.practice.weapon);
    const config = SCOPES[weapon.id];
    if (!this.scoped || !config) return null;
    const solids = [...this.map.solids, ...destructibleSolids(this.practice)];
    const hit = raycastWorld(solids, this.eyes(), this.aimDirection(), weapon.range);
    const fov = config.zooms[this.sight.zoom]!;
    return {
      kind: weapon.id === 'longshot' ? 'sniper' : 'marksman',
      zoom: Math.round((Math.tan((this.settings.fov * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360)) * 10) / 10,
      zooms: config.zooms.length,
      range: hit ? Math.round(hit.distance) : null,
      breath: this.sight.breath,
      steadying: this.sight.steadying,
      chambering: Math.max(0, this.practice.weapon.cooldown) / weapon.fireInterval,
    };
  }

  /** Takes the airdrop box as `gun` (offline only), then gets the mouse back for the game. */
  takeAirdrop(gun: WeaponId): void {
    if (this.online || !this.battle || !(this.battle as Skirmish).takeAirdrop(gun)) return;
    lockMouse(this.canvas);
  }

  hud(): HudState {
    const m = this.move;
    const s = this.practice;
    const round = (v: number) => Math.round(v * 10) / 10;
    return {
      speed: round(horizontalSpeed(m)),
      health: Math.ceil(s.health),
      shield: Math.ceil(s.shield),
      maxHealth: ITEM_RULES.maxHealth,
      maxShield: ITEM_RULES.maxShield,
      ammo: s.weapon.ammo[s.weapon.slot]!,
      reserve: s.weapon.reserve[s.weapon.slot]!,
      magazine: magazineOf(s.weapon),
      evolved: EVOLUTION[s.weapon.tier]!.name,
      goal: this.goal(),
      lesson: this.tutorial?.state() ?? null,
      emote: this.emoting > 0 && !this.down ? this.said : null,
      reloading: s.weapon.reload > 0,
      weapons: s.weapon.loadout.map((id, slot) => ({
        name: WEAPONS[id].name,
        hits: hitsToKill(WEAPONS[id]),
        ammo: s.weapon.ammo[slot]!,
        reserve: s.weapon.reserve[slot]!,
        magazine: magazineOf(s.weapon, slot),
        active: slot === s.weapon.slot,
      })),
      grenade: { kind: s.carriedKind, name: GRENADES[s.carriedKind].name, count: s.carried },
      scope: this.scopeState(),
      battle: this.battleState(),
      weapon: currentWeapon(s.weapon).id,
      boosts: (Object.entries(s.boosts) as [BoostKind, number][])
        .filter(([, seconds]) => seconds > 0)
        .map(([kind, seconds]) => ({ kind, seconds: Math.ceil(seconds) })),
      message: this.messageTime > 0 ? this.message : '',
      stance: this.zip ? 'Zipline' : !m.grounded ? 'Airborne' : m.sliding ? 'Sliding' : m.crouched ? 'Crouched' : 'Standing',
      prompt: this.zip
        ? TOUCH ? 'Tap Let go to drop off' : 'Space to let go'
        : this.zipInReach()
          ? TOUCH ? 'Tap to ride the zipline' : 'E to ride the zipline'
          : ladderAt(this.map.ladders, m.position)
            ? TOUCH ? 'Push forward to climb · back to go down · Jump to leap off' : 'Hold W to climb · S to go down · Space to leap off'
            : this.chestPrompt(),
      airJumps: Math.max(0, tuneMovement(this.settings.movement).maxAirJumps - m.airJumpsUsed),
      position: [round(m.position.x), round(m.position.y), round(m.position.z)],
      fps: this.fps,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      view: this.useArt ? 'Art' : 'Greybox',
      overview: this.overview,
      thirdPerson: this.outside,
      ability: {
        id: this.ability(),
        name: ABILITIES[this.ability()].name,
        wait: Math.ceil(this.abilityWait()),
        ready: 1 - this.abilityWait() / ABILITIES[this.ability()].cooldown,
        // Each active effect counts down in seconds, so you can see how long it lasts.
        active: this.battle?.you.cloak ? `Cloaked ${Math.ceil(this.battle.you.cloak)}s` : this.battle?.you.guard ? `Shield ${Math.ceil(this.battle.you.guard)}` : s.rush > 0 ? `Rushing ${Math.ceil(s.rush)}s` : s.slow > 0 ? `Slowed ${Math.ceil(s.slow)}s` : '',
      },
      decoy: this.battle && !this.online ? (this.battle as Skirmish).decoyCooldown() : 0,
      airdrop: this.battle && !this.online && (this.battle as Skirmish).airdropPicking ? Skirmish.AIRDROP_GUNS : null,
      name: this.settings.name,
      toolsOnly: this.battle?.match.config.rules === 'tools',
      map: this.mapState(),
      helmet: s.overlord > 0 ? 'overlord' : (this.battle?.you.helmet ?? this.settings.helmet),
    };
  }

  dispose(): void {
    this.disposed = true;
    this.abort.abort();
    this.input.dispose();
    this.resizer.disconnect();
    this.renderer.setAnimationLoop(null);
    this.glow.dispose();
    this.scene.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.renderer.dispose();
  }
}
