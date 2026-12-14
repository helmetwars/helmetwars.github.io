import { HITBOX, MOVEMENT, hitCentre, isCrit, raycastHelmet, vec3, type HitTarget } from '@helmet-wars/shared';
import { describe, expect, it } from 'vitest';

const target: HitTarget = { id: 'a', position: vec3(0, 0, -10), height: MOVEMENT.standHeight };
const ahead = vec3(0, 0, -1);
const shoot = (x: number, y: number) => raycastHelmet(vec3(x, y, 0), ahead, target, 100);

describe('helmet hitbox', () => {
  it('counts a shot at the edge of the drawn helmet', () => {
    expect(shoot(HITBOX.radius - 0.02, HITBOX.centre)).not.toBeNull();
    expect(shoot(HITBOX.radius + 0.02, HITBOX.centre)).toBeNull();
  });

  it('misses under the floating helmet', () => {
    expect(shoot(0, HITBOX.centre - HITBOX.radius - 0.02)).toBeNull();
  });

  it('calls only the top part critical', () => {
    expect(isCrit(target, vec3(0, HITBOX.centre, -10))).toBe(false);
    expect(isCrit(target, vec3(0, HITBOX.centre + HITBOX.critAbove, -10))).toBe(true);
  });

  it('comes down with a crouch', () => {
    const low = hitCentre({ ...target, height: MOVEMENT.crouchHeight });
    expect(low.y).toBeCloseTo(HITBOX.centre - (MOVEMENT.standHeight - MOVEMENT.crouchHeight) * HITBOX.crouchDrop);
  });

  it('does not reach past its range or behind the shooter', () => {
    expect(raycastHelmet(vec3(0, HITBOX.centre, 0), ahead, target, 5)).toBeNull();
    expect(raycastHelmet(vec3(0, HITBOX.centre, -20), ahead, target, 100)).toBeNull();
  });
});
