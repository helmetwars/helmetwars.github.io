import { ABILITY_RULES, type AbilityId } from '../game-config/abilities';
import { MOVEMENT, type MovementTuning } from '../game-config/movement';
import { abilityImpulse } from './abilities';
import type { InputCommand } from '../types';
import { boostedTuning, destructibleSolids, type PracticeState } from './items';
import { createMoveState, stepMovement, type MoveEvents, type MoveState } from './movement';
import { currentWeapon } from './weapons';
import type { MapDefinition } from './world';
import { findZipRide, stepZip, zipPosition, type ZipRide } from './zipline';

/** A player's body: walking, jumping and riding ziplines. */
export interface Body {
  move: MoveState;
  zip: ZipRide | null;
  zipJumpHeld: boolean;
}

export const createBody = (move: MoveState): Body => ({ move, zip: null, zipJumpHeld: false });

export interface BodyEvents {
  move: MoveEvents | null;
  /** A zipline ride reached its end this tick. */
  rode: boolean;
}

/**
 * Advances a body by one tick. The server runs this for every player, and a client runs the very
 * same code to predict itself, so the two agree.
 */
export function stepBody(
  map: MapDefinition,
  body: Body,
  items: PracticeState,
  input: InputCommand,
  /** E was pressed: grab a zipline, or let go. */
  interact: boolean,
  dt: number,
  tuning: MovementTuning = MOVEMENT,
  /** Your ability, applied when the input asks for it. The caller has already checked it is ready. */
  ability?: AbilityId,
): BodyEvents {
  const solids = [...map.solids, ...destructibleSolids(items)];
  if (interact) {
    if (body.zip) {
      body.move = createMoveState(zipPosition(body.zip));
      body.zip = null;
    } else {
      body.zip = findZipRide(map.ziplines, body.move.position, input.yaw, map.solids);
      body.zipJumpHeld = input.jump;
    }
  }
  if (body.zip) {
    const arrived = stepZip(body.zip, dt);
    const at = arrived ? body.zip.to : zipPosition(body.zip);
    // A fresh press of jump lets go.
    const letGo = input.jump && !body.zipJumpHeld;
    body.zipJumpHeld = input.jump;
    if (arrived || letGo) {
      body.move = createMoveState(at);
      body.move.prevJump = input.jump;
      body.zip = null;
    } else Object.assign(body.move.position, at);
    return { move: null, rode: arrived };
  }
  if (input.ability && ability) abilityImpulse(ability, body.move, input);
  const move = stepMovement(
    body.move,
    input,
    solids,
    dt,
    {
      speedMultiplier: (input.ads ? currentWeapon(items.weapon).adsMoveMultiplier : 1) * (items.slow > 0 ? ABILITY_RULES.shockSlow : 1) * (items.rush > 0 ? ABILITY_RULES.rushSpeed : 1),
      canSprint: !input.ads,
    },
    map.jumpPads,
    boostedTuning(tuning, items),
    map.ladders,
  );
  return { move, rode: false };
}
