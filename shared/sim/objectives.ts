import { HEIST, OBJECTIVES as O } from '../game-config/match';
import { warlordOf, type Compactor } from './heist';
import type { HelmetId, Vec3 } from '../types';
import { vec3 } from './math';
import type { Match, MatchEvent, PlayerState } from './match';
import type { MapDefinition } from './world';

/** A helmet lying where its wearer fell, there to be taken. */
export interface Drop {
  id: number;
  helmet: HelmetId;
  owner: string;
  position: Vec3;
  /** Seconds left before it is gone. */
  ttl: number;
}

export interface Flag {
  team: number;
  home: Vec3;
  position: Vec3;
  carrier: string | null;
  /** Seconds until a dropped helmet goes home by itself; 0 while home or carried. */
  away: number;
}

/** What a mode is fought over, if anything. */
export interface Objective {
  /** King of the Hill: the circle, and who holds it alone (a player, or a side as "team:0"). */
  hill?: { position: Vec3; holder: string | null };
  /** Capture the Helmet: one per side. */
  flags?: Flag[];
  /** Boss battle: who the boss is. */
  boss?: string | null;
  /** Helmet Heist: where stacks are banked. */
  compactor?: Compactor;
}

export type ObjectiveEvent = Extract<MatchEvent, { type: 'steal' | 'evolve' | 'objective' }>;

const near = (a: Vec3, b: Vec3, reach: number) => Math.hypot(a.x - b.x, a.z - b.z) < reach && Math.abs(a.y - b.y) < 2;

/** The open ground point of the map's routes nearest to a spot. */
function ground(map: MapDefinition, x: number, z: number): Vec3 {
  const floor = map.nav.filter((n) => Math.abs(n.position.y) < 0.2);
  const best = (floor.length ? floor : map.nav).reduce((a, b) => (Math.hypot(b.position.x - x, b.position.z - z) < Math.hypot(a.position.x - x, a.position.z - z) ? b : a));
  return { ...best.position };
}

export function createObjective(map: MapDefinition, rules: string | undefined): Objective {
  if (!map.nav.length) return {};
  if (rules === 'heist') return { compactor: { position: ground(map, ...map.modeSpots.hill), open: 0, next: HEIST.firstAt } };
  if (rules === 'hill') return { hill: { position: ground(map, ...map.modeSpots.hill), holder: null } };
  if (rules === 'capture') {
    return {
      flags: map.modeSpots.bases.map(([x, z], team) => {
        const home = ground(map, x, z);
        return { team, home, position: vec3(home.x, home.y, home.z), carrier: null, away: 0 };
      }),
    };
  }
  return rules === 'boss' ? { boss: null } : {};
}

/** Helmets on the ground: they fade, and whoever walks over one puts it on. */
export function stepDrops(match: Match, dt: number, events: MatchEvent[]): void {
  const heist = match.config.rules === 'heist';
  for (const drop of [...match.drops]) {
    drop.ttl -= dt;
    const taker =
      drop.ttl > 0
        ? [...match.players.values()].find(
            (p) =>
              p.alive && p.id !== match.objective.boss && near(p.move.position, drop.position, O.stealReach) &&
              // In a heist anything on the floor goes on your stack, your own included.
              (heist ? p.stack.length < HEIST.maxStack : p.id !== drop.owner && p.helmet !== drop.helmet) &&
              // Auto-pick takes it on contact; with auto-pick off, you must press interact over it.
              (p.autoPick !== false || p.wantsPickup === true),
          )
        : undefined;
    if (taker && heist) {
      taker.stack.push({ helmet: drop.helmet, owner: drop.owner });
      events.push({ type: 'steal', playerId: taker.id, from: drop.owner, helmet: drop.helmet });
    } else if (taker) {
      taker.helmet = drop.helmet;
      // The stolen ability is soon ready to try.
      taker.abilityWait = Math.min(taker.abilityWait, O.stolenWait);
      events.push({ type: 'steal', playerId: taker.id, from: drop.owner, helmet: drop.helmet });
    }
    if (taker || drop.ttl <= 0) match.drops.splice(match.drops.indexOf(drop), 1);
  }
}

export function stepObjective(match: Match, dt: number, events: MatchEvent[]): void {
  const { hill, flags } = match.objective;
  if (hill) {
    const inside = [...match.players.values()].filter((p) => p.alive && near(p.move.position, hill.position, O.hillRadius));
    const sides = new Set(inside.map((p) => (p.team === null ? p.id : `team:${p.team}`)));
    // Nobody scores while it is contested.
    const holder = sides.size === 1 ? [...sides][0]! : null;
    if (holder !== hill.holder) {
      hill.holder = holder;
      if (holder) events.push({ type: 'objective', action: 'held', playerId: inside[0]!.id, team: inside[0]!.team });
    }
    if (holder) {
      const first = inside[0]!;
      const before = Math.floor(match.score(first));
      if (first.team === null) first.points += dt;
      else match.teamScores[first.team]! += dt;
      // The clock stops at the limit rather than creeping past it.
      if (Math.floor(match.score(first)) > before && first.team !== null) match.teamScores[first.team] = Math.min(match.config.scoreLimit, match.teamScores[first.team]!);
    }
  }
  for (const flag of flags ?? []) {
    const carrier = flag.carrier ? match.players.get(flag.carrier) : undefined;
    if (flag.carrier) {
      if (!carrier?.alive) {
        flag.carrier = null;
        flag.away = O.flagReturn;
        events.push({ type: 'objective', action: 'dropped', playerId: carrier?.id ?? '', team: flag.team });
        continue;
      }
      flag.position = { ...carrier.move.position };
      const own = flags!.find((f) => f.team === carrier.team)!;
      // You can only score while your own helmet is safe at home.
      if (!own.carrier && own.away === 0 && near(carrier.move.position, own.home, O.flagReach)) {
        match.teamScores[carrier.team!]!++;
        reset(flag);
        events.push({ type: 'objective', action: 'scored', playerId: carrier.id, team: carrier.team });
      }
      continue;
    }
    if (flag.away > 0) {
      flag.away = Math.max(0, flag.away - dt);
      if (flag.away === 0) {
        reset(flag);
        events.push({ type: 'objective', action: 'returned', playerId: '', team: flag.team });
        continue;
      }
    }
    for (const p of match.players.values()) {
      if (!p.alive || p.team === null || !near(p.move.position, flag.position, O.flagReach)) continue;
      if (p.team !== flag.team) {
        flag.carrier = p.id;
        flag.away = 0;
        p.cloak = 0;
        events.push({ type: 'objective', action: 'taken', playerId: p.id, team: flag.team });
        break;
      }
      if (flag.away > 0) {
        reset(flag);
        events.push({ type: 'objective', action: 'returned', playerId: p.id, team: flag.team });
        break;
      }
    }
  }
}

function reset(flag: Flag): void {
  flag.carrier = null;
  flag.away = 0;
  flag.position = { ...flag.home };
}

/** Where a bot should head to serve the objective, if there is one. */
export function objectiveFor(match: Match, me: PlayerState): Vec3 | null {
  const { hill, flags, boss, compactor } = match.objective;
  if (hill) return hill.position;
  if (compactor) return heistGoal(match, me);
  if (flags && me.team !== null) {
    const mine = flags.find((f) => f.team === me.team)!;
    const theirs = flags.find((f) => f.team !== me.team)!;
    if (theirs.carrier === me.id) return mine.home;
    if (mine.carrier || mine.away > 0) return mine.position;
    return theirs.position;
  }
  if (boss && me.id !== boss) return match.players.get(boss)?.move.position ?? null;
  return null;
}

/** How many helmets this one likes to carry before banking: its own temperament. */
export function banksAt(id: string): number {
  const [low, high] = HEIST.botBank;
  return low + ([...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % (high - low + 1));
}

/** Whether a bot should be on the compactor, or making for it, right now. */
export function wantsToBank(match: Match, me: PlayerState): boolean {
  const compactor = match.objective.compactor;
  if (!compactor || compactor.open <= 0 || !me.stack.length) return false;
  // Late on, anything is worth saving.
  return me.stack.length >= banksAt(me.id) || match.timeLeft < HEIST.every;
}

/** Bank when loaded, otherwise pick helmets up, otherwise go for the Warlord. */
function heistGoal(match: Match, me: PlayerState): Vec3 | null {
  if (wantsToBank(match, me)) return match.objective.compactor!.position;
  const span = (at: Vec3) => Math.hypot(at.x - me.move.position.x, at.z - me.move.position.z);
  const loose = [...match.drops].sort((a, b) => span(a.position) - span(b.position))[0];
  if (loose && span(loose.position) < 30) return loose.position;
  const warlord = warlordOf(match.players.values());
  return warlord && warlord.id !== me.id ? warlord.move.position : null;
}
