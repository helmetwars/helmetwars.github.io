import { ABILITIES, ABILITY_RULES as R, type AbilityId } from '../game-config/abilities';
import { HELMETS } from '../game-config/helmets';
import type { InputCommand } from '../types';
import { distance } from './math';
import type { MoveState } from './movement';
import type { Match, MatchEvent, PlayerState } from './match';
import { hasLineOfSight } from './world';

/** A swapped-in ability lasts while you wear your own helmet; a stolen one brings its own. */
export const abilityOf = (p: Pick<PlayerState, 'helmet'> & Partial<Pick<PlayerState, 'home' | 'swap'>>): AbilityId =>
  p.swap && p.helmet === (p.home ?? p.helmet) ? p.swap : HELMETS[p.helmet].ability;

/**
 * The movement half of an ability, run wherever movement runs (including a client predicting
 * itself). Dash and Boost move you; the others change nothing here.
 */
export function abilityImpulse(ability: AbilityId, move: MoveState, input: InputCommand): void {
  if (ability === 'dash' || ability === 'leap') {
    // The way you are pushing, or straight ahead.
    const forward = input.moveX || input.moveZ ? input.moveZ : 1;
    const side = input.moveX;
    const length = Math.hypot(forward, side) || 1;
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    const speed = ability === 'dash' ? R.dashSpeed : R.leapSpeed;
    move.velocity.x = ((side * cos - forward * sin) / length) * speed;
    move.velocity.z = ((-side * sin - forward * cos) / length) * speed;
    move.velocity.y = Math.max(move.velocity.y, ability === 'dash' ? R.dashLift : R.leapLift);
  } else if (ability === 'boost') {
    move.velocity.y = R.boostSpeed;
    move.airJumpsUsed = 0;
  } else return;
  move.grounded = false;
  move.sliding = false;
  move.coyote = 0;
}

/**
 * Uses a player's ability if it is ready, applying everything except the movement impulse.
 * Returns the event, or null.
 */
export function useAbility(match: Match, p: PlayerState): MatchEvent | null {
  if (!p.alive || p.abilityWait > 0 || match.ended) return null;
  const ability = abilityOf(p);
  p.abilityWait = ABILITIES[ability].cooldown;
  return applyAbility(match, p, ability);
}

/** Helmet Heist: the top stacked helmet's ability, once, and that helmet is gone. */
export function burnHelmet(match: Match, p: PlayerState): { event: MatchEvent; ability: AbilityId } | null {
  if (!p.alive || match.ended || !p.stack.length) return null;
  const ability = HELMETS[p.stack.pop()!.helmet].ability;
  return { event: applyAbility(match, p, ability), ability };
}

function applyAbility(match: Match, p: PlayerState, ability: AbilityId): MatchEvent {
  if (ability === 'shield') {
    p.guard = R.shield;
    p.guardTime = R.shieldSeconds;
  } else if (ability === 'cloak') p.cloak = R.cloakSeconds;
  else if (ability === 'rush') p.rush = R.rushSeconds;
  else if (ability === 'mend') {
    // People keep their health with their items; whoever holds those heals them too.
    if (!p.external) p.health = Math.min(match.healthOf(p), p.health + R.mend);
  } else if (ability === 'shock') {
    const chest = (q: PlayerState) => ({ ...q.move.position, y: q.move.position.y + 1 });
    for (const other of match.players.values()) {
      if (other === p || !other.alive || match.allies(p, other)) continue;
      if (distance(p.move.position, other.move.position) <= R.shockRadius && hasLineOfSight(match.solids, chest(p), chest(other))) {
        other.slow = R.shockSeconds;
        // The shock hurts too: the damage is handed out with the next tick's events.
        match.queued.push(...match.damage(p.id, other.id, R.shockDamage));
      }
    }
  }
  return { type: 'ability', playerId: p.id, ability };
}

/** Counts down a player's ability timers by one tick. */
export function stepAbility(p: PlayerState, dt: number): void {
  p.abilityWait = Math.max(0, p.abilityWait - dt);
  p.cloak = Math.max(0, p.cloak - dt);
  p.slow = Math.max(0, p.slow - dt);
  p.rush = Math.max(0, p.rush - dt);
  p.guardTime = Math.max(0, p.guardTime - dt);
  if (p.guardTime <= 0) p.guard = 0;
}
