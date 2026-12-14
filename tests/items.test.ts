import { describe, expect, it } from 'vitest';
import {
  ITEM_RULES as R,
  MOVEMENT,
  SCRAPYARD,
  TICK_DT,
  boostedTuning,
  boxBlocked,
  createPracticeState,
  createRng,
  damagePlayer,
  destructibleSolid,
  findZipRide,
  fireShot,
  stepPractice,
  stepZip,
  tuneMovement,
  vec3,
  zipPosition,
  type ItemKind,
  type PracticeState,
} from '../shared';

const fresh = () => createPracticeState(SCRAPYARD);
const at = (s: PracticeState, kind: ItemKind) => s.pickups.find((p) => p.kind === kind)!;
const tick = (s: PracticeState, feet = vec3(500, 0, 500)) => stepPractice(SCRAPYARD, s, feet, TICK_DT);

describe('items', () => {
  it('places the pickups and breakables (thinned out at the owner\u2019s request)', () => {
    const count = (kind: ItemKind) => SCRAPYARD.items.filter((i) => i.kind === kind).length;
    expect([count('health'), count('shield'), count('speed'), count('jump'), count('damage'), count('golden')]).toEqual([2, 1, 1, 1, 1, 1]);
    expect(SCRAPYARD.destructibles.filter((d) => d.kind === 'crate')).toHaveLength(3);
    expect(SCRAPYARD.destructibles.filter((d) => d.kind === 'barrel')).toHaveLength(2);
    expect(SCRAPYARD.ziplines).toHaveLength(3);
    expect(SCRAPYARD.jumpPads.filter((p) => p.lift >= 15)).toHaveLength(4);
  });

  it('keeps every pickup, station and breakable out of walls', () => {
    for (const { id, position: p } of [...SCRAPYARD.items, ...SCRAPYARD.stations]) {
      expect(boxBlocked(SCRAPYARD.solids, p.x, p.y + 0.4, p.z, 0.4, 1), id).toBe(false);
    }
    for (const d of SCRAPYARD.destructibles) {
      expect(boxBlocked(SCRAPYARD.solids, d.position.x, 0.01, d.position.z, d.size / 2, d.height), d.id).toBe(false);
    }
  });

  it('leaves a health pack in place until it is needed, then respawns it', () => {
    const s = fresh();
    const pack = at(s, 'health');
    expect(tick(s, pack.position)).toEqual([]);
    s.health = 50;
    expect(tick(s, pack.position)[0]).toMatchObject({ type: 'pickup', kind: 'health' });
    expect(s.health).toBe(75);
    expect(pack.cooldown).toBeGreaterThan(0);
    tick(s, pack.position);
    expect(s.health).toBe(75);
  });

  it('turns the golden pickup into 15 s of Overlord speed and damage', () => {
    const s = fresh();
    expect(tick(s, at(s, 'golden').position)[0]).toMatchObject({ type: 'pickup', kind: 'golden' });
    expect(s.overlord).toBe(R.overlordDuration);
    expect(s.boosts.speed).toBeGreaterThan(14);
    expect(s.boosts.damage).toBeGreaterThan(14);
    for (let i = 0; i < 16 * 60; i++) tick(s);
    expect([s.overlord, s.boosts.speed, s.boosts.damage]).toEqual([0, 0, 0]);
  });

  it('gives grenades only from the map, one kind at a time', () => {
    const s = fresh();
    expect(s.carried).toBe(0);
    tick(s, at(s, 'frag').position);
    expect([s.carriedKind, s.carried]).toEqual(['frag', 3]);
    tick(s, at(s, 'smoke').position);
    expect([s.carriedKind, s.carried]).toEqual(['smoke', 3]);
    s.carried = 1;
    tick(s, at(s, 'smoke').position);
    expect(s.carried).toBe(1);
  });

  it('boosts speed and jumps for a limited time', () => {
    const s = fresh();
    tick(s, at(s, 'speed').position);
    tick(s, at(s, 'jump').position);
    const tuned = boostedTuning(tuneMovement(), s);
    expect(tuned.walkSpeed).toBeCloseTo(MOVEMENT.walkSpeed * R.speedFactor);
    expect(tuned.jumpVelocity).toBeCloseTo(MOVEMENT.jumpVelocity * R.jumpFactor);
    for (let i = 0; i < 9 * 60; i++) tick(s);
    expect(boostedTuning(tuneMovement(), s).walkSpeed).toBe(MOVEMENT.walkSpeed);
  });

  it('damages shield first, less with armor', () => {
    const s = fresh();
    s.shield = 25;
    s.boosts.armor = 5;
    damagePlayer(s, 50);
    expect(s.shield).toBe(0);
    expect(s.health).toBe(85);
  });

  it('heals on the healing station', () => {
    const s = fresh();
    s.health = 10;
    const station = SCRAPYARD.stations.find((x) => x.kind === 'healing')!;
    for (let i = 0; i < 60; i++) tick(s, station.position);
    expect(s.health).toBeCloseTo(10 + R.healPerSecond, 0);
  });

  const fireAt = (s: PracticeState, id: string, feet = vec3(500, 0, 500)) => {
    const spec = s.destructibles.find((d) => d.spec.id === id)!.spec;
    const box = destructibleSolid(spec);
    const events = [];
    for (let i = 0; i < 8; i++) {
      const eye = vec3(spec.position.x, 8, spec.position.z);
      events.push(...fireShot(s, [], eye, vec3(0, -1, 0), feet, createRng(1)).events);
      if (s.destructibles.find((d) => d.spec.id === id)!.cooldown > 0) break;
    }
    expect(box.max.y).toBeGreaterThan(1);
    return events;
  };

  it('breaks a crate into a pickup', () => {
    const s = fresh();
    const before = s.pickups.length;
    expect(fireAt(s, 'crate-0').map((e) => e.type)).toEqual(['broken']);
    expect(s.pickups).toHaveLength(before + 1);
  });

  it('explodes a barrel and hurts a player standing nearby', () => {
    const s = fresh();
    const spec = SCRAPYARD.destructibles.find((d) => d.id === 'barrel-0')!;
    const events = fireAt(s, 'barrel-0', vec3(spec.position.x + 2, 0, spec.position.z));
    expect(events.map((e) => e.type)).toContain('explosion');
    expect(s.health).toBeLessThan(R.maxHealth);
  });

  it.each(SCRAPYARD.ziplines.flatMap((l) => [[l.id, 'a', l], [l.id, 'b', l]] as const))(
    'zipline %s from end %s arrives without passing through anything solid',
    (_id, end, line) => {
      const ride = findZipRide(SCRAPYARD.ziplines, line[end])!;
      expect(ride.line).toBe(line);
      let done = false;
      for (let i = 0; i < 600 && !done; i++) {
        done = stepZip(ride, TICK_DT);
        const p = zipPosition(ride);
        expect(boxBlocked(SCRAPYARD.solids, p.x, p.y + 0.02, p.z, 0.25, 1.5), JSON.stringify(p)).toBe(false);
      }
      expect(done).toBe(true);
    },
  );
});
