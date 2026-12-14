import { describe, expect, it } from 'vitest';
import {
  Arena,
  NET,
  SCRAPYARD,
  TICK_DT,
  createBody,
  createMoveState,
  createPracticeState,
  emptyInput,
  stepBody,
  vec3,
  type ArenaEvent,
  type NetInput,
  type ServerMessage,
} from '../shared';
import { Rooms, cleanProfile, type Connection } from '../server/src/rooms';

/** The yard with nothing standing in it, for tests about people. */
const open = { ...SCRAPYARD, solids: SCRAPYARD.solids.filter((s) => s.min.y < -0.5), destructibles: [], items: [] };
const input = (patch: Partial<NetInput> = {}): NetInput => ({ ...emptyInput(), aimYaw: 0, aimPitch: 0, interact: false, toss: false, melee: false, ...patch });
const person = (id: string) => ({ id, name: id, helmet: 'striker' as const, loadout: ['ripper', 'sidekick'] as const });
const arena = (mode: 'ffa' | 'teams' = 'ffa', bots = 0) =>
  new Arena(open, [person('a'), person('b')], { mode, difficulty: 'normal', bots, health: 'kills', seed: 3 });

/** Stands two people facing each other in open ground, ready to fight. */
function faceOff(game: Arena) {
  const at = { a: vec3(0, 0, 28), b: vec3(0, 0, 24) };
  for (const [id, position] of Object.entries(at)) {
    const player = game.match.players.get(id)!;
    player.protection = 0;
    // The server moves people from their own bodies, so place those.
    const human = (game as unknown as { humans: Map<string, { body: { move: ReturnType<typeof createMoveState> } }> }).humans.get(id)!;
    human.body.move = createMoveState(position);
    human.body.move.grounded = true;
    player.move = createMoveState(position);
  }
}

describe('online match', () => {
  it('moves a person only through their inputs, the same way their own screen predicts', () => {
    const game = arena();
    const start = game.snapshot('a').you!.move;
    const body = createBody(JSON.parse(JSON.stringify(start)));
    const items = createPracticeState(open);
    const walk = input({ moveZ: 1, sprint: true, yaw: 0.7, aimYaw: 0.7 });
    for (let i = 1; i <= 60; i++) {
      stepBody(open, body, items, walk, false, TICK_DT);
      game.input('a', i, walk, game.tick);
      game.step();
    }
    const you = game.snapshot('a').you!;
    expect(you.ack).toBe(60);
    expect(you.move.position.x).toBeCloseTo(body.move.position.x, 5);
    expect(you.move.position.z).toBeCloseTo(body.move.position.z, 5);
  });

  it('lets one person eliminate another, heals the winner and brings the other back on request', () => {
    const game = arena();
    faceOff(game);
    game.step();
    const events: ArenaEvent[] = [];
    let seq = 0;
    for (let i = 0; i < 600 && game.match.players.get('b')!.alive; i++) {
      game.input('a', ++seq, input({ fire: true, ads: true, aimPitch: -0.12 }), game.tick);
      events.push(...game.step());
    }
    expect(game.match.players.get('b')!.alive).toBe(false);
    expect(events.some((e) => e.kind === 'match' && e.event.type === 'eliminated' && e.event.attackerId === 'a')).toBe(true);
    expect(game.snapshot('a').players.find((p) => p.id === 'a')!.kills).toBe(1);
    expect(game.snapshot('a').you!.health).toBe(100);
    // Not before asking, and not before the countdown.
    for (let i = 0; i < 300; i++) game.step();
    expect(game.match.players.get('b')!.alive).toBe(false);
    game.deploy('b', ['longshot', 'sidekick']);
    game.step();
    expect(game.match.players.get('b')!.alive).toBe(true);
    expect(game.snapshot('b').you!.loadout[0]).toBe('longshot');
  });

  it('settles a tool swing on the server, at its own pace, only within reach', () => {
    const game = arena();
    faceOff(game);
    game.step();
    const health = () => game.match.players.get('b')!.health;
    // Four metres away is out of reach.
    game.input('a', 1, input({ melee: true }), game.tick);
    expect(health()).toBe(100);
    const body = (game as unknown as { humans: Map<string, { body: { move: { position: { z: number } } } }> }).humans.get('b')!.body;
    body.move.position.z = 26.4;
    game.match.players.get('b')!.move.position.z = 26.4;
    for (let i = 0; i < 60; i++) game.step();
    game.input('a', 2, input({ melee: true }), game.tick);
    expect(health()).toBe(65);
    // Asking again at once does nothing.
    game.input('a', 3, input({ melee: true }), game.tick);
    expect(health()).toBe(65);
  });

  it('fills teams with bots and keeps teammates safe', () => {
    const game = arena('teams', 2);
    expect(game.match.players.size).toBe(4);
    expect(game.match.players.get('a')!.team).not.toBe(game.match.players.get('b')!.team);
    const [mate] = [...game.match.players.values()].filter((p) => p.isBot && p.team === game.match.players.get('a')!.team);
    mate!.protection = 0;
    expect(game.match.damage('a', mate!.id, 50)).toEqual([]);
  });

  it('runs a match with bots without breaking, and ends it', () => {
    const game = new Arena(SCRAPYARD, [person('a')], { mode: 'ffa', difficulty: 'hard', bots: 5, health: 'recover', seed: 9, config: { durationSeconds: 25, scoreLimit: 99, maxHealth: 100, respawnDelay: 3, spawnProtection: 1.5, killPlaneY: -10 } });
    let ended = false;
    for (let i = 0; i < 26 * 60 && !ended; i++) {
      game.input('a', i, input({ toss: i % 200 === 0, fire: i % 90 < 30 }), game.tick);
      if (i % 300 === 0) game.deploy('a', ['hauler', 'sidekick']);
      ended = game.step().some((e) => e.kind === 'match' && e.event.type === 'ended');
    }
    expect(ended).toBe(true);
    expect(() => JSON.stringify(game.snapshot('a'))).not.toThrow();
  });
});

describe('rooms', () => {
  const client = () => {
    const inbox: ServerMessage[] = [];
    const connection: Connection = { send: (m) => inbox.push(JSON.parse(JSON.stringify(m))), congested: () => false };
    const last = <T extends ServerMessage['t']>(t: T) => inbox.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t).at(-1);
    return { connection, inbox, last };
  };
  const profile = { name: 'Ann', helmet: 'volt' as const, skin: '', wrap: '', tool: '', tracer: '', finisher: '', loadout: ['zipper' as const, 'sidekick' as const] };

  it('creates a room, lets a friend join by code, and starts only for the host', () => {
    const rooms = new Rooms((n) => Math.floor(Math.random() * n));
    const host = client();
    const friend = client();
    rooms.receive(host.connection, { t: 'create', v: NET.version, profile });
    const code = host.last('room')!.room.code;
    expect(code).toHaveLength(NET.codeLength);
    rooms.receive(friend.connection, { t: 'join', v: NET.version, code: code.toLowerCase(), profile: { ...profile, name: 'Ben' } });
    expect(host.last('room')!.room.members.map((m) => m.name)).toEqual(['Ann', 'Ben']);
    rooms.receive(friend.connection, { t: 'start' });
    expect(friend.last('start')).toBeUndefined();
    rooms.receive(host.connection, { t: 'start' });
    expect(friend.last('start')!.state.players.length).toBe(5);
    for (let i = 0; i < NET.snapshotEvery; i++) rooms.step();
    expect(friend.last('state')!.state.you).not.toBeNull();
    rooms.leave(host.connection);
    expect(friend.last('room')!.room.hostId).toBe(friend.last('room')!.you);
    rooms.leave(friend.connection);
    expect(rooms.count).toBe(0);
  });

  it('lets a friend who has the code into a match already running, in a bot\'s place if it is full', () => {
    const rooms = new Rooms((n) => Math.floor(Math.random() * n));
    const host = client();
    rooms.receive(host.connection, { t: 'create', v: NET.version, profile });
    const code = host.last('room')!.room.code;
    rooms.receive(host.connection, { t: 'settings', settings: { ...host.last('room')!.room.settings, mode: 'teams', bots: 7 } });
    rooms.receive(host.connection, { t: 'start' });
    for (let i = 0; i < 120; i++) rooms.step();
    const late = client();
    rooms.receive(late.connection, { t: 'join', v: NET.version, code, profile: { ...profile, name: 'Late' } });
    expect(late.last('error')).toBeUndefined();
    const start = late.last('start')!;
    expect(start.state.players).toHaveLength(8);
    expect(start.state.players.find((p) => p.name === 'Late')!.alive).toBe(true);
    expect([0, 1].map((team) => start.state.players.filter((p) => p.team === team).length)).toEqual([4, 4]);
    expect(start.state.you!.health).toBe(100);
    for (let seq = 1; seq <= 60; seq++) {
      rooms.receive(late.connection, { t: 'input', seq, seen: start.state.tick, input: input({ moveZ: 1 }) });
      rooms.step();
    }
    expect(late.last('state')!.state.you!.ack).toBeGreaterThan(30);
    expect(host.last('state')!.state.players.map((p) => p.name)).toContain('Late');
  });

  it('refuses bad codes and cleans up what people send', () => {
    const rooms = new Rooms(() => 0);
    const someone = client();
    rooms.receive(someone.connection, { t: 'join', v: NET.version, code: 'ZZZZZ', profile });
    expect(someone.last('error')!.missing).toBe(true);
    expect(cleanProfile({ name: '<b>  Bartholomew Jonathan Smith Junior', helmet: 'overlord', skin: 'nonsense', loadout: ['sidekick'] })).toEqual({
      name: 'b  Bartholomew Jonathan Smith Junior'.slice(0, 32), helmet: 'striker', skin: '', wrap: '', tool: '', tracer: '', finisher: '', ability: '', loadout: ['ripper', 'sidekick'],
    });
  });

  it('never lets someone run faster than time by flooding inputs', () => {
    const rooms = new Rooms((n) => Math.floor(n / 2));
    const host = client();
    rooms.receive(host.connection, { t: 'create', v: NET.version, profile });
    rooms.receive(host.connection, { t: 'start' });
    for (let seq = 1; seq <= 120; seq++) rooms.receive(host.connection, { t: 'input', seq, seen: 0, input: input({ moveZ: 1 }) });
    for (let i = 0; i < NET.snapshotEvery * 2; i++) rooms.step();
    // At most one input per tick has been applied.
    expect(host.last('state')!.state.you!.ack).toBeLessThanOrEqual(90 + NET.snapshotEvery * 2);
  });
});
