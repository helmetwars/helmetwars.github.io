import { BOT_NAMES } from '../names';
import { HELMET_IDS } from '../game-config/helmets';
import { ITEMS, ITEM_RULES as R } from '../game-config/items';
import { GRENADES, GRENADE_RULES } from '../game-config/grenades';
import { LOADOUT_OPTIONS } from '../game-config/weapons';
import { burnHelmet, useAbility } from './abilities';
import { isSwapAbility, type AbilityId } from '../game-config/abilities';
import { BOT_BATTLE, DIFFICULTIES, HEALTH_MODES, MODES, type DifficultyId, type HealthMode, type MatchConfig, type ModeId, BOT_FAIRNESS } from '../game-config/match';
import { emptyInput, type HelmetId, type Vec3, type WeaponId } from '../types';
import { BotController } from './bots';
import { botLook, type Look } from './looks';
import type { HitTarget } from './combat';
import type { BotGoal } from './match';
import { createWeaponState, currentWeapon, evolve, resupply, tierFor } from './weapons';
import { clamp, createRng, distance, vec3 } from './math';
import { blastEffect, lobGrenade, stepGrenades, type Blast } from './grenades';
import { blastDestructibles, damagePlayer, mend, revive, destructibleSolids, type PracticeEvent, type PracticeState, type Shot } from './items';
import { eyeHeight, playerHeight, type MoveState } from './movement';
import { Match, type MatchEvent, type PlayerState } from './match';
import { hasLineOfSight, type MapDefinition } from './world';

export const YOU = 'you';

const NAMES = BOT_NAMES;

/**
 * The local player against bots. The player keeps their own movement, blaster and items; the match
 * runs the bots and decides damage, eliminations, score and spawns for everyone.
 */
export class Skirmish {
  readonly match: Match;
  readonly you: PlayerState;
  private readonly bots: BotController[];
  /** Decoys you have put out: they wander for a few seconds, cannot shoot, and fall to one hit. */
  private readonly decoys: { id: string; left: number; turn: number }[] = [];
  /** An airdrop box: lands every minute at a spot; walk to it and press interact for one of three strong guns. */
  airdrop: { position: Vec3; wait: number } | null = null;
  private airdropClock = 60;
  /** Your deaths in a row without an elimination, and the counts last looked at. */
  private dryRun = { deaths: 0, lastDeaths: 0, lastKills: 0 };
  /** The gun the last airdrop gave you, once you take it. */
  airdropGun: WeaponId | null = null;
  static readonly AIRDROP_GUNS: WeaponId[] = ['eagle', 'thumper', 'longshot'];
  /** Set while you hold interact this tick: opens the airdrop choice if you are standing at it. */
  pickupAirdrop = false;
  /** True while you are at the box and can choose one of the airdrop guns. */
  airdropPicking = false;

  /** Takes the box as `gun`, one of the airdrop guns. False if there is no open choice or the gun is not on offer. */
  takeAirdrop(gun: WeaponId): boolean {
    if (!this.airdrop || !this.airdropPicking || !Skirmish.AIRDROP_GUNS.includes(gun)) return false;
    this.airdropGun = gun;
    this.airdrop = null;
    this.airdropPicking = false;
    this.pickupAirdrop = false;
    return true;
  }
  private decoyWait = 0;
  private decoyCount = 0;
  /** What each bot is wearing. */
  readonly looks = new Map<string, Look>();
  private readonly rng: () => number;
  /** Seconds until each bot may throw again, and how many it still carries. */
  private readonly arms = new Map<string, { wait: number; carried: number }>();
  private readonly throwers: boolean;

  constructor(
    map: MapDefinition,
    private readonly practice: PracticeState,
    options: {
      difficulty: DifficultyId;
      helmet: HelmetId;
      /** A Season 2 ability in place of the helmet's own. */
      ability?: AbilityId | '';
      /** Your player takes no damage. Only for offline play on this device. */
      invulnerable?: boolean;
      mode?: ModeId;
      /** The side you want in a team mode; left out, the game picks. */
      team?: number;
      bots?: number;
      name?: string;
      health?: HealthMode;
      seed?: number;
      config?: MatchConfig;
      /** How long the match runs, in minutes. Left out, the mode's length. */
      minutes?: number;
      /** Whether a dead player's helmet can be picked up. Left out, it can. */
      helmetDrops?: boolean;
      /** The weapons you chose. */
      loadout?: readonly WeaponId[];
    },
  ) {
    const seed = options.seed ?? 1;
    const recovery = HEALTH_MODES[options.health ?? 'recover'].recovery;
    const mode = MODES[options.mode ?? 'ffa'];
    const base = options.config ?? BOT_BATTLE;
    const config = { ...(options.minutes ? { ...base, durationSeconds: options.minutes * 60 } : base), helmetDrops: options.helmetDrops !== false };
    const scoreLimit = options.config ? config.scoreLimit : mode.scoreLimit;
    this.match = new Match(map, { ...config, scoreLimit, recovery, rules: mode.rules, botDamage: DIFFICULTIES[options.difficulty].damageToPeople }, seed);
    this.rng = createRng(seed * 31 + 7);
    const count = clamp(Math.round(options.bots ?? 5), mode.teams ? 1 : 0, NAMES.length);
    const yours = mode.teams ? (options.team ?? (createRng(seed * 17 + 3)() < 0.5 ? 0 : 1)) : null;
    this.you = this.match.addPlayer(YOU, options.name ?? 'You', { external: true, helmet: options.helmet, team: yours, loadout: options.loadout });
    this.you.invulnerable = !!options.invulnerable;
    this.you.swap = isSwapAbility(options.ability) ? options.ability : undefined;
    // Easy bots do not use grenades.
    // Where there are no grenades to find, the bots have none either.
    this.throwers = options.difficulty !== 'easy' && map.items.some((i) => i.kind === 'frag');
    const sizes = [yours === 0 ? 1 : 0, yours === 1 ? 1 : 0];
    /** Each bot joins the smaller side; on a tie, the side against you. */
    const side = () => {
      if (yours === null) return null;
      const team = sizes[0] === sizes[1] ? 1 - yours : sizes[0]! < sizes[1]! ? 0 : 1;
      sizes[team]!++;
      return team;
    };
    this.bots = Array.from({ length: count }, (_, i) => {
      const id = `bot-${i}`;
      const loadout = LOADOUT_OPTIONS.map((choices) => choices[Math.floor(this.rng() * choices.length)]!);
      this.match.addPlayer(id, NAMES[i]!, {
        isBot: true,
        team: side(),
        helmet: HELMET_IDS[(i + 1 + (seed % 7)) % HELMET_IDS.length]!,
        loadout,
      });
      this.arms.set(id, { wait: 4 + this.rng() * 8, carried: GRENADE_RULES.perLife });
      // Drawn from its own stream, so outfits never change how a match plays out.
      this.looks.set(id, botLook(this.match.players.get(id)!.helmet, createRng(seed * 131 + i)));
      return new BotController(id, seed * 97 + i, DIFFICULTIES[options.difficulty].bot);
    });
    if (this.match.config.rules === 'boss') {
      // You and every other bot against the first bot.
      this.you.team = 0;
      for (const p of this.match.players.values()) p.team = 0;
      this.match.crown('bot-0');
      this.match.deploy('bot-0');
    }
    this.arm();
  }

  /** Puts into your hands what the mode says you carry now. */
  arm(): void {
    const wanted = this.match.loadoutFor(this.you);
    if (this.practice.weapon.loadout.join() !== wanted.join()) this.practice.weapon = createWeaponState(0, wanted);
  }

  /** Changes sides; you come back at a new spawn, healed. */
  switchTeam(): boolean {
    if (!this.match.switchTeam(YOU)) return false;
    revive(this.practice);
    this.arm();
    return true;
  }

  /** Living opponents, as the player's shots see them. */
  targets(): HitTarget[] {
    return [...this.match.players.values()]
      .filter((p) => !p.external && p.alive && !this.match.allies(this.you, p))
      .map((p) => ({ id: p.id, position: p.move.position, height: playerHeight(p.move) }));
  }

  /** Applies the player's own shot: hits on bots, and barrels that explode next to them. */
  applyShot(shot: Shot): MatchEvent[] {
    // Firing ends spawn protection, and any cloak.
    this.you.protection = 0;
    this.you.cloak = 0;
    const weapon = currentWeapon(this.practice.weapon).id;
    const events = shot.hits.flatMap((hit) => this.match.damage(YOU, hit.victimId, hit.damage, hit.crit, weapon));
    for (const event of shot.events) if (event.type === 'explosion') events.push(...this.blast(event.position));
    this.reward(events);
    return events;
  }

  /** Puts out a decoy in front of you, if it is ready. A grey copy of you that wanders for 8 seconds and cannot shoot. */
  decoy(): boolean {
    if (this.decoyWait > 0 || !this.you.alive || this.match.ended) return false;
    const id = `decoy-${++this.decoyCount}`;
    const p = this.match.addPlayer(id, 'Decoy', { isBot: true, team: null });
    const ahead = vec3(this.you.move.position.x - Math.sin(this.you.yaw) * 2, this.you.move.position.y, this.you.move.position.z - Math.cos(this.you.yaw) * 2);
    p.move.position = { ...ahead };
    p.move.grounded = true;
    p.health = 40;
    p.protection = 0;
    this.decoys.push({ id, left: 8, turn: 0 });
    this.decoyWait = 25;
    return true;
  }

  /** Uses your helmet's ability, if it is ready. Movement is applied by whoever moves you. */
  /** Seconds until the next decoy can be put out (0 when ready). */
  decoyCooldown(): number {
    return Math.ceil(this.decoyWait);
  }

  /** Helmet Heist: burns your top stacked helmet; returns its ability so the movement can follow. */
  burn(): ReturnType<typeof burnHelmet> {
    const burned = burnHelmet(this.match, this.you);
    if (burned?.ability === 'mend') mend(this.practice);
    return burned;
  }

  ability(): MatchEvent | null {
    const used = useAbility(this.match, this.you);
    if (used?.type === 'ability' && used.ability === 'mend') mend(this.practice);
    return used;
  }

  /** Applies your tool striking an opponent. */
  strike(victimId: string): MatchEvent[] {
    this.you.protection = 0;
    this.you.cloak = 0;
    const events = this.match.melee(YOU, victimId);
    this.reward(events);
    return events;
  }

  /** Bots aim a bit worse at you after a bad run, until you get one back. */
  private ease(): void {
    const run = this.dryRun;
    if (this.you.kills > run.lastKills) run.deaths = 0;
    else run.deaths += Math.max(0, this.you.deaths - run.lastDeaths);
    run.lastKills = this.you.kills;
    run.lastDeaths = this.you.deaths;
    if (run.deaths >= BOT_FAIRNESS.mercyDeaths) this.match.eased.add(YOU);
    else this.match.eased.delete(YOU);
  }

  /** Your health lives with your items, so the full heal for an elimination is applied there. */
  private reward(events: MatchEvent[]): void {
    const earned = events.some((e) => e.type === 'eliminated' && e.attackerId === YOU && e.victimId !== YOU);
    if (earned && this.you.alive) {
      this.practice.health = R.maxHealth;
      this.arm();
    }
    // Your weapon lives with your items, so its evolution is applied there.
    if (this.you.alive && this.match.config.rules !== 'tools') evolve(this.practice.weapon, tierFor(this.you.streak));
  }

  private blast(at: Vec3): MatchEvent[] {
    const centre = vec3(at.x, at.y + 0.85, at.z);
    return this.targets().flatMap((t) => {
      const chest = vec3(t.position.x, t.position.y + 0.9, t.position.z);
      const strength = R.barrelDamage * clamp(1 - distance(centre, chest) / R.barrelRadius, 0, 1);
      return strength > 0 && hasLineOfSight(this.match.map.solids, centre, chest) ? this.match.damage(YOU, t.id, strength) : [];
    });
  }

  /** Advances the bots one tick. `move` is the player's movement state, already stepped. */
  step(move: MoveState, yaw: number, dt: number): { match: MatchEvent[]; practice: PracticeEvent[]; blasts: Blast[]; push: Vec3 | null } {
    this.ease();
    const { match, practice, you } = this;
    const own: PracticeEvent[] = [];
    if (you.alive) {
      you.move.position = { ...move.position };
      you.move.crouched = move.crouched;
      you.move.grounded = move.grounded;
      you.yaw = yaw;
      you.overlord = practice.overlord;
      // Shield and armour make the player harder to bring down: count them as extra health.
      const armour = practice.boosts.armor > 0 ? R.armorFactor : 1;
      you.health = Math.ceil((practice.health + practice.shield) / armour);
    }
    match.extraSolids = destructibleSolids(practice);
    match.smokes = practice.smokes;
    match.goals = practice.pickups
      .filter((p) => p.cooldown <= 0 && (p.kind === 'health' || p.kind === 'golden' || p.kind === 'ammo'))
      .map((p) => ({ kind: p.kind as BotGoal, position: p.position }));
    const inputs = new Map(this.bots.map((b) => [b.playerId, match.ended ? emptyInput(match.players.get(b.playerId)?.yaw) : b.update(match, dt)]));
    // Decoys wander: walk forward, turn now and then. No aim and no fire.
    this.decoyWait = Math.max(0, this.decoyWait - dt);
    // Airdrops: a box lands every minute, somewhere on the map, and stays until someone takes it.
    this.airdropClock -= dt;
    if (this.airdropClock <= 0 && !this.airdrop) {
      this.airdropClock = 60;
      const spot = this.match.map.nav[Math.floor(this.rng() * this.match.map.nav.length)];
      if (spot) this.airdrop = { position: { ...spot.position }, wait: 0 };
    }
    // Standing at the box and pressing interact opens the choice; takeAirdrop() gives the gun.
    const atBox = !!this.airdrop && this.you.alive && distance(this.you.move.position, this.airdrop.position) < 2;
    this.airdropPicking = atBox && (this.airdropPicking || this.pickupAirdrop);
    for (const decoy of [...this.decoys]) {
      decoy.left -= dt;
      const body = match.players.get(decoy.id);
      if (decoy.left <= 0 || !body || !body.alive) {
        if (body) body.alive = false;
        this.decoys.splice(this.decoys.indexOf(decoy), 1);
        continue;
      }
      decoy.turn -= dt;
      if (decoy.turn <= 0) {
        body.yaw += (Math.random() - 0.5) * 2.5;
        decoy.turn = 1 + Math.random() * 2;
      }
      inputs.set(decoy.id, { ...emptyInput(body.yaw), moveZ: 1 });
    }
    const events = match.step(inputs, dt);
    this.reward(events);
    // A shock slows your own legs too.
    practice.slow = you.slow;
    practice.rush = you.rush;
    if (this.throwers && !match.ended) this.lob(dt);
    const blasts = stepGrenades(practice, match.solids, dt);
    let push: Vec3 | null = null;
    for (const blast of blasts) {
      for (const p of [...match.players.values()]) {
        if (!p.alive) continue;
        const effect = blastEffect(match.map.solids, blast, p.move.position);
        if (effect.damage > 0) events.push(...match.damage(blast.owner, p.id, effect.damage));
        if (effect.blind > 0) p.blind = Math.max(p.blind, effect.blind);
        if (!effect.push) continue;
        if (p.external) push = effect.push;
        else {
          Object.assign(p.move.velocity, effect.push);
          p.move.grounded = false;
        }
      }
      // Barrels set off by a grenade also catch whoever is beside them.
      for (const event of blastDestructibles(practice, match.map.solids, blast, vec3(0, -100, 0), this.rng)) {
        own.push(event);
        if (event.type === 'explosion') events.push(...this.blast(event.position));
      }
    }
    for (const event of events) {
      if (event.type === 'damage' && event.victimId === YOU) own.push(...damagePlayer(practice, event.amount));
    }
    this.reward(events);
    this.collect();
    return { match: events, practice: own, blasts, push };
  }

  /** Bots lob a frag at an enemy they can see at a middling distance, now and then. */
  private lob(dt: number): void {
    for (const bot of this.bots) {
      const me = this.match.players.get(bot.playerId)!;
      const arms = this.arms.get(bot.playerId)!;
      if (!me.alive) {
        arms.carried = GRENADE_RULES.perLife;
        continue;
      }
      arms.wait -= dt;
      const target = bot.engaging;
      if (arms.wait > 0 || arms.carried <= 0 || !target?.alive) continue;
      const d = distance(me.move.position, target.move.position);
      if (d < GRENADES.frag.radius + 2 || d > 22) continue;
      const eye = vec3(me.move.position.x, me.move.position.y + eyeHeight(me.move), me.move.position.z);
      lobGrenade(this.practice, 'frag', me.id, eye, target.move.position);
      arms.carried--;
      arms.wait = 8 + this.rng() * 8;
    }
  }

  /** Bots pick up health and the Overlord helmet under the same rules as the player. */
  private collect(): void {
    for (const bot of this.match.players.values()) {
      if (bot.external || !bot.alive) continue;
      for (const item of this.practice.pickups) {
        if (item.cooldown > 0 || (item.kind !== 'health' && item.kind !== 'golden' && item.kind !== 'ammo')) continue;
        const p = bot.move.position;
        if (Math.hypot(p.x - item.position.x, p.z - item.position.z) > 1.5 || Math.abs(p.y - item.position.y) > 1.6) continue;
        if (item.kind === 'health') {
          if (bot.health >= this.match.config.maxHealth) continue;
          bot.health = Math.min(this.match.config.maxHealth, bot.health + R.healthRestore);
        } else if (item.kind === 'ammo') {
          if (!resupply(bot.weapon)) continue;
        } else bot.overlord = R.overlordDuration;
        if (item.life === Infinity) item.cooldown = ITEMS[item.kind].respawn;
        else item.life = 0;
      }
    }
  }
}
