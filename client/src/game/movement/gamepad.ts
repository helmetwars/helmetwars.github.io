import type { Action } from './input';

/** Buttons of the standard controller layout, by index. */
export const PAD_ACTIONS: Partial<Record<number, Action>> = {
  0: 'jump', // A / Cross
  1: 'slide', // B / Circle
  2: 'reload', // X / Square
  4: 'ability', // left bumper
  5: 'grenade', // right bumper
  6: 'aim', // left trigger
  7: 'fire', // right trigger
  11: 'melee', // right stick click
  12: 'emote', // d-pad up
  13: 'interact', // d-pad down
};
/** Buttons that act once: switch weapon (Y / Triangle) and pause (Start). */
export const PAD_SWITCH = 3;
export const PAD_PAUSE = 9;

const DEAD_ZONE = 0.14;
/** Turn speed at full stick, radians a second. */
export const PAD_TURN = 3.4;

/** A stick axis with the dead middle removed and the rest stretched back to the full range. */
export const axis = (value = 0) => (Math.abs(value) < DEAD_ZONE ? 0 : Math.sign(value) * ((Math.abs(value) - DEAD_ZONE) / (1 - DEAD_ZONE)));

/** Right stick to a turn: gentle near the middle for aiming, quick at the edge. */
export const turnRate = (value: number) => Math.sign(value) * value * value * PAD_TURN;

export function connectedPad(): Gamepad | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  return navigator.getGamepads().find((pad) => pad?.connected && pad.mapping === 'standard') ?? null;
}

interface Target {
  hold(action: Action, down: boolean): void;
  stick(x: number, z: number): void;
  turnBy(yaw: number, pitch: number): void;
  wheel(step: number): void;
}

/** Reads the controller once a frame and passes it on as if it were the keys and mouse. */
export class Controller {
  private pressed: boolean[] = [];
  private moving = false;

  poll(pad: Gamepad | null, dt: number, input: Target, pause: () => void): void {
    if (!pad) {
      if (this.moving) input.stick(0, 0);
      this.moving = false;
      this.pressed = [];
      return;
    }
    const down = pad.buttons.map((b) => b.pressed || b.value > 0.4);
    for (let i = 0; i < down.length; i++) {
      if (down[i] === !!this.pressed[i]) continue;
      const action = PAD_ACTIONS[i];
      if (action) input.hold(action, down[i]!);
      else if (down[i] && i === PAD_SWITCH) input.wheel(1);
      else if (down[i] && i === PAD_PAUSE) pause();
    }
    this.pressed = down;
    const x = axis(pad.axes[0]);
    const z = -axis(pad.axes[1]) || 0;
    // Left alone while centred, so it does not override the on-screen stick.
    if (x || z || this.moving) input.stick(x, z);
    this.moving = !!(x || z);
    const lookX = axis(pad.axes[2]);
    const lookY = axis(pad.axes[3]);
    if (lookX || lookY) input.turnBy(turnRate(lookX) * dt, turnRate(lookY) * dt);
  }
}

/** Shots in a row after which the buzz from firing is halved, so it does not numb the hands. */
const RUMBLE_TIRES_AFTER = 10;
let shots = 0;
let lastShot = 0;

export function rumble(kind: 'hit' | 'kill' | 'fire'): void {
  const motor = connectedPad()?.vibrationActuator as (GamepadHapticActuator & { effects?: string[] }) | undefined;
  if (!motor) return;
  const play = (type: string, params: GamepadEffectParameters & { rightTrigger?: number }) =>
    void motor.playEffect(type as GamepadHapticEffectType, params)?.catch(() => {});
  if (kind === 'hit') return play('dual-rumble', { duration: 80, weakMagnitude: 0.4, strongMagnitude: 0 });
  if (kind === 'kill') return play('dual-rumble', { duration: 150, weakMagnitude: 0.6, strongMagnitude: 0.9 });
  const now = performance.now();
  shots = now - lastShot < 400 ? shots + 1 : 1;
  lastShot = now;
  if (motor.effects?.includes('trigger-rumble')) play('trigger-rumble', { duration: 50, rightTrigger: shots > RUMBLE_TIRES_AFTER ? 0.2 : 0.4 });
}
