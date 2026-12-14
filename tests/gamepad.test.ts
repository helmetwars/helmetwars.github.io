import { describe, expect, it } from 'vitest';
import { axis, Controller, PAD_TURN, turnRate } from '../client/src/game/movement/gamepad';

const pad = (pressed: number[], axes = [0, 0, 0, 0]) =>
  ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) }) as unknown as Gamepad;

function recorder() {
  const calls: unknown[][] = [];
  const log =
    (name: string) =>
    (...args: unknown[]) =>
      void calls.push([name, ...args]);
  return { calls, input: { hold: log('hold'), stick: log('stick'), turnBy: log('turn'), wheel: log('wheel') }, pause: log('pause') };
}

describe('controller', () => {
  it('ignores a resting stick and reaches full at the edge', () => {
    expect(axis(0.1)).toBe(0);
    expect(axis(1)).toBe(1);
    expect(turnRate(1)).toBe(PAD_TURN);
    expect(turnRate(-0.5)).toBeCloseTo(-PAD_TURN / 4);
  });

  it('passes on each press and release once', () => {
    const c = new Controller();
    const { calls, input, pause } = recorder();
    c.poll(pad([7]), 0.016, input, () => pause());
    c.poll(pad([7]), 0.016, input, () => pause());
    c.poll(pad([3, 9]), 0.016, input, () => pause());
    expect(calls).toEqual([['hold', 'fire', true], ['wheel', 1], ['hold', 'fire', false], ['pause']]);
  });

  it('stops you when the stick goes back to the middle', () => {
    const c = new Controller();
    const { calls, input, pause } = recorder();
    c.poll(pad([], [0, -1, 0, 0]), 0.016, input, pause);
    c.poll(pad([]), 0.016, input, pause);
    c.poll(pad([]), 0.016, input, pause);
    expect(calls).toEqual([['stick', 0, 1], ['stick', 0, 0]]);
  });
});
