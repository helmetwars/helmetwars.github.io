import { BOT_NAMES } from '../names';
import { DIFFICULTIES, HEALTH_MODES, MODES, FREE_FOR_ALL, MAX_TEAMS, type DifficultyId, type HealthMode, type MatchConfig, type ModeId } from '../game-config/match';
import { GRENADES, GRENADE_RULES } from '../game-config/grenades';
import { HELMET_IDS } from '../game-config/helmets';
import { abilityOf, burnHelmet, useAbility } from './abilities';
import { isSwapAbility, type AbilityId } from '../game-config/abilities';
import type { Stacked } from './heist';
import { ITEMS, ITEM_RULES as R } from '../game-config/items';
import { MOVEMENT } from '../game-config/movement';
import { LOADOUT_OPTIONS, WEAPONS, cleanLoadout } from '../game-config/weapons';
import { TICK_DT } from '../constants';
import { type HelmetId, type InputCommand, type Vec3, type WeaponId } from '../types';
import { BotController } from './bots';
import { cosmetic } from '../game-config/cosmetics';
import { createBody, stepBody, type Body } from './body';
import { NO_LOOK, botLook, type Look } from './looks';
import type { HitTarget, PelletResult } from './combat';
import { blastEffect, fireProjectile, lobGrenade, stepGrenades, throwGrenade, type Blast, type Grenade, type Smoke, type Target } from './grenades';
import {
  mend,
  blastDestructibles, collectItems, createPracticeState, damagePlayer, destructibleSolids, fireShot, practiceSpread, revive,
  stepItemWorld, stepTimers, swingMelee, type Pickup, type PracticeEvent, type PracticeState,
} from './items';
import { clamp, createRng, distance, lookDirection, vec3, lerp } from './math';
import { eyeHeight, horizontalSpeed, playerHeight, type MoveState } from './movement';
import { Match, sanitizeInput, type BotGoal, type MatchEvent, type PlayerState } from './match';
import { createWeaponState, currentWeapon, evolve, resupply, stepWeapon, tierFor } from './weapons';
import type { Drop, Objective } from './objectives';
import { hasLineOfSight, type MapDefinition } from './world';
import type { ZipRide } from './zipline';

/** How far back a shot may be judged, in ticks: a quarter of a second. */
const MAX_REWIND = 25;

/** One tick of what a player wants to do, as sent over the network. */
export interface NetInput extends InputCommand {
  /** Where the shot goes; it can differ a little from where the body faces (scope sway). */
  aimYaw: number;
  aimPitch: number;
  interact: boolean;
  toss: boolean;
  /** Swing your tool. */
  melee: boolean;
}

export type ArenaEvent =
  | { kind: 'match'; event: MatchEvent }
  /** Something about items. `to` names the one player it concerns, or null for everyone. */
  | { kind: 'item'; to: string | null; event: PracticeEvent }
  | { kind: 'blast'; blast: Blast }
  | { kind: 'push'; to: string; push: Vec3 };

export interface NetPlayer {
  id: string;
  name: string;
  helmet: HelmetId;
  skin: string;
  wrap: string;
  tool: string;
  tracer: string;
  finisher: string;
  team: number | null;
  isBot: boolean;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  crouched: boolean;
  grounded: boolean;
  weapon: WeaponId;
  health: number;
  alive: boolean;
  respawnTimer: number;
  kills: number;
  deaths: number;
  damageDealt: number;
  damageTaken: number;
  streak: number;
  overlord: number;
  vigor: number;
  tier: number;
  /** Ability effects others can see. */
  cloak: number;
  guard: number;
}

/** A player's own state, sent only to them. */
export interface NetSelf {
  /** The last input the server has applied. */
  ack: number;
  move: MoveState;
  zip: ZipRide | null;
  zipJumpHeld: boolean;
  health: number;
  shield: number;
  boosts: PracticeState['boosts'];
  overlord: number;
  slot: number;
  loadout: readonly WeaponId[];
  ammo: number[];
  reserve: number[];
  reload: number;
  tier: number;
  carried: number;
  carriedKind: PracticeState['carriedKind'];
  abilityWait: number;
  slow: number;
  rush: number;
  /** The swapped-in ability in use right now, or empty. */
  swap: AbilityId | '';
}

export interface ArenaSnapshot {
  tick: number;
  timeLeft: number;
  ended: boolean;
  teamScores: number[];
  players: NetPlayer[];
  you: NetSelf | null;
  pickups: Pickup[];
  /** Seconds until each breakable returns; 0 means it is standing. */
  broken: number[];
  grenades: Grenade[];
  smokes: Smoke[];
  drops: Drop[];
  objective: Objective;
  /** Objective points, in the order of `players`. */
  points: number[];
  /** Helmet Heist: each player's stack and banking time, in the order of `players`. */
  stacks: Stacked[][];
  banking: number[];
}

const swapInUse = (p: PlayerState): AbilityId | '' => (p.swap && p.helmet === p.home ? p.swap : '');

interface Human {
  items: PracticeState;
  body: Body;
  look: Look;
  /** The weapons to carry from the next life. */
  loadout: WeaponId[];
  wantsDeploy: boolean;
  ack: number;
}

export interface ArenaOptions {
  mode: ModeId;
  difficulty: DifficultyId;
  /** Computer players added alongside the people. */
  bots: number;
  health: HealthMode;
  /** Sides in a team mode, 2 to MAX_TEAMS. Absent: two. */
  teams?: number;
  seed?: number;
  config?: MatchConfig;
}

export interface ArenaPlayer extends Partial<Look> {
  id: string;
  name: string;
  helmet: HelmetId;
  loadout: readonly WeaponId[];
  /** A Season 2 ability instead of the helmet's own. */
  ability?: string;
  /** The side asked for in a team mode. */
  team?: number | null;
}

/**
 * A whole online match: several people and any bots, with the items they share. The server owns
 * one of these. Each person moves and fires only through the inputs they send.
 */
export class Arena {
  readonly match: Match;
  /** Pickups, breakables, grenades and smoke, shared by everyone. */
  readonly world: PracticeState;
  tick = 0;
  private readonly humans = new Map<string, Human>();
  private readonly bots: BotController[] = [];
  private readonly botLooks = new Map<string, Look>();
  private readonly arms = new Map<string, { wait: number; carried: number }>();
  private readonly rng: () => number;
  private events: ArenaEvent[] = [];
  /** Recent positions, newest last, for judging shots as the shooter saw them. */
  private history: { tick: number; at: Map<string, { position: Vec3; height: number }> }[] = [];
  private readonly recovery;
  private readonly throwers: boolean;

  constructor(
    readonly map: MapDefinition,
    players: readonly ArenaPlayer[],
    options: ArenaOptions,
  ) {
    const seed = options.seed ?? 1;
    const mode = MODES[options.mode];
    const config = options.config ?? FREE_FOR_ALL;
    this.recovery = HEALTH_MODES[options.health].recovery;
    const people = players.slice(0, 8);
    const sides = Math.min(MAX_TEAMS, Math.max(2, Math.round(options.teams ?? 2)));
    // A team mode needs someone on the other side.
    const least = mode.teams && people.length < 2 ? 1 : 0;
    const bots = clamp(Math.round(options.bots), least, Math.min(BOT_NAMES.length, 8 - people.length));
    const scoreLimit = options.config ? config.scoreLimit : mode.scoreLimit;
    this.match = new Match(
      map,
      { ...config, teams: sides, scoreLimit, recovery: this.recovery, rules: mode.rules, botDamage: DIFFICULTIES[options.difficulty].damageToPeople },
      seed,
    );
    this.world = createPracticeState(map);
    this.rng = createRng(seed * 31 + 7);
    // Where there are no grenades to find, the bots have none either.
    this.throwers = options.difficulty !== 'easy' && map.items.some((i) => i.kind === 'frag');
    // People get the side they asked for while it has room; everyone else fills the smallest side.
    const cap = Math.ceil((people.length + bots) / sides);
    const sizes = Array.from({ length: sides }, () => 0);
    const wishes = (team: number | null | undefined) => Number.isInteger(team) && team! >= 0 && team! < sides;
    const seat = (wanted?: number | null): number | null => {
      if (!mode.teams) return null;
      const smallest = sizes.indexOf(Math.min(...sizes));
      const side = wishes(wanted) && sizes[wanted!]! < cap ? wanted! : smallest;
      sizes[side]!++;
      return side;
    };
    // Those with a wish are seated first.
    const order = [...people].sort((a, b) => Number(wishes(b.team)) - Number(wishes(a.team)));
    const seats = new Map(order.map((p) => [p.id, seat(p.team)]));
    people.forEach((p) => {
      const loadout = cleanLoadout(p.loadout);
      const state = this.match.addPlayer(p.id, p.name, { external: true, helmet: p.helmet, team: seats.get(p.id)!, loadout });
      if (isSwapAbility(p.ability)) state.swap = p.ability;
      const items = createPracticeState(map);
      items.weapon = createWeaponState(0, this.match.loadoutFor(state));
      this.humans.set(p.id, { items, body: createBody(copyMove(state.move)), look: lookOf(p), loadout, wantsDeploy: false, ack: 0 });
    });
    for (let i = 0; i < bots; i++) {
      const id = `bot-${i}`;
      const loadout = LOADOUT_OPTIONS.map((choices) => choices[Math.floor(this.rng() * choices.length)]!);
      this.match.addPlayer(id, BOT_NAMES[i]!, {
        isBot: true,
        team: seat(),
        helmet: HELMET_IDS[(i + 1 + (seed % 7)) % (HELMET_IDS.length - 1)]!,
        loadout,
      });
      this.botLooks.set(id, botLook(this.match.players.get(id)!.helmet, this.rng));
      this.arms.set(id, { wait: 4 + this.rng() * 8, carried: GRENADE_RULES.perLife });
      this.bots.push(new BotController(id, seed * 97 + i, DIFFICULTIES[options.difficulty].bot));
    }
    if (this.match.config.rules === 'boss') {
      for (const p of this.match.players.values()) p.team = 0;
      // A bot is the boss; with none, the first person is.
      const boss = this.bots[0]?.playerId ?? people[0]!.id;
      this.match.crown(boss);
      this.match.deploy(boss);
      if (this.humans.has(boss)) this.respawned(boss);
    }
  }

  /** Someone left: they vanish from the match. */
  /** Lets someone in while the match is running. A bot gives up its place if there is no room. */
  join(player: ArenaPlayer): boolean {
    if (this.match.ended || this.humans.size >= 8 || this.humans.has(player.id)) return false;
    if (this.match.players.size >= 8) {
      // Never the boss: the fight is about that one.
      const leaving = [...this.bots].reverse().find((b) => b.playerId !== this.match.objective.boss);
      if (!leaving) return false;
      this.bots.splice(this.bots.indexOf(leaving), 1);
      this.botLooks.delete(leaving.playerId);
      this.arms.delete(leaving.playerId);
      this.match.removePlayer(leaving.playerId);
    }
    const everyone = [...this.match.players.values()];
    const size = (team: number) => everyone.filter((p) => p.team === team).length;
    const team = this.match.config.rules === 'boss' ? 0 : everyone.some((p) => p.team !== null) ? (size(0) <= size(1) ? 0 : 1) : null;
    const loadout = cleanLoadout(player.loadout);
    const state = this.match.addPlayer(player.id, player.name, { external: true, helmet: player.helmet, team, loadout });
    if (isSwapAbility(player.ability)) state.swap = player.ability;
    // Someone who arrives late comes in at once, like anyone returning.
    if (!state.alive) this.match.deploy(player.id);
    const items = createPracticeState(this.map);
    this.humans.set(player.id, { items, body: createBody(copyMove(state.move)), look: lookOf(player), loadout, wantsDeploy: false, ack: 0 });
    this.respawned(player.id);
    return true;
  }


  remove(id: string): void {
    this.humans.delete(id);
    this.match.removePlayer(id);
  }

  /** Passes on what someone says. Only real emotes get through. */
  emote(id: string, emote: string): void {
    const p = this.match.players.get(id);
    if (!this.humans.has(id) || !p?.alive || cosmetic(emote)?.type !== 'emote') return;
    this.events.push({ kind: 'match', event: { type: 'emote', playerId: id, emote } });
  }

  /** Moves someone to the other side, if it can be done fairly. */
  switchTeam(id: string): boolean {
    if (!this.humans.has(id) || !this.match.switchTeam(id)) return false;
    this.respawned(id);
    return true;
  }

  /** A person is back in the world: fresh health and weapons, standing where the match put them. */
  private respawned(id: string): void {
    const human = this.humans.get(id)!;
    const you = this.match.players.get(id)!;
    revive(human.items);
    human.items.weapon = createWeaponState(0, this.match.loadoutFor(you));
    you.weapon = human.items.weapon;
    human.body = createBody(copyMove(you.move));
    human.wantsDeploy = false;
    this.events.push({ kind: 'match', event: { type: 'spawn', playerId: id } });
  }

  /** Asks to come back, with these weapons, as soon as the countdown allows. */
  deploy(id: string, loadout: readonly WeaponId[], helmet?: HelmetId, tool?: string, ability?: string): void {
    const human = this.humans.get(id);
    const state = this.match.players.get(id);
    if (!human || !state || state.alive) return;
    if (tool && cosmetic(tool)?.type === 'tool') human.look = { ...human.look, tool };
    // A different helmet, and so ability, from the next life.
    if (helmet) state.helmet = state.home = helmet;
    if (ability !== undefined) state.swap = isSwapAbility(ability) ? ability : undefined;
    human.loadout = cleanLoadout(loadout);
    human.wantsDeploy = true;
  }

  /** Applies one tick of one person's input. `seen` is the tick their screen was showing. */
  input(id: string, seq: number, raw: NetInput, seen: number): void {
    const human = this.humans.get(id);
    const you = this.match.players.get(id);
    if (!human || !you) return;
    human.ack = Math.max(human.ack, Math.floor(seq) || 0);
    if (!you.alive || this.match.ended) return;
    const input = sanitizeInput(raw);
    const aimYaw = Number.isFinite(raw.aimYaw) ? raw.aimYaw : input.yaw;
    const aimPitch = Number.isFinite(raw.aimPitch) ? clamp(raw.aimPitch, -1.55, 1.55) : input.pitch;
    const { items, body } = human;
    this.share(items);
    // The ability is checked here; the body step then applies its movement exactly as your screen did.
    const burned = input.burn ? burnHelmet(this.match, you) : null;
    const used = burned?.event ?? (input.ability ? useAbility(this.match, you) : null);
    if (used?.type === 'ability' && used.ability === 'mend') {
      mend(items);
      this.syncHealth(id);
    }
    if (used) this.events.push({ kind: 'match', event: used });
    input.ability = !!used;
    stepBody(this.map, body, items, input, raw.interact === true, TICK_DT, undefined, burned?.ability ?? abilityOf(you));
    you.move = copyMove(body.move);
    you.yaw = input.yaw;
    you.pitch = input.pitch;

    const weapon = stepWeapon(items.weapon, input, TICK_DT);
    you.weapon = items.weapon;
    if (raw.toss === true && items.carried > 0 && items.throwCooldown <= 0) {
      items.carried--;
      items.throwCooldown = GRENADE_RULES.cooldown;
      throwGrenade(this.world, items.carriedKind, id, this.eye(you), lookDirection(input.yaw, input.pitch));
    }
    if (raw.melee === true) this.swing(id, you, human, aimYaw, aimPitch, seen);
    else if (weapon.fired && this.match.config.rules !== 'tools') this.fire(id, you, human, aimYaw, aimPitch, input.ads, seen);
    this.keep(items);
    this.arm(id);
  }

  /** Puts into a person's hands what the mode says they carry. */
  private arm(id: string): void {
    const human = this.humans.get(id)!;
    const you = this.match.players.get(id)!;
    const wanted = this.match.loadoutFor(you);
    if (human.items.weapon.loadout.join() === wanted.join()) return;
    human.items.weapon = createWeaponState(0, wanted);
    evolve(human.items.weapon, tierFor(you.streak));
    you.weapon = human.items.weapon;
  }

  /** Advances the shared world by one tick, after everyone's inputs. Returns what happened since the last call. */
  step(): ArenaEvent[] {
    const { match, world } = this;
    if (!match.ended) {
      for (const [id, human] of this.humans) {
        const you = match.players.get(id)!;
        stepTimers(human.items, TICK_DT, this.recovery);
        you.overlord = human.items.overlord;
        human.items.slow = you.slow;
        human.items.rush = you.rush;
        this.syncHealth(id);
      }
      match.extraSolids = destructibleSolids(world);
      match.smokes = world.smokes;
      match.goals = world.pickups
        .filter((p) => p.cooldown <= 0 && (p.kind === 'health' || p.kind === 'golden' || p.kind === 'ammo'))
        .map((p) => ({ kind: p.kind as BotGoal, position: p.position }));
      const inputs = new Map(this.bots.map((b) => [b.playerId, b.update(match, TICK_DT)] as const));
      this.apply(match.step(inputs, TICK_DT));
      for (const [id, human] of this.humans) {
        const you = match.players.get(id)!;
        if (you.alive || !human.wantsDeploy || you.respawnTimer > 0) continue;
        you.chosen = human.loadout;
        match.deploy(id);
        this.respawned(id);
      }
      if (this.throwers) this.lob();
      this.explode();
      stepItemWorld(world, [...match.players.values()].filter((p) => p.alive).map((p) => p.move.position), TICK_DT);
      for (const [id, human] of this.humans) {
        const you = match.players.get(id)!;
        if (!you.alive) continue;
        this.share(human.items);
        for (const event of collectItems(this.map, human.items, you.move.position, TICK_DT)) this.events.push({ kind: 'item', to: id, event });
        this.keep(human.items);
        this.syncHealth(id);
      }
      this.collectForBots();
      this.tick++;
      this.history.push({
        tick: this.tick,
        at: new Map([...match.players.values()].filter((p) => p.alive).map((p) => [p.id, { position: { ...p.move.position }, height: playerHeight(p.move) }])),
      });
      if (this.history.length > MAX_REWIND + 2) this.history.shift();
    }
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Everything one person needs to draw the match. */
  snapshot(viewer: string | null): ArenaSnapshot {
    const { match, world } = this;
    const human = viewer ? this.humans.get(viewer) : undefined;
    return {
      tick: this.tick,
      timeLeft: match.timeLeft,
      ended: match.ended,
      teamScores: [...match.teamScores],
      players: [...match.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        helmet: p.helmet,
        ...lookOf(this.humans.get(p.id)?.look ?? this.botLooks.get(p.id) ?? {}),
        team: p.team,
        isBot: p.isBot,
        position: p.move.position,
        velocity: p.move.velocity,
        yaw: p.yaw,
        pitch: p.pitch,
        crouched: p.move.crouched,
        grounded: p.move.grounded,
        weapon: currentWeapon(p.weapon).id,
        health: p.health,
        alive: p.alive,
        respawnTimer: p.respawnTimer,
        kills: p.kills,
        deaths: p.deaths,
        damageDealt: p.damageDealt,
        damageTaken: p.damageTaken,
        streak: p.streak,
        overlord: Number.isFinite(p.overlord) ? p.overlord : 1e9,
        vigor: p.vigor,
        tier: p.weapon.tier,
        cloak: p.cloak,
        guard: p.guard,
      })),
      you: human
        ? {
            ack: human.ack,
            move: human.body.move,
            zip: human.body.zip,
            zipJumpHeld: human.body.zipJumpHeld,
            health: human.items.health,
            shield: human.items.shield,
            boosts: human.items.boosts,
            overlord: human.items.overlord,
            slot: human.items.weapon.slot,
            loadout: human.items.weapon.loadout,
            ammo: human.items.weapon.ammo,
            reserve: human.items.weapon.reserve,
            reload: human.items.weapon.reload,
            tier: human.items.weapon.tier,
            carried: human.items.carried,
            carriedKind: human.items.carriedKind,
            abilityWait: match.players.get(viewer!)!.abilityWait,
            slow: match.players.get(viewer!)!.slow,
            rush: match.players.get(viewer!)!.rush,
            swap: swapInUse(match.players.get(viewer!)!),
          }
        : null,
      // Map pickups never expire; JSON cannot carry Infinity.
      pickups: world.pickups.map((p) => ({ ...p, life: Number.isFinite(p.life) ? p.life : -1 })),
      broken: world.destructibles.map((d) => Math.max(0, d.cooldown)),
      drops: match.drops,
      objective: match.objective,
      points: [...match.players.values()].map((p) => p.points),
      stacks: [...match.players.values()].map((p) => p.stack),
      banking: [...match.players.values()].map((p) => p.banking),
      grenades: world.grenades,
      smokes: world.smokes,
    };
  }

  /** A person's item state looks at the shared pickups and breakables while it is worked on. */
  private share(items: PracticeState): void {
    items.pickups = this.world.pickups;
    items.destructibles = this.world.destructibles;
    items.drops = this.world.drops;
  }

  private keep(items: PracticeState): void {
    this.world.pickups = items.pickups;
    this.world.drops = items.drops;
  }

  private eye(p: PlayerState): Vec3 {
    return vec3(p.move.position.x, p.move.position.y + eyeHeight(p.move), p.move.position.z);
  }

  /** The match sees shield and armor as extra health. */
  private syncHealth(id: string): void {
    const human = this.humans.get(id)!;
    const you = this.match.players.get(id)!;
    if (!you.alive) return;
    const armour = human.items.boosts.armor > 0 ? R.armorFactor : 1;
    you.health = Math.ceil((human.items.health + human.items.shield) / armour);
  }

  /** Passes match events on, taking damage from people's health and healing whoever eliminated. */
  private apply(events: MatchEvent[]): void {
    for (const event of events) {
      this.events.push({ kind: 'match', event });
      if (event.type === 'damage') {
        const victim = this.humans.get(event.victimId);
        if (victim) damagePlayer(victim.items, event.amount);
      } else if (event.type === 'eliminated') {
        const dead = this.humans.get(event.victimId);
        if (dead) dead.body.zip = null;
        const attacker = event.attackerId && event.attackerId !== event.victimId ? this.humans.get(event.attackerId) : undefined;
        if (attacker && this.match.players.get(event.attackerId!)!.alive) attacker.items.health = R.maxHealth;
      }
    }
    // The next hit this tick must see the new totals.
    for (const id of this.humans.keys()) this.syncHealth(id);
  }

  private damage(attacker: string | null, victim: string, amount: number, crit = false, weapon: WeaponId | null = null): void {
    this.apply(this.match.damage(attacker, victim, amount, crit, weapon));
  }

  /** Where others were on the shooter's screen, within limits. */
  private seenBy(you: PlayerState, seen: number): HitTarget[] {
    const { match } = this;
    // Judge the shot against where others were on the shooter's screen, within limits.
    const wanted = Number.isFinite(seen) ? clamp(seen, this.tick - MAX_REWIND, this.tick) : this.tick;
    const next = this.history.findIndex((h) => h.tick >= wanted);
    const after = this.history[next];
    const before = this.history[next - 1] ?? after;
    // Between two stored ticks, as the screen drew it.
    const mix = after && before && after.tick > before.tick ? (wanted - before.tick) / (after.tick - before.tick) : 1;
    const targets: HitTarget[] = [];
    for (const p of match.players.values()) {
      if (p === you || !p.alive || match.allies(you, p)) continue;
      const to = after?.at.get(p.id);
      const from = before?.at.get(p.id) ?? to;
      // A respawn is a jump, not a glide.
      const glide = to && from && Math.hypot(to.position.x - from.position.x, to.position.z - from.position.z) < 6 ? mix : 1;
      const past = to && from && {
        position: vec3(lerp(from.position.x, to.position.x, glide), lerp(from.position.y, to.position.y, glide), lerp(from.position.z, to.position.z, glide)),
        height: to.height,
      };
      targets.push({ id: p.id, position: past?.position ?? p.move.position, height: past?.height ?? playerHeight(p.move) });
    }
    return targets;
  }

  private swing(id: string, you: PlayerState, human: Human, yaw: number, pitch: number, seen: number): void {
    const swing = swingMelee(human.items, this.map.solids, this.eye(you), lookDirection(yaw, pitch), you.move.position, this.rng, this.seenBy(you, seen), cosmetic(human.look.tool)?.tool);
    if (!swing) return;
    you.protection = 0;
    you.cloak = 0;
    this.events.push({ kind: 'match', event: { type: 'swing', playerId: id } });
    if (swing.victimId) this.apply(this.match.melee(id, swing.victimId));
    this.after(id, human, swing.events);
  }

  private fire(id: string, you: PlayerState, human: Human, yaw: number, pitch: number, aiming: boolean, seen: number): void {
    you.protection = 0;
    you.cloak = 0;
    const targets = this.seenBy(you, seen);
    const unsteady = !you.move.grounded || horizontalSpeed(you.move) > MOVEMENT.walkSpeed * 1.1;
    const spread = practiceSpread(human.items, aiming, unsteady);
    const weapon = currentWeapon(human.items.weapon).id;
    const eye = this.eye(you);
    if (WEAPONS[weapon].category === 'rpg') {
      // An RPG launches a projectile that does its harm on impact, not a hitscan shot.
      fireProjectile(this.world, weapon === 'cluster' ? 'cluster' : 'rocket', id, eye, lookDirection(yaw, pitch));
      this.events.push({ kind: 'match', event: { type: 'shot', playerId: id, weapon, origin: eye, pellets: [] } });
      this.after(id, human, []);
      return;
    }
    const health = human.items.health;
    const shot = fireShot(human.items, this.map.solids, eye, lookDirection(yaw, pitch), you.move.position, this.rng, spread, targets, aiming);
    const pellets: PelletResult[] = shot.pellets.map((p) => ({
      end: p.end,
      normal: p.struck === 'world' || p.struck === 'target' ? p.normal : null,
      targetId: null,
      damage: 0,
      crit: false,
    }));
    this.events.push({ kind: 'match', event: { type: 'shot', playerId: id, weapon, origin: eye, pellets } });
    // A barrel beside the shooter has already hurt them; let the match know.
    if (human.items.health < health) this.syncHealth(id);
    for (const hit of shot.hits) this.damage(id, hit.victimId, hit.damage, hit.crit, weapon);
    this.after(id, human, shot.events, health);
  }

  /** What your hit did to the yard, and to you if a barrel was close. */
  private after(id: string, human: Human, events: PracticeEvent[], health = human.items.health): void {
    if (human.items.health < health) this.syncHealth(id);
    for (const event of events) {
      if (event.type === 'eliminated') this.damage(null, id, 10000);
      else {
        // Only the one swinging needs to hear that a chest is locked.
        this.events.push({ kind: 'item', to: event.type === 'locked' ? id : null, event });
        if (event.type === 'explosion') this.barrel(event.position, id);
      }
    }
  }

  /** A barrel's blast on everyone but the one whose own items already counted it. */
  private barrel(at: Vec3, owner: string, skip: string | null = owner): void {
    const centre = vec3(at.x, at.y + 0.85, at.z);
    for (const p of [...this.match.players.values()]) {
      if (!p.alive || p.id === skip) continue;
      const chest = vec3(p.move.position.x, p.move.position.y + 0.9, p.move.position.z);
      const strength = R.barrelDamage * clamp(1 - distance(centre, chest) / R.barrelRadius, 0, 1);
      if (strength > 0 && hasLineOfSight(this.map.solids, centre, chest)) this.damage(p.id === owner ? null : owner, p.id, strength);
    }
  }

  private explode(): void {
    // Living people a rocket or cluster can hit on the way: their chests.
    const targets: Target[] = [...this.match.players.values()]
      .filter((p) => p.alive)
      .map((p) => ({ id: p.id, position: vec3(p.move.position.x, p.move.position.y + 0.9, p.move.position.z) }));
    for (const blast of stepGrenades(this.world, this.map.solids, TICK_DT, targets)) {
      this.events.push({ kind: 'blast', blast });
      const thrower = this.match.players.get(blast.owner);
      for (const p of [...this.match.players.values()]) {
        if (!p.alive) continue;
        // A teammate is not hurt by someone else's blast.
        if (thrower && p.id !== blast.owner && this.match.allies(thrower, p)) continue;
        const effect = blastEffect(this.map.solids, blast, p.move.position);
        if (effect.damage > 0) this.damage(blast.owner, p.id, effect.damage);
        if (!effect.push) continue;
        const human = this.humans.get(p.id);
        const move = human ? human.body.move : p.move;
        Object.assign(move.velocity, effect.push);
        move.grounded = false;
        if (human) {
          human.body.zip = null;
          this.events.push({ kind: 'push', to: p.id, push: effect.push });
        }
      }
      // Barrels set off by a grenade also catch whoever is beside them.
      for (const event of blastDestructibles(this.world, this.map.solids, blast, vec3(0, -100, 0), this.rng)) {
        if (event.type === 'eliminated') continue;
        this.events.push({ kind: 'item', to: null, event });
        if (event.type === 'explosion') this.barrel(event.position, blast.owner, null);
      }
    }
  }

  /** Bots lob a frag at an enemy they can see at a middling distance, now and then. */
  private lob(): void {
    for (const bot of this.bots) {
      const me = this.match.players.get(bot.playerId)!;
      const arms = this.arms.get(bot.playerId)!;
      if (!me.alive) {
        arms.carried = GRENADE_RULES.perLife;
        continue;
      }
      arms.wait -= TICK_DT;
      const target = bot.engaging;
      if (arms.wait > 0 || arms.carried <= 0 || !target?.alive) continue;
      const d = distance(me.move.position, target.move.position);
      if (d < GRENADES.frag.radius + 2 || d > 22) continue;
      lobGrenade(this.world, 'frag', me.id, this.eye(me), target.move.position);
      arms.carried--;
      arms.wait = 8 + this.rng() * 8;
    }
  }

  private collectForBots(): void {
    for (const bot of this.match.players.values()) {
      if (bot.external || !bot.alive) continue;
      for (const item of this.world.pickups) {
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

const copyMove = (m: MoveState): MoveState => ({ ...m, position: { ...m.position }, velocity: { ...m.velocity } });

const lookOf = (p: Partial<Look>): Look => ({ ...NO_LOOK, ...Object.fromEntries(Object.keys(NO_LOOK).map((k) => [k, p[k as keyof Look] ?? ''])) });
