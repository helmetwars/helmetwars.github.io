import { HELMET_IDS } from '../game-config/helmets';
import { FREE_FOR_ALL, MAX_TEAMS, OBJECTIVES, modeLoadout, type MatchConfig } from '../game-config/match';
import { LOADOUT } from '../game-config/weapons';
import { ITEM_RULES } from '../game-config/items';
import { MOVEMENT } from '../game-config/movement';
import { emptyInput, type HelmetId, type InputCommand, type Vec3, type WeaponId } from '../types';
import { clamp, createRng, distance, lookDirection, vec3 } from './math';
import {
  createMoveState,
  eyeHeight,
  horizontalSpeed,
  playerHeight,
  stepMovement,
  type MoveEvents,
  type MoveState,
} from './movement';
import { chestOf, meleeReach, resolveShot, type HitTarget, type PelletResult } from './combat';
import { MELEE } from '../game-config/melee';
import { ABILITY_RULES, type AbilityId } from '../game-config/abilities';
import { abilityImpulse, abilityOf, burnHelmet, stepAbility, useAbility } from './abilities';
import { scatter, stepHeist, type Stacked } from './heist';
import { createWeaponState, currentWeapon, evolve, stepWeapon, tierFor, type WeaponState } from './weapons';
import { createObjective, stepDrops, stepObjective, type Drop, type Objective } from './objectives';
import type { Smoke } from './grenades';
import { hasLineOfSight, type MapDefinition, type Solid, type SpawnPoint } from './world';

export interface PlayerState {
  id: string;
  name: string;
  helmet: HelmetId;
  isBot: boolean;
  /** Moved and armed outside the match (the local player); the caller keeps its position current. */
  external: boolean;
  /** Teammates cannot hurt each other. Null: everyone for themselves. */
  team: number | null;
  /** The weapons the player picked; a mode may hand out others. */
  chosen: readonly WeaponId[];
  /** Who last damaged this player in the current life. */
  hurtBy: string | null;
  /** Damage this player has dealt to each other player's current life (who hurt them most gets the kill). */
  dealt: Map<string, number>;
  /** Damage this player took this life, by attacker. Cleared on respawn. */
  took: Map<string, number>;
  /** Seconds left wearing the Overlord helmet. */
  overlord: number;
  /** Seconds since the last damage. */
  sinceHurt: number;
  /** Seconds until the tool can be swung again. */
  meleeWait: number;
  /** Seconds until the helmet's ability is ready, and how long its effects last. */
  abilityWait: number;
  cloak: number;
  slow: number;
  /** Seconds left of the Rush ability. */
  rush: number;
  /** A Season 2 ability chosen instead of the helmet's own. */
  swap?: AbilityId;
  /** Damage the ability's shield will still soak up. */
  guard: number;
  guardTime: number;
  move: MoveState;
  weapon: WeaponState;
  yaw: number;
  pitch: number;
  health: number;
  alive: boolean;
  respawnTimer: number;
  protection: number;
  /** Takes no damage. Set only for an offline player on this device (god mode). */
  invulnerable: boolean;
  /** Seconds left blinded by a flash. */
  blind: number;
  kills: number;
  deaths: number;
  /** Pick up a dropped helmet on contact (default), or only when you press interact over it. */
  autoPick?: boolean;
  /** Set while you hold interact this tick. */
  wantsPickup?: boolean;
  /** Health and guard taken off others, and off you, over this match. Not counted for yourself. */
  damageDealt: number;
  damageTaken: number;
  /** Eliminations during the current life. Drives evolution and streaks. */
  streak: number;
  /** Your own helmet; a stolen one lasts until you fall. */
  home: HelmetId;
  /** Score from holding an objective, in modes scored that way. */
  points: number;
  /** Helmet Heist: helmets carried on top of your own, oldest first. */
  stack: Stacked[];
  /** Helmet Heist: seconds spent banking on the compactor. */
  banking: number;
  /** How many times the usual health: only the boss has more than 1. */
  vigor: number;
}

export type MatchEvent =
  | { type: 'shot'; playerId: string; weapon: WeaponId; origin: Vec3; pellets: PelletResult[] }
  | { type: 'damage'; attackerId: string; victimId: string; amount: number; crit: boolean }
  | { type: 'eliminated'; attackerId: string | null; victimId: string; weapon: WeaponId | null; crit: boolean; melee?: boolean }
  | { type: 'swing'; playerId: string }
  | { type: 'emote'; playerId: string; emote: string }
  | { type: 'ability'; playerId: string; ability: AbilityId }
  | { type: 'spawn'; playerId: string }
  | { type: 'movement'; playerId: string; events: MoveEvents }
  | { type: 'reload'; playerId: string; finished: boolean }
  | { type: 'switch'; playerId: string; weapon: WeaponId }
  | { type: 'ended'; winnerIds: string[] }
  | { type: 'steal'; playerId: string; from: string; helmet: HelmetId }
  | { type: 'evolve'; playerId: string; tier: number }
  | { type: 'objective'; action: 'held' | 'taken' | 'dropped' | 'returned' | 'scored' | 'opened' | 'banked'; playerId: string; team: number | null };

/** Remembers that an elimination came from a tool, for the kill feed. */
const byTool = (events: MatchEvent[]): MatchEvent[] => events.map((e) => (e.type === 'eliminated' ? { ...e, melee: true } : e));

/**
 * Authoritative Free-for-All rules. Runs locally for the offline prototype;
 * the Colyseus room will own an instance of this in the multiplayer phase.
 */
/** The pickups bots go looking for. */
export type BotGoal = 'health' | 'golden' | 'ammo';

export class Match {
  readonly players = new Map<string, PlayerState>();
  /** Players bots are going easier on for now. Only offline games ever add to it. */
  readonly eased = new Set<string>();
  timeLeft: number;
  ended = false;
  /** Fallen helmets, waiting to be taken. */
  drops: Drop[] = [];
  private dropped = 0;
  /** What the mode is fought over. */
  readonly objective: Objective;
  /** Eliminations made for each side. */
  readonly teamScores: number[];
  /** Things that block people and shots but come and go, such as breakable crates. */
  extraSolids: Solid[] = [];
  /** Smoke clouds that bots cannot see through. */
  smokes: readonly Smoke[] = [];
  /** Places a bot may want to run to right now. */
  goals: { kind: BotGoal; position: Vec3 }[] = [];
  private readonly rng: () => number;

  constructor(
    readonly map: MapDefinition,
    readonly config: MatchConfig = FREE_FOR_ALL,
    seed = 1,
  ) {
    this.rng = createRng(seed);
    this.teamScores = Array.from({ length: Math.min(MAX_TEAMS, Math.max(2, config.teams ?? 2)) }, () => 0);
    this.timeLeft = config.durationSeconds;
    this.objective = createObjective(map, config.rules);
  }

  /** The most health this player can have. */
  healthOf(p: PlayerState): number {
    return this.config.maxHealth * p.vigor;
  }

  /** Makes one player the boss: the Overlord, far tougher, alone on the red side. */
  crown(id: string): void {
    const boss = this.players.get(id)!;
    this.objective.boss = id;
    boss.team = 1;
    boss.vigor = OBJECTIVES.bossHealth + OBJECTIVES.bossHealthEach * Math.max(0, this.players.size - 2);
    boss.health = this.healthOf(boss);
    boss.overlord = Infinity;
    boss.name = `Boss ${boss.name}`;
  }

  get solids(): Solid[] {
    return this.extraSolids.length ? [...this.map.solids, ...this.extraSolids] : this.map.solids;
  }

  /** True if the two are on the same side (and not the same player). */
  allies(a: PlayerState, b: PlayerState): boolean {
    return a !== b && a.team !== null && a.team === b.team;
  }

  /** Modes where the objective, not eliminations, decides. */
  private get scoresPoints(): boolean {
    return this.config.rules === 'hill' || this.config.rules === 'heist';
  }

  /** The match's own dice, so a seeded match always plays out the same. */
  random(): number {
    return this.rng();
  }

  /** Leaves a helmet on the floor to be taken. */
  dropHelmet(helmet: HelmetId, owner: string, position: Vec3, ttl: number): void {
    this.drops.push({ id: ++this.dropped, helmet, owner, position, ttl });
  }

  /** Eliminations by side, for team modes; each player alone otherwise. */
  score(p: PlayerState): number {
    if (p.team !== null) return this.teamScores[p.team]!;
    return this.scoresPoints ? p.points : p.kills;
  }

  /** Brings an eliminated outside player back when they choose to. */
  deploy(id: string): void {
    const p = this.players.get(id);
    if (p && !p.alive && !this.ended) this.spawn(p);
  }

  addPlayer(
    id: string,
    name: string,
    options: { isBot?: boolean; external?: boolean; team?: number | null; helmet?: HelmetId; loadout?: readonly WeaponId[] } = {},
  ): PlayerState {
    const helmet = options.helmet ?? HELMET_IDS[this.players.size % HELMET_IDS.length]!;
    const player: PlayerState = {
      id,
      name,
      helmet,
      isBot: options.isBot ?? false,
      external: options.external ?? false,
      team: options.team ?? null,
      chosen: options.loadout ? [...options.loadout] : [...LOADOUT],
      hurtBy: null,
      invulnerable: false,
      blind: 0,
      dealt: new Map(),
      took: new Map(),
      overlord: 0,
      sinceHurt: 0,
      meleeWait: 0,
      abilityWait: 0,
      home: helmet,
      points: 0,
      stack: [],
      banking: 0,
      vigor: 1,
      cloak: 0,
      slow: 0,
      rush: 0,
      guard: 0,
      guardTime: 0,
      move: createMoveState(vec3()),
      weapon: createWeaponState(0, modeLoadout(this.config.rules, options.loadout ?? LOADOUT)),
      yaw: 0,
      pitch: 0,
      health: this.config.maxHealth,
      alive: false,
      respawnTimer: 0,
      protection: 0,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      damageTaken: 0,
      streak: 0,
    };
    this.players.set(id, player);
    this.spawn(player);
    return player;
  }

  removePlayer(id: string): void {
    this.players.delete(id);
  }

  /** Players ordered best first. */
  standings(): PlayerState[] {
    // On the hill, points decide; everywhere else, eliminations.
    const main = (p: PlayerState) => (this.scoresPoints ? p.points : p.kills);
    return [...this.players.values()].sort((a, b) => main(b) - main(a) || b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name));
  }

  /** Events from things done outside a tick (a shock's damage), handed out on the next step. */
  readonly queued: MatchEvent[] = [];

  step(inputs: ReadonlyMap<string, InputCommand>, dt: number): MatchEvent[] {
    const events: MatchEvent[] = this.queued.splice(0, this.queued.length);
    if (this.ended) return events;

    // 1. Respawns and movement for everyone, so shots resolve against this tick's positions.
    const solids = this.solids;
    const shooters: { p: PlayerState; input: InputCommand }[] = [];
    const swingers: PlayerState[] = [];
    for (const p of this.players.values()) {
      if (!p.alive && p.external) {
        // The countdown runs; the player decides when to come back.
        p.respawnTimer = Math.max(0, p.respawnTimer - dt);
        continue;
      }
      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          this.spawn(p);
          events.push({ type: 'spawn', playerId: p.id });
        }
        continue;
      }
      p.overlord = Math.max(0, p.overlord - dt);
      if (p.id === this.objective.boss) p.overlord = Infinity;
      stepAbility(p, dt);
      p.blind = Math.max(0, p.blind - dt);
      if (p.external) {
        p.protection = Math.max(0, p.protection - dt);
        continue;
      }
      p.sinceHurt += dt;
      const recovery = this.config.recovery;
      if (recovery && p.sinceHurt >= recovery.delay) p.health = Math.min(this.healthOf(p), p.health + recovery.perSecond * dt);
      const input = sanitizeInput(inputs.get(p.id) ?? emptyInput(p.yaw));
      if (this.config.singleWeapon) input.slot = -1;
      p.yaw = input.yaw;
      p.pitch = input.pitch;
      p.protection = Math.max(0, p.protection - dt);

      const cfg = currentWeapon(p.weapon);
      if (input.burn) {
        const burned = burnHelmet(this, p);
        if (burned) {
          abilityImpulse(burned.ability, p.move, input);
          events.push(burned.event);
        }
      }
      if (input.ability) {
        const used = useAbility(this, p);
        if (used) {
          abilityImpulse(abilityOf(p), p.move, input);
          events.push(used);
        }
      }
      const moveEvents = stepMovement(p.move, input, solids, dt, {
        speedMultiplier:
          (input.ads ? cfg.adsMoveMultiplier : 1) * (p.overlord > 0 ? ITEM_RULES.speedFactor : 1) * (p.slow > 0 ? ABILITY_RULES.shockSlow : 1) * (p.rush > 0 ? ABILITY_RULES.rushSpeed : 1),
        canSprint: !input.ads && !input.fire,
      }, this.map.jumpPads, undefined, this.map.ladders);
      if (moveEvents.jumped || moveEvents.doubleJumped || moveEvents.slideStarted || moveEvents.launched || moveEvents.landed > 0) {
        events.push({ type: 'movement', playerId: p.id, events: moveEvents });
      }

        p.meleeWait = Math.max(0, p.meleeWait - dt);
      if (input.melee && p.meleeWait <= 0) {
        p.meleeWait = MELEE.cooldown;
        p.weapon.equip = Math.max(p.weapon.equip, MELEE.recover);
        p.protection = 0;
        p.cloak = 0;
        swingers.push(p);
        events.push({ type: 'swing', playerId: p.id });
      }

      const weaponEvents = stepWeapon(p.weapon, input, dt);
      if (weaponEvents.switched) events.push({ type: 'switch', playerId: p.id, weapon: currentWeapon(p.weapon).id });
      if (weaponEvents.reloadStarted) events.push({ type: 'reload', playerId: p.id, finished: false });
      if (weaponEvents.reloadFinished) events.push({ type: 'reload', playerId: p.id, finished: true });
      if (weaponEvents.fired && this.config.rules !== 'tools') {
        p.protection = 0;
        p.cloak = 0;
        shooters.push({ p, input });
      }
    }

    // 2. Resolve every shot before applying damage, so simultaneous eliminations trade fairly.
    const hits: { attacker: PlayerState; weapon: WeaponId | null; victimId: string; amount: number; crit: boolean }[] = [];
    for (const p of swingers) {
      const eye = vec3(p.move.position.x, p.move.position.y + eyeHeight(p.move), p.move.position.z);
      const victim = meleeReach(solids, eye, lookDirection(p.yaw, p.pitch), this.targetsOf(p), chestOf);
      if (victim) hits.push({ attacker: p, weapon: null, victimId: victim.id, amount: this.meleeDamage, crit: false });
    }
    for (const { p, input } of shooters) {
      const cfg = currentWeapon(p.weapon);
      const origin = vec3(p.move.position.x, p.move.position.y + eyeHeight(p.move), p.move.position.z);
      const targets = this.targetsOf(p);
      const moving = !p.move.grounded ? 1 : p.move.sliding ? 0.4 : clamp(horizontalSpeed(p.move) / MOVEMENT.sprintSpeed, 0, 1);
      const spread = (input.ads ? cfg.spreadAds : cfg.spreadHip) + p.weapon.bloom + cfg.movementSpread * moving;
      p.weapon.bloom = Math.min(cfg.bloomMax, p.weapon.bloom + cfg.bloomPerShot);

      const pellets = resolveShot(solids, targets, origin, lookDirection(p.yaw, p.pitch), cfg, spread, this.rng);
      events.push({ type: 'shot', playerId: p.id, weapon: cfg.id, origin, pellets });

      const byVictim = new Map<string, { amount: number; crit: boolean }>();
      for (const pellet of pellets) {
        if (!pellet.targetId) continue;
        const total = byVictim.get(pellet.targetId) ?? { amount: 0, crit: false };
        total.amount += pellet.damage;
        total.crit ||= pellet.crit;
        byVictim.set(pellet.targetId, total);
      }
      for (const [victimId, hit] of byVictim) hits.push({ attacker: p, weapon: cfg.id, victimId, ...hit });
    }

    for (const hit of hits) {
      const boost = hit.attacker.overlord > 0 ? ITEM_RULES.damageFactor : 1;
      const done = this.wound(hit.attacker.id, hit.victimId, hit.amount * boost, hit.crit, hit.weapon);
      events.push(...(hit.weapon ? done : byTool(done)));
    }

    this.reward(events);
    for (const p of this.players.values()) {
      if (p.alive && p.move.position.y < this.config.killPlaneY) this.eliminate(p, null, null, false, events);
    }

    stepDrops(this, dt, events);
    stepObjective(this, dt, events);
    stepHeist(this, dt, events);

    // 3. Win conditions.
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.objective.boss !== undefined) {
      const boss = this.players.get(this.objective.boss ?? '');
      if (boss && !boss.alive) this.teamScores[0] = this.config.scoreLimit;
      // Surviving to the end is the boss's win.
      else if (this.timeLeft <= 0) this.teamScores[1] = this.config.scoreLimit;
    }
    const standings = this.standings();
    const top = standings[0];
    const leader = standings.reduce<PlayerState | undefined>((best, p) => (!best || this.score(p) > this.score(best) ? p : best), undefined);
    if (top && leader && (this.score(leader) >= this.config.scoreLimit || this.timeLeft <= 0)) {
      this.ended = true;
      const winnerIds = standings
        .filter((p) => (leader.team === null ? this.score(p) === this.score(top) && p.deaths === top.deaths : p.team === leader.team))
        .map((p) => p.id);
      events.push({ type: 'ended', winnerIds });
    }
    return events;
  }

  /** Everyone a player's attacks can hit. */
  private targetsOf(p: PlayerState): HitTarget[] {
    return [...this.players.values()]
      .filter((t) => t !== p && t.alive && !this.allies(p, t))
      .map((t) => ({ id: t.id, position: t.move.position, height: playerHeight(t.move) }));
  }

  /** What a player carries right now. */
  loadoutFor(p: PlayerState): readonly WeaponId[] {
    return modeLoadout(this.config.rules, p.chosen);
  }

  get meleeDamage(): number {
    return this.config.rules === 'tools' ? MELEE.brawlDamage : MELEE.damage;
  }

  /** Number of players on each side. */
  private sizes(): number[] {
    const sizes = this.teamScores.map(() => 0);
    for (const o of this.players.values()) if (o.team !== null && o.team < sizes.length) sizes[o.team]!++;
    return sizes;
  }

  /** Whether moving one person from `from` to `to` would leave the sides more than one apart. */
  private uneven(from: number, to: number): boolean {
    const sizes = this.sizes();
    sizes[from]!--;
    sizes[to]!++;
    return Math.max(...sizes) - Math.min(...sizes) > 1;
  }

  /** The side a player moves to by default: the next one round, so with two sides it is the other one. */
  sideAfter(from: number): number {
    return (from + 1) % this.teamScores.length;
  }

  /** Whether this player may change to side `to` fairly: the sides stay even, or a bot can trade places. */
  canSwitch(id: string, to?: number): boolean {
    const p = this.players.get(id);
    if (!p || p.team === null || this.ended) return false;
    const target = to ?? this.sideAfter(p.team);
    if (target === p.team || target < 0 || target >= this.teamScores.length) return false;
    return !this.uneven(p.team, target) || [...this.players.values()].some((o) => o.isBot && o.team === target);
  }

  /**
   * Moves a player to side `to` (by default the next side) and brings them back at a fresh spawn. A
   * bot comes the other way if needed to keep the sides even. False if there is no fair way to do it.
   */
  switchTeam(id: string, to?: number): boolean {
    if (!this.canSwitch(id, to)) return false;
    const p = this.players.get(id)!;
    const from = p.team!;
    const target = to ?? this.sideAfter(from);
    if (this.uneven(from, target)) {
      const bot = [...this.players.values()].find((o) => o.isBot && o.team === target)!;
      bot.team = from;
      this.spawn(bot);
    }
    p.team = target;
    this.spawn(p);
    return true;
  }

  /** Applies damage from a player or the world, with any elimination that follows. */
  damage(attackerId: string | null, victimId: string, raw: number, crit = false, weapon: WeaponId | null = null): MatchEvent[] {
    const events = this.wound(attackerId, victimId, raw, crit, weapon);
    this.reward(events);
    return events;
  }

  /** A blow from a tool: damage like any other, remembered as such if it eliminates. */
  melee(attackerId: string, victimId: string): MatchEvent[] {
    return byTool(this.damage(attackerId, victimId, this.meleeDamage));
  }

  /** An elimination restores the attacker's full health, if they survived it. */
  private reward(events: MatchEvent[]): void {
    for (const event of events) {
      if (event.type !== 'eliminated' || !event.attackerId) continue;
      const attacker = this.players.get(event.attackerId);
      // The boss does not heal by eliminating: it would never fall.
      if (attacker?.alive && attacker.id !== this.objective.boss) attacker.health = this.healthOf(attacker);
    }
  }

  private wound(attackerId: string | null, victimId: string, raw: number, crit: boolean, weapon: WeaponId | null): MatchEvent[] {
    const events: MatchEvent[] = [];
    const victim = this.players.get(victimId);
    const attacker = (attackerId && this.players.get(attackerId)) || null;
    if (!victim?.alive || victim.protection > 0 || victim.invulnerable || this.ended || (attacker && this.allies(attacker, victim))) return events;
    const eased = attacker?.isBot && !victim.isBot ? (this.config.botDamage ?? 1) : 1;
    let incoming = Math.round(raw * eased);
    // A shield takes the blow first.
    const soaked = Math.min(victim.guard, incoming);
    victim.guard -= soaked;
    incoming -= soaked;
    const amount = Math.min(victim.health, incoming);
    victim.health -= amount;
    // Damage counts whether it went to the guard or to health, and never for hurting yourself.
    const landed = soaked + amount;
    if (landed > 0) {
      victim.damageTaken += landed;
      if (attacker && attacker !== victim) attacker.damageDealt += landed;
    }
    victim.sinceHurt = 0;
    // Being hurt starts banking again.
    if (landed > 0) victim.banking = 0;
    victim.hurtBy = attacker?.id ?? null;
    if (attacker && attacker !== victim && amount > 0) victim.took.set(attacker.id, (victim.took.get(attacker.id) ?? 0) + amount);
    events.push({ type: 'damage', attackerId: attacker?.id ?? victim.id, victimId, amount, crit });
    if (victim.health <= 0) {
      // Hurting yourself counts as a death for you and a point for nobody.
      this.eliminate(victim, this.leadingAttacker(victim, attacker === victim ? null : attacker), weapon, crit, events);
    }
    return events;
  }

  /**
   * Whoever dealt the most damage to this life gets the kill; a tie goes to whoever landed the last
   * blow. With no one on record, the last blow stands.
   */
  private leadingAttacker(victim: PlayerState, last: PlayerState | null): PlayerState | null {
    let best: PlayerState | null = null;
    let most = -1;
    for (const [id, dealt] of victim.took) {
      const p = this.players.get(id);
      if (!p || p === victim) continue;
      const isLast = p === last;
      if (dealt > most || (dealt === most && isLast)) {
        best = p;
        most = dealt;
      }
    }
    return best ?? last;
  }

  /** Gives up your life: pausing does this. It counts as a death and nobody's elimination. */
  private eliminate(
    victim: PlayerState,
    attacker: PlayerState | null,
    weapon: WeaponId | null,
    crit: boolean,
    events: MatchEvent[],
  ): void {
    victim.alive = false;
    victim.health = 0;
    victim.deaths++;
    victim.streak = 0;
    victim.respawnTimer = this.config.respawnDelay;
    if (attacker) {
      attacker.kills++;
      const bySides = !this.objective.hill && !this.objective.flags && this.objective.boss === undefined;
      if (attacker.team !== null && bySides) this.teamScores[attacker.team]!++;
      // A trade can credit a player who has just been eliminated; their new life starts at zero.
      if (attacker.alive) {
        attacker.streak++;
        if (this.config.rules !== 'tools' && evolve(attacker.weapon, tierFor(attacker.streak))) events.push({ type: 'evolve', playerId: attacker.id, tier: attacker.weapon.tier });
      }
    }
    events.push({ type: 'eliminated', attackerId: attacker?.id ?? null, victimId: victim.id, weapon, crit });
    // The helmet stays behind. The Overlord's is not for taking.
    if (this.config.rules === 'heist') scatter(this, victim);
    else if (victim.id !== this.objective.boss && this.config.rules !== 'boss' && this.config.helmetDrops !== false) {
      this.dropHelmet(victim.helmet, victim.id, { ...victim.move.position }, OBJECTIVES.stealSeconds);
    }
  }

  private spawn(p: PlayerState): void {
    const spawn = this.pickSpawn(p);
    p.move = createMoveState(spawn.position);
    p.move.grounded = true;
    p.weapon = createWeaponState(p.weapon.slot < this.loadoutFor(p).length ? p.weapon.slot : 0, this.loadoutFor(p));
    p.yaw = spawn.yaw;
    p.pitch = 0;
    p.helmet = p.home;
    p.health = this.healthOf(p);
    p.alive = true;
    p.respawnTimer = 0;
    p.protection = this.config.spawnProtection;
    p.streak = 0;
    p.overlord = 0;
    p.sinceHurt = 0;
    p.meleeWait = 0;
    p.abilityWait = 0;
    p.cloak = p.slow = p.rush = p.guard = p.guardTime = 0;
    p.hurtBy = null;
    p.took = new Map();
  }

  /** Prefers spawns far from living enemies and out of their sight, with a little randomness. */
  pickSpawn(forPlayer: PlayerState): SpawnPoint {
    const enemies = [...this.players.values()].filter((p) => p !== forPlayer && p.alive && !this.allies(forPlayer, p));
    const scored = this.map.spawns.map((spawn) => {
      const eye = vec3(spawn.position.x, spawn.position.y + MOVEMENT.standEye, spawn.position.z);
      let nearest = 100;
      let seen = false;
      for (const e of enemies) {
        const d = distance(spawn.position, e.move.position);
        nearest = Math.min(nearest, d);
        const enemyEye = vec3(e.move.position.x, e.move.position.y + eyeHeight(e.move), e.move.position.z);
        if (d < 40 && hasLineOfSight(this.map.solids, eye, enemyEye)) seen = true;
      }
      return { spawn, score: nearest - (seen ? 30 : 0) - (nearest < 6 ? 100 : 0) };
    });
    scored.sort((a, b) => b.score - a.score);
    const pool = scored.slice(0, 3).filter((s) => s.score >= scored[0]!.score - 15);
    return pool[Math.floor(this.rng() * pool.length)]!.spawn;
  }
}

/** Never let malformed numbers into the simulation (matters once inputs arrive over the network). */
export function sanitizeInput(input: InputCommand): InputCommand {
  const num = (v: number, min: number, max: number) => (Number.isFinite(v) ? clamp(v, min, max) : 0);
  return {
    moveX: num(input.moveX, -1, 1),
    moveZ: num(input.moveZ, -1, 1),
    yaw: Number.isFinite(input.yaw) ? input.yaw : 0,
    pitch: num(input.pitch, -1.55, 1.55),
    jump: input.jump === true,
    sprint: input.sprint === true,
    crouch: input.crouch === true,
    fire: input.fire === true,
    ads: input.ads === true,
    reload: input.reload === true,
    ability: input.ability === true,
    burn: input.burn === true,
    melee: input.melee === true,
    slot: Number.isInteger(input.slot) ? input.slot : -1,
  };
}
