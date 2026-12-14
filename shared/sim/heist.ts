/**
 * Helmet Heist: helmets you take stack on your head, and only count once you bank them at the
 * Scrap Compactor. Fall first and the whole stack scatters.
 */
import { HEIST } from '../game-config/match';
import type { HelmetId, Vec3 } from '../types';
import type { Match, MatchEvent, PlayerState } from './match';
import { distance, vec3 } from './math';

/** A helmet carried on top of your own, and whose it was. */
export interface Stacked {
  helmet: HelmetId;
  owner: string;
}

export interface Compactor {
  position: Vec3;
  /** Seconds it stays open; 0 while shut. */
  open: number;
  /** Seconds until it opens again; 0 while open. */
  next: number;
}

/** What banking a stack is worth: taking your own helmet back counts double. */
export const stackValue = (p: Pick<PlayerState, 'id' | 'stack'>) => p.stack.reduce((sum, s) => sum + (s.owner === p.id ? HEIST.ownValue : 1), 0);

/** Whoever carries the tallest stack, once it is tall enough to matter. Nobody on a tie. */
export function warlordOf(players: Iterable<PlayerState>): PlayerState | null {
  let best: PlayerState | null = null;
  let tied = false;
  for (const p of players) {
    if (!p.alive || p.stack.length < HEIST.warlordStack) continue;
    if (!best || p.stack.length > best.stack.length) [best, tied] = [p, false];
    else if (p.stack.length === best.stack.length) tied = true;
  }
  return tied ? null : best;
}

/** Puts a fallen player's own helmet and everything they carried on the floor around them. */
export function scatter(match: Match, victim: PlayerState): void {
  const loot: Stacked[] = [{ helmet: victim.helmet, owner: victim.id }, ...victim.stack];
  victim.stack = [];
  victim.banking = 0;
  loot.forEach((item, i) => {
    // The first stays where you fell; the rest ring it, close enough to scoop up together.
    const angle = (i / Math.max(1, loot.length - 1)) * Math.PI * 2;
    const reach = i === 0 ? 0 : HEIST.scatter;
    const at = victim.move.position;
    match.dropHelmet(item.helmet, item.owner, vec3(at.x + Math.cos(angle) * reach, at.y, at.z + Math.sin(angle) * reach), HEIST.dropSeconds);
  });
}

/** Somewhere on open ground that nobody is standing near. */
function spot(match: Match): Vec3 {
  const floor = match.map.nav.filter((n) => Math.abs(n.position.y) < 0.2).map((n) => n.position);
  const nodes = floor.length ? floor : match.map.nav.map((n) => n.position);
  const clear = nodes.filter((n) => [...match.players.values()].every((p) => !p.alive || distance(p.move.position, n) > HEIST.clearOfPlayers));
  const from = clear.length ? clear : nodes;
  return { ...from[Math.floor(match.random() * from.length)]! };
}

export function stepHeist(match: Match, dt: number, events: MatchEvent[]): void {
  const compactor = match.objective.compactor;
  if (!compactor) return;
  if (compactor.open > 0) {
    compactor.open = Math.max(0, compactor.open - dt);
    if (compactor.open === 0) compactor.next = HEIST.every - HEIST.openSeconds;
  } else {
    compactor.next = Math.max(0, compactor.next - dt);
    if (compactor.next === 0) {
      compactor.position = spot(match);
      compactor.open = HEIST.openSeconds;
      events.push({ type: 'objective', action: 'opened', playerId: '', team: null });
    }
  }
  for (const p of match.players.values()) {
    const on =
      compactor.open > 0 && p.alive && p.stack.length > 0 &&
      Math.hypot(p.move.position.x - compactor.position.x, p.move.position.z - compactor.position.z) < HEIST.radius &&
      Math.abs(p.move.position.y - compactor.position.y) < 2;
    p.banking = on ? p.banking + dt : 0;
    if (p.banking < HEIST.bankSeconds) continue;
    p.points += stackValue(p);
    p.stack = [];
    p.banking = 0;
    events.push({ type: 'objective', action: 'banked', playerId: p.id, team: null });
  }
}
