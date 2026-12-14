import { objectiveFor, wantsToBank } from './objectives';
import type { BotDifficulty } from '../game-config/match';
import { BOT_NORMAL, OBJECTIVES, BOT_FAIRNESS, HEIST } from '../game-config/match';
import { smokeBlocks } from './grenades';
import { currentWeapon, hasAmmo, outOfAmmo } from './weapons';
import { emptyInput, type InputCommand, type Vec3 } from '../types';
import { clamp, createRng, distance, wrapAngle } from './math';
import { eyeHeight, playerHeight } from './movement';
import type { BotGoal, Match, PlayerState } from './match';
import { hasLineOfSight, type Ladder, type NavNode } from './world';
import { MELEE } from '../game-config/melee';
import { ABILITY_RULES } from '../game-config/abilities';
import { abilityOf } from './abilities';

/**
 * Bots produce InputCommands exactly like a human, so they obey the same rules.
 * They roam the navigation graph and fight whatever they can see.
 */
/** A mode where bots go to a spot on the map (the hill or a flag) instead of only fighting. */
const playsObjective = (match: Match, me: PlayerState) => !!(match.objective.hill || match.objective.flags) || wantsToBank(match, me);

/** Standing inside the King of the Hill circle. */
const onHill = (match: Match, me: PlayerState) =>
  (!!match.objective.hill && distance(me.move.position, match.objective.hill.position) < OBJECTIVES.hillRadius - 1) ||
  (wantsToBank(match, me) && distance(me.move.position, match.objective.compactor!.position) < HEIST.radius - 1);

/** Which player each bot in a match is going for. */
const claims = new WeakMap<Match, Map<string, string>>();

/** Whether enough other bots are already on this player. */
function crowded(match: Match, botId: string, target: PlayerState): boolean {
  if (target.vigor > 1) return false;
  let others = 0;
  for (const [bot, on] of claims.get(match) ?? []) if (bot !== botId && on === target.id && match.players.get(bot)?.alive) others++;
  return others >= BOT_FAIRNESS.maxOnOne;
}

export class BotController {
  private readonly rng: () => number;
  private path: NavNode[] = [];
  /** The world direction the route is heading this tick, if it is moving. */
  private wish: { x: number; z: number } | null = null;
  private targetId: string | null = null;
  private seenFor = 0;
  private lostFor = 0;
  private strafe = 1;
  /** Closing in to use the tool. */
  private charging = false;
  private strafeTimer = 0;
  private errorYaw = 0;
  private errorPitch = 0;
  private errorTimer = 0;
  private stuckTimer = 0;
  private lastPosition: Vec3 | null = null;
  private yaw: number | null = null;
  private pitch = 0;
  private triggerTimer = 0;
  private burstClock = 0;
  private headShot = false;
  /** Shots still to be sent wide of a newly spotted enemy, and to which side. */
  private warnLeft = 0;
  private warnSide = 1;
  private lastSeen: Vec3 | null = null;
  private lastHealth = Infinity;
  private detour = false;
  /** The ladder being climbed right now, which way, and for how long. */
  private climbing: { ladder: Ladder; up: boolean; time: number } | null = null;
  /** The enemy in sight right now, if any. */
  engaging: PlayerState | null = null;

  constructor(
    readonly playerId: string,
    seed: number,
    private readonly difficulty: BotDifficulty = BOT_NORMAL,
  ) {
    this.rng = createRng(seed);
  }

  update(match: Match, dt: number): InputCommand {
    const me = match.players.get(this.playerId);
    if (!me?.alive) {
      claims.get(match)?.delete(this.playerId);
      this.path = [];
      this.targetId = null;
      this.yaw = null;
      this.lastPosition = null;
      this.lastSeen = null;
      this.detour = false;
      this.climbing = null;
      this.engaging = null;
      return emptyInput();
    }
    this.yaw ??= me.yaw;
    const input = emptyInput(this.yaw);

    // A ladder is finished before anything else: turning to fight half-way would mean falling off.
    if (this.climbing) {
      this.engaging = null;
      this.climb(me, input, dt);
      input.yaw = this.yaw;
      input.pitch = this.pitch;
      return input;
    }

    this.notice(match, me);
    const target = this.acquireTarget(match, me, dt);
    this.engaging = target;
    const dry = match.config.rules !== 'tools' && outOfAmmo(me.weapon);
    // Wounded or out of ammo: go and find what is missing.
    const hurting = (me.health < this.difficulty.retreatHealth && match.goals.some((g) => g.kind === 'health')) || (dry && match.goals.some((g) => g.kind === 'ammo'));
    if (target && !hurting && playsObjective(match, me)) {
      // Run and gun: keep heading for the objective while shooting, as the retreat below does.
      const run = emptyInput(this.yaw);
      this.wish = null;
      this.roam(match, me, run, dt);
      const wish = this.wish as { x: number; z: number } | null;
      // Fighting drops the route so it is planned afresh afterwards; running and gunning keeps it.
      const kept = this.path;
      this.fight(match, me, target, input, dt);
      this.path = kept;
      if (wish) {
        // Turn the world direction of the route into input for the aim we now hold (the inverse of movement's own mapping).
        const sin = Math.sin(this.yaw!);
        const cos = Math.cos(this.yaw!);
        input.moveX = wish.x * cos - wish.z * sin;
        input.moveZ = -wish.x * sin - wish.z * cos;
      }
      input.jump ||= run.jump;
      input.sprint = run.sprint;
    } else if (target && !hurting) {
      this.fight(match, me, target, input, dt);
    } else if (target) {
      // Run for health while still shooting back.
      const retreat = emptyInput(this.yaw);
      this.roam(match, me, retreat, dt);
      const heading = this.yaw;
      this.fight(match, me, target, input, dt);
      // Turn the route's heading into forward and sideways input relative to the new aim.
      const turn = wrapAngle(heading - this.yaw);
      input.moveZ = Math.cos(turn) * retreat.moveZ;
      input.moveX = -Math.sin(turn) * retreat.moveZ;
      input.jump ||= retreat.jump;
    } else if (onHill(match, me)) {
      // Holding the circle: stay in it and fight whoever comes, rather than wandering off it.
      this.path = [];
    } else {
      if (hurting && !this.detour) {
        this.path = [];
        this.detour = true;
      }
      this.roam(match, me, input, dt);
    }
    if (!hurting) this.detour = false;

    input.yaw = this.yaw;
    input.pitch = this.pitch;
    return input;
  }

  /** Being shot gives away where the shooter is. */
  private notice(match: Match, me: PlayerState): void {
    if (me.health < this.lastHealth && me.hurtBy && !this.targetId) {
      const attacker = match.players.get(me.hurtBy);
      if (attacker?.alive) {
        const dx = attacker.move.position.x - me.move.position.x;
        const dz = attacker.move.position.z - me.move.position.z;
        // Snap round part of the way; better bots turn further.
        const turn = wrapAngle(Math.atan2(-dx, -dz) - this.yaw!);
        this.yaw! += clamp(turn, -this.difficulty.turnSpeed * 0.25, this.difficulty.turnSpeed * 0.25);
        this.lastSeen = { ...attacker.move.position };
        if (this.difficulty.chases) this.path = [];
      }
    }
    this.lastHealth = me.health;
  }

  private acquireTarget(match: Match, me: PlayerState, dt: number): PlayerState | null {
    const eye = { x: me.move.position.x, y: me.move.position.y + eyeHeight(me.move), z: me.move.position.z };
    let best: PlayerState | null = null;
    let bestScore = Infinity;
    for (const other of match.players.values()) {
      if (other === me || !other.alive || match.allies(me, other)) continue;
      const d = distance(me.move.position, other.move.position);
      if (d > this.difficulty.sightRange || crowded(match, this.playerId, other)) continue;
      if (other.cloak > 0 && d > ABILITY_RULES.cloakSight) continue;
      const chest = { ...other.move.position, y: other.move.position.y + playerHeight(other.move) * 0.6 };
      if (!hasLineOfSight(match.solids, eye, chest) || smokeBlocks(match.smokes, eye, chest)) continue;
      // Only notice distant players that are roughly in front.
      const bearing = Math.atan2(-(chest.x - eye.x), -(chest.z - eye.z));
      if (d > 8 && other.id !== this.targetId && Math.abs(wrapAngle(bearing - this.yaw!)) > 1.9) continue;
      const score = d - (other.id === this.targetId ? 8 : 0);
      if (score < bestScore) {
        best = other;
        bestScore = score;
      }
    }
    if (best) {
      if (best.id !== this.targetId) {
        this.seenFor = 0;
        this.warnLeft = BOT_FAIRNESS.warnShots;
        this.warnSide = this.rng() < 0.5 ? -1 : 1;
      }
      this.targetId = best.id;
      let mine = claims.get(match);
      if (!mine) claims.set(match, (mine = new Map()));
      mine.set(this.playerId, best.id);
      this.seenFor += dt;
      this.lostFor = 0;
      this.lastSeen = { ...best.move.position };
    } else {
      this.lostFor += dt;
      if (this.lostFor > 0.6) {
        // Plan afresh toward where they went.
        if (this.targetId && this.difficulty.chases) this.path = [];
        this.targetId = null;
        this.seenFor = 0;
        claims.get(match)?.delete(this.playerId);
      }
    }
    return best;
  }

  private fight(match: Match, me: PlayerState, target: PlayerState, input: InputCommand, dt: number): void {
    const d = this.difficulty;
    const from = me.move.position;
    const to = target.move.position;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const flat = Math.hypot(dx, dz);

    this.errorTimer -= dt;
    if (this.errorTimer <= 0) {
      this.errorTimer = 0.25 + this.rng() * 0.25;
      const settle = clamp((this.seenFor - d.reactionTime) / d.settleTime, 0, 1);
      const size = (d.aimErrorStart + (d.aimErrorSettled - d.aimErrorStart) * settle) * (match.eased.has(target.id) ? BOT_FAIRNESS.mercyError : 1);
      this.errorYaw = (this.rng() - 0.5) * 2 * size;
      this.errorPitch = (this.rng() - 0.5) * size;
      this.headShot = this.rng() < d.headAim;
    }
    const aimHeight = this.headShot ? 0.82 : 0.5;
    const dy = to.y + playerHeight(target.move) * aimHeight - (from.y + eyeHeight(me.move));
    const warning = this.warnLeft > 0 ? this.warnSide * Math.atan2(BOT_FAIRNESS.warnMiss, Math.max(2, flat)) : 0;
    const wantYaw = Math.atan2(-dx, -dz) + this.errorYaw + warning;
    const wantPitch = Math.atan2(dy, flat) + this.errorPitch;
    const maxTurn = d.turnSpeed * dt;
    this.yaw! += clamp(wrapAngle(wantYaw - this.yaw!), -maxTurn, maxTurn);
    this.pitch += clamp(wantPitch - this.pitch, -maxTurn, maxTurn);

    // The pistol covers the ranges the primary is bad at.
    if (!match.config.singleWeapon && me.weapon.loadout.length > 1) {
      const primary = me.weapon.loadout[0];
      const awkward =
        primary === 'boomstick' || primary === 'thumper' ? flat > (me.weapon.slot === 1 ? 12 : 17) : primary === 'longshot' || primary === 'eagle' ? flat < (me.weapon.slot === 1 ? 10 : 7) : false;
      const slot = awkward && me.weapon.loadout.length > 1 ? 1 : 0;
      // An empty gun is no use, however well it suits the range.
      const loaded = hasAmmo(me.weapon, slot) ? slot : 1 - slot;
      if (loaded !== me.weapon.slot && me.weapon.reload <= 0 && hasAmmo(me.weapon, loaded)) input.slot = loaded;
    }

    const aimed = Math.abs(wrapAngle(wantYaw - this.yaw!)) < 0.12;
    const held = currentWeapon(me.weapon);
    this.triggerTimer -= dt;
    // Short bursts keep the spread small; up close there is no need to hold back.
    this.burstClock = (this.burstClock + dt) % (d.burst + d.pause);
    if (this.seenFor >= d.reactionTime && aimed) {
      if (held.automatic) {
        input.fire = flat < 9 || this.burstClock < d.burst;
      } else if (this.triggerTimer <= 0) {
        input.fire = true;
        // Pull again soon after the weapon is ready; slower for weaker bots.
        this.triggerTimer = held.fireInterval + d.pause * (0.3 + this.rng() * 0.5);
      }
    }
    input.ads = held.id === 'longshot';
    // Count the wide ones as they leave the gun.
    if (input.fire && this.warnLeft > 0 && me.weapon.cooldown <= dt && me.weapon.reload <= 0) this.warnLeft--;
    // With nothing left to fire, a bot fights with its tool, as in a brawl.
    const brawl = match.config.rules === 'tools' || outOfAmmo(me.weapon);
    if (brawl) {
      input.fire = input.ads = false;
      this.charging = true;
    }
    // Each ability when it makes sense for it.
    if (me.abilityWait <= 0 && this.seenFor >= d.reactionTime) {
      const use = {
        dash: flat > 7 || me.health < 50,
        shield: me.health < 90,
        cloak: me.health < 60,
        shock: flat < ABILITY_RULES.shockRadius,
        boost: flat < 12 && me.move.grounded,
        // Bots keep their helmet's own ability; these are here so every ability has an answer.
        mend: me.health < 60,
        rush: flat > 7,
        leap: flat > 10 && me.move.grounded,
      }[abilityOf(me)];
      if (use && this.rng() < d.ability) input.ability = true;
    }
    // Close enough to strike: sometimes the tool instead of the gun.
    if (this.seenFor >= d.reactionTime && flat < MELEE.range - 0.3 && Math.abs(to.y - from.y) < 1 && me.meleeWait <= 0 && this.rng() < (brawl ? d.melee * 4 : d.melee)) {
      input.melee = true;
      input.fire = false;
    }

    // Dodge from side to side, reversing at once when something is in the way.
    this.strafeTimer -= dt;
    const blocked = Math.hypot(me.move.velocity.x, me.move.velocity.z) < 1 && this.seenFor > 0.4;
    if (this.strafeTimer <= 0 || (blocked && this.strafeTimer < 0.35)) {
      this.strafe = blocked ? -this.strafe : this.rng() < 0.5 ? -1 : 1;
      this.strafeTimer = 0.4 + this.rng() * 0.8;
      // Now and then a nearby enemy is worth rushing.
      this.charging = flat < 8 && this.rng() < d.melee * 2.5;
    }
    input.moveX = this.strafe * d.dodge;
    input.moveZ = brawl ? (flat > 1.5 ? 1 : 0) : this.charging && flat < 8 ? (flat > 1.5 ? 1 : 0) : flat > 16 ? 0.8 : flat < 5 ? -0.7 : 0;
    input.jump = this.rng() < d.jumpiness;
    this.path = [];
  }

  private roam(match: Match, me: PlayerState, input: InputCommand, dt: number): void {
    const pos = me.move.position;
    const nav = match.map.nav;
    if (this.path.length === 0) this.path = this.planPath(match, me);
    const node = this.path[0];
    if (!node || nav.length === 0) return;
    const dx = node.position.x - pos.x;
    const dz = node.position.z - pos.z;
    if (Math.hypot(dx, dz) < 1.2 && Math.abs(node.position.y - pos.y) < 1.5) {
      this.path.shift();
      this.grab(match, node, this.path[0]);
      return;
    }
    const wantYaw = Math.atan2(-dx, -dz);
    const flat = Math.hypot(dx, dz);
    this.wish = flat > 1e-6 ? { x: dx / flat, z: dz / flat } : null;
    const turn = this.difficulty.turnSpeed * dt * 1.5;
    this.yaw! += clamp(wrapAngle(wantYaw - this.yaw!), -turn, turn);
    this.pitch *= 0.9;
    const off = Math.abs(wrapAngle(wantYaw - this.yaw!));
    input.moveZ = off < 1.2 ? 1 : 0;
    input.sprint = off < 0.3;

    this.stuckTimer += dt;
    if (this.stuckTimer > 0.8) {
      if (this.lastPosition && distance(this.lastPosition, pos) < 0.6) {
        input.jump = true;
        this.path = [];
      }
      this.lastPosition = { ...pos };
      this.stuckTimer = 0;
    }
    const held = me.weapon.slot;
    if (me.weapon.ammo[held]! < Math.min(8, currentWeapon(me.weapon).magazine)) input.reload = true;
    const other = me.weapon.loadout.findIndex((_, slot) => hasAmmo(me.weapon, slot));
    if (!hasAmmo(me.weapon, held) && other >= 0) input.slot = other;
  }

  /** If the next leg of the route is a ladder, start climbing it. */
  private grab(match: Match, from: NavNode, to: NavNode | undefined): void {
    if (!to) return;
    const ladder = match.map.ladders.find((l) => [`${l.id}-foot`, `${l.id}-top`].includes(from.id) && [`${l.id}-foot`, `${l.id}-top`].includes(to.id));
    if (ladder && from.id !== to.id) this.climbing = { ladder, up: to.id.endsWith('-top'), time: 0 };
  }

  /** Up: face the wall and push into it. Down: back out over the edge. Either way, stay in the middle. */
  private climb(me: PlayerState, input: InputCommand, dt: number): void {
    const { ladder, up } = this.climbing!;
    const { facing, position, top } = ladder;
    const p = me.move.position;
    const out = (p.x - position.x) * facing.x + (p.z - position.z) * facing.z;
    const done = up ? out < -1 && p.y > top - 0.8 && me.move.grounded : p.y < 0.2 && me.move.grounded;
    this.climbing!.time += dt;
    if (done || this.climbing!.time > 9) {
      this.climbing = null;
      if (done) this.path.shift();
      else this.path = [];
      this.lastPosition = null;
      return;
    }
    // Aim a little beyond the ladder along its middle line.
    const reach = up ? -1.8 : 1.8;
    const tx = position.x + facing.x * reach;
    const tz = position.z + facing.z * reach;
    const want = Math.atan2(-(tx - p.x), -(tz - p.z));
    const turn = Math.max(this.difficulty.turnSpeed, 6) * dt;
    this.yaw! += clamp(wrapAngle(want - this.yaw!), -turn, turn);
    this.pitch *= 0.9;
    input.moveZ = Math.abs(wrapAngle(want - this.yaw!)) < 0.6 ? 1 : 0;
  }

  /** Breadth-first route from the nearest node to a random node (biased toward other players). */
  private planPath(match: Match, me: PlayerState): NavNode[] {
    const nav = match.map.nav;
    if (nav.length === 0) return [];
    const byId = new Map(nav.map((n) => [n.id, n]));
    const nearestTo = (p: Vec3, from: readonly NavNode[] = nav) =>
      from.reduce((best, n) => {
        const score = (q: NavNode) => distance(q.position, p) + Math.abs(q.position.y - p.y) * 4;
        return score(n) < score(best) ? n : best;
      });
    // Set off from the nearest point that can be walked to straight, not one behind a crate.
    const knee = (p: Vec3) => ({ x: p.x, y: p.y + 0.6, z: p.z });
    const open = nav.filter((n) => distance(n.position, me.move.position) < 16 && Math.abs(n.position.y - me.move.position.y) < 1.5 && hasLineOfSight(match.solids, knee(me.move.position), knee(n.position)));
    const start = nearestTo(me.move.position, open.length ? open : nav);
    const others = [...match.players.values()].filter((p) => p !== me && p.alive && !match.allies(me, p));
    const hunted = others[Math.floor(this.rng() * others.length)];
    const closest = (kind: BotGoal) =>
      match.goals
        .filter((g) => g.kind === kind)
        .sort((a, b) => distance(a.position, me.move.position) - distance(b.position, me.move.position))[0];
    const health = me.health < this.difficulty.retreatHealth ? closest('health') : undefined;
    // Running low on everything is reason enough to restock; empty makes it urgent.
    const ammo = me.weapon.loadout.every((_, slot) => me.weapon.reserve[slot] === 0) ? closest('ammo') : undefined;
    const golden = this.rng() < 0.35 ? closest('golden') : undefined;
    const remembered = this.difficulty.chases ? this.lastSeen : null;
    this.lastSeen = null;
    // Most of the time the mode's objective comes first.
    // In a mode with a spot to hold or capture, that comes first; in the others, most of the time.
    const objective = (playsObjective(match, me) ? true : this.rng() < 0.75) ? objectiveFor(match, me) : null;
    // Team battle has no spot to hold, so a bot on a side goes after the other side rather than wandering.
    const teamHunt = me.team !== null && !playsObjective(match, me) && hunted ? hunted.move.position : null;
    const wanted = health?.position ?? ammo?.position ?? objective ?? remembered ?? teamHunt ?? golden?.position ?? (hunted && this.rng() < 0.7 ? hunted.move.position : null);
    const goal = wanted ? nearestTo(wanted) : nav[Math.floor(this.rng() * nav.length)]!;

    const parent = new Map<string, string | null>([[start.id, null]]);
    const queue = [start];
    while (queue.length > 0) {
      const n = queue.shift()!;
      if (n === goal) break;
      for (const id of n.links) {
        if (parent.has(id)) continue;
        parent.set(id, n.id);
        queue.push(byId.get(id)!);
      }
    }
    if (!parent.has(goal.id)) return [start];
    const path: NavNode[] = [];
    for (let id: string | null = goal.id; id; id = parent.get(id) ?? null) path.unshift(byId.get(id)!);
    // Already at the goal: wander to a neighbour instead of standing still.
    if (path.length === 1 && distance(start.position, me.move.position) < 1.5 && start.links.length) {
      return [byId.get(start.links[Math.floor(this.rng() * start.links.length)]!)!];
    }
    return path;
  }
}
