import { describe, expect, it } from 'vitest';
import {
  Arena, MAPS, Skirmish, TICK_DT, boxBlocked, createPracticeState, destructibleSolid, emptyInput,
  type MapDefinition, type ModeId, type Vec3,
} from '../shared';

const standing = (map: MapDefinition, p: Vec3) => !boxBlocked(map.solids, p.x, p.y + 0.31, p.z, 0.45, 1.4);

// Every map that exists, including any not yet released.
describe.each(Object.keys(MAPS) as (keyof typeof MAPS)[])('the %s map', (id) => {
  const map: MapDefinition = MAPS[id];

  it('leaves room to stand at every spawn, pickup and walking point', () => {
    for (const s of map.spawns) expect(standing(map, s.position), `spawn ${s.position.x},${s.position.z}`).toBe(true);
    for (const i of map.items) expect(standing(map, i.position), i.id).toBe(true);
    for (const n of map.nav) expect(standing(map, n.position), n.id).toBe(true);
  });

  it('keeps crates and barrels clear of walls, each other and the spawns', () => {
    for (const d of map.destructibles) {
      const box = destructibleSolid(d);
      const hits = (min: Vec3, max: Vec3) => min.x < box.max.x && max.x > box.min.x && min.z < box.max.z && max.z > box.min.z && min.y < box.max.y && max.y > box.min.y + 0.01;
      expect(map.solids.filter((s) => hits(s.min, s.max)).map((s) => s.kind), d.id).toEqual([]);
      for (const o of map.destructibles) if (o !== d) expect(Math.hypot(o.position.x - d.position.x, o.position.z - d.position.z)).toBeGreaterThan(2);
      for (const s of map.spawns) expect(Math.hypot(s.position.x - d.position.x, s.position.z - d.position.z), d.id).toBeGreaterThan(2);
    }
  });

  it('has enough of everything a match needs', () => {
    expect(map.spawns.length).toBeGreaterThanOrEqual(8);
    expect(map.nav.length).toBeGreaterThan(40);
    expect(map.destructibles.filter((d) => d.kind === 'chest')).toHaveLength(4);
    // Only ammo lies about, and nothing heals you but your own play.
    expect([...new Set(map.items.map((i) => i.kind))]).toEqual(['ammo']);
    expect(map.stations).toEqual([]);
    const ids = new Set(map.nav.map((n) => n.id));
    for (const n of map.nav) for (const link of n.links) expect(ids.has(link)).toBe(true);
  });

  it.each(['ffa', 'teams', 'hill', 'capture', 'boss'] as ModeId[])('lets bots fight a %s match', (mode) => {
    const practice = createPracticeState(map);
    const game = new Skirmish(map, practice, { mode, difficulty: 'hard', helmet: 'striker', health: 'kills', bots: 7, name: 'You', seed: 5 });
    const move = game.you.move;
    const from = new Map([...game.match.players.values()].map((p) => [p.id, { ...p.move.position }]));
    const far = new Map<string, number>();
    let fell = 0;
    for (let i = 0; i < 60 * 60; i++) {
      game.step(move, 0, TICK_DT);
      for (const p of game.match.players.values()) {
        if (p.external) continue;
        const start = from.get(p.id)!;
        far.set(p.id, Math.max(far.get(p.id) ?? 0, Math.hypot(p.move.position.x - start.x, p.move.position.z - start.z)));
        if (p.move.position.y < -1) fell++;
      }
    }
    expect(fell).toBe(0);
    // Everyone found their way somewhere.
    expect([...far.values()].filter((d) => d > 8).length).toBeGreaterThanOrEqual(5);
    if (mode !== 'boss') expect([...game.match.players.values()].reduce((sum, p) => sum + p.kills, 0)).toBeGreaterThan(0);
  });

  it('runs online', () => {
    const arena = new Arena(map, [{ id: 'a', name: 'A', helmet: 'striker', loadout: [] }], { mode: 'ffa', difficulty: 'normal', bots: 3, health: 'kills', seed: 2 });
    for (let i = 0; i < 600; i++) {
      arena.input('a', i + 1, { ...emptyInput(), aimYaw: 0, aimPitch: 0, interact: false, toss: false, melee: false }, arena.tick);
      arena.step();
    }
    expect(arena.snapshot('a').players.length).toBe(4);
  });
});

describe('Frostbite', () => {
  it('is the same from either end', () => {
    const turn = (x: number) => Math.round(-x * 100) / 100 || 0;
    const round = (x: number) => Math.round(x * 100) / 100 || 0;
    const boxes = MAPS.frostbite.solids;
    const key = (a: number[], b: number[]) => [...a, ...b].join();
    const all = new Set(boxes.map((s) => key([round(s.min.x), round(s.min.y), round(s.min.z)], [round(s.max.x), round(s.max.y), round(s.max.z)])));
    const missing = boxes.filter((s) => !all.has(key([turn(s.max.x), round(s.min.y), turn(s.max.z)], [turn(s.min.x), round(s.max.y), turn(s.min.z)])));
    expect(missing).toEqual([]);
  });

});
