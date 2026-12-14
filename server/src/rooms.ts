import { LIMITS } from './guard';
import { ensurePlayer, recordResults } from './leaderboard';
import {
  Arena,
  cleanName,
  COSMETICS,
  DIFFICULTIES,
  HEALTH_MODES,
  HELMET_IDS,
  MAX_TEAMS,
  MODES,
  NET,
  MAPS,
  isDefaultName,
  isFriendCode,
  isMapId,
  isSwapAbility,
  TICK_DT,
  cleanLoadout,
  type ArenaEvent,
  type ClientMessage,
  type FriendStatus,
  type NetInput,
  type OpenRoom,
  type NetProfile,
  type RoomInfo,
  type RoomSettings,
  type ServerMessage,
} from '@helmet-wars/shared';

/** Stands in for the line of someone who has dropped. */
const GONE: Connection = { send: () => {}, congested: () => true };

/** One connected person, whatever carries their messages. */
export interface Connection {
  send(message: ServerMessage): void;
  /** True while the line is too full to be worth adding a snapshot to. */
  congested(): boolean;
  /** Where it comes from, for limits. Absent or '': not limited. */
  address?: string;
}

/** Letters and digits that are hard to mistake for each other. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 100;
/** Unprocessed inputs kept per person; older ones are dropped. */
const MAX_QUEUE = 30;
/** How many inputs may run in one go after a hiccup. */
const MAX_BURST = 12;
/** Friend codes asked about in one go. */
const MAX_FRIENDS = 50;

interface Member {
  id: string;
  connection: Connection;
  /** The secret that takes this place back after a lost connection. */
  token: string;
  /** The friend code this person gave, or '' for none. Never sent to the room. */
  friend: string;
  /** Ticks left before a dropped player's place is given up; 0 while connected. */
  away: number;
  profile: NetProfile;
  team: number | null;
  queue: Extract<ClientMessage, { t: 'input' }>[];
  /** Inputs this person may still run: one is earned each tick, so nobody can move faster than time. */
  budget: number;
}

interface Room {
  code: string;
  hostId: string;
  settings: RoomSettings;
  members: Map<string, Member>;
  arena: Arena | null;
  events: ArenaEvent[];
  /** Ticks since a match finished, before returning to the lobby. */
  over: number;
}

const DEFAULTS: RoomSettings = { mode: 'ffa', map: 'scrapyard', difficulty: 'normal', bots: 3, health: 'recover', teams: 2 };

/** Never trust what arrives: names are trimmed, and everything else must be something real. */
export function cleanProfile(raw: unknown): NetProfile {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<NetProfile>;
  const item = (id: unknown, type: string) => (typeof id === 'string' && COSMETICS.some((c) => c.id === id && c.type === type) ? id : '');
  // Only printable characters.
  const name = cleanName(typeof p.name === 'string' ? p.name : '');
  return {
    name: name || 'Player',
    helmet: HELMET_IDS.includes(p.helmet!) && p.helmet !== 'overlord' ? p.helmet! : 'striker',
    ability: isSwapAbility(p.ability) ? p.ability : '',
    skin: item(p.skin, 'skin'),
    wrap: item(p.wrap, 'wrap'),
    tool: item(p.tool, 'tool'),
    tracer: item(p.tracer, 'tracer'),
    finisher: item(p.finisher, 'finisher'),
    loadout: cleanLoadout(Array.isArray(p.loadout) ? p.loadout : []),
  };
}

export function cleanSettings(raw: unknown): RoomSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<RoomSettings>;
  return {
    mode: typeof s.mode === 'string' && Object.hasOwn(MODES, s.mode) && s.mode !== 'custom' ? s.mode : DEFAULTS.mode,
    map: isMapId(s.map) ? s.map : DEFAULTS.map,
    difficulty: typeof s.difficulty === 'string' && Object.hasOwn(DIFFICULTIES, s.difficulty) ? s.difficulty : DEFAULTS.difficulty,
    bots: Number.isInteger(s.bots) ? Math.min(7, Math.max(0, s.bots!)) : DEFAULTS.bots,
    health: typeof s.health === 'string' && Object.hasOwn(HEALTH_MODES, s.health) ? s.health : DEFAULTS.health,
    teams: Number.isInteger(s.teams) ? Math.min(MAX_TEAMS, Math.max(2, s.teams!)) : 2,
  };
}

/** Every room on this server. */
export class Rooms {
  private readonly rooms = new Map<string, Room>();
  private readonly where = new Map<Connection, { room: Room; member: Member }>();
  private nextId = 1;
  /** Which secret id each name belongs to. Forgotten when the server restarts. */
  private readonly owners = new Map<string, string>();
  /** When each address made its recent rooms, in ticks. */
  private readonly made = new Map<string, number[]>();
  private ticks = 0;

  constructor(private readonly random: (max: number) => number) {}

  get count(): number {
    return this.rooms.size;
  }

  /** Whether this connection has a place in a room. */
  holds(connection: Connection): boolean {
    return this.where.has(connection);
  }

  /** Tells everyone the server is about to stop. */
  closing(seconds: number): void {
    for (const room of this.rooms.values()) for (const member of room.members.values()) member.connection.send({ t: 'closing', seconds });
  }

  /** True if the name is free for this id. The first id to use a name keeps it. */
  private claim(name: string, id: unknown): boolean {
    if (isDefaultName(name) || typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) return true;
    const key = name.toLowerCase();
    const owner = this.owners.get(key);
    if (owner === undefined && this.owners.size < 20_000) this.owners.set(key, id);
    return owner === undefined || owner === id;
  }

  private tooManyRooms(address: string | undefined): boolean {
    if (!address) return false;
    const minute = Math.round(60 / TICK_DT);
    const recent = (this.made.get(address) ?? []).filter((at) => this.ticks - at < minute);
    const over = recent.length >= LIMITS.roomsPerMinute;
    if (!over) recent.push(this.ticks);
    this.made.set(address, recent);
    return over;
  }

  receive(connection: Connection, message: ClientMessage): void {
    if (!message || typeof message !== 'object') return;
    if (message.t === 'create' || message.t === 'join') {
      if (message.v !== NET.version) return connection.send({ t: 'error', message: 'Your game is out of date. Reload the page.' });
      this.leave(connection);
      if (!this.claim(cleanProfile(message.profile).name, message.id)) return connection.send({ t: 'error', message: 'Another player is using that name. Change yours in Career.' });
      if (message.t === 'create' && this.tooManyRooms(connection.address)) return connection.send({ t: 'error', message: 'Too many new rooms. Try again in a minute.' });
      if (message.t === 'create') this.create(connection, message.profile, message.friend);
      else this.join(connection, String(message.code ?? ''), message.profile, message.friend);
      return;
    }
    if (message.t === 'ping') return connection.send({ t: 'pong', at: Number(message.at) || 0 });
    if (message.t === 'who') {
      if (message.v !== NET.version) return connection.send({ t: 'error', message: 'Your game is out of date. Reload the page.' });
      return connection.send({ t: 'who', friends: this.presence(message.codes) });
    }
    if (message.t === 'list') {
      if (message.v !== NET.version) return connection.send({ t: 'error', message: 'Your game is out of date. Reload the page.' });
      return connection.send({ t: 'list', rooms: this.openRooms(), ...this.whoIsOn() });
    }
    if (message.t === 'resume') {
      if (message.v !== NET.version) return connection.send({ t: 'error', message: 'Your game is out of date. Reload the page.' });
      return this.resume(connection, String(message.token ?? ''));
    }
    if (message.t === 'leave') return this.leave(connection);
    const here = this.where.get(connection);
    if (!here) return;
    const { room, member } = here;
    if (message.t === 'input') {
      if (!room.arena || !message.input || typeof message.input !== 'object') return;
      member.queue.push(message);
      if (member.queue.length > MAX_QUEUE) member.queue.shift();
    } else if (message.t === 'team') {
      const sides = room.settings.teams ?? 2;
      member.team = Number.isInteger(message.team) && message.team! >= 0 && message.team! < sides ? message.team! : null;
      if (!room.arena) this.announce(room);
    } else if (message.t === 'switch') room.arena?.switchTeam(member.id);
    else if (message.t === 'emote') room.arena?.emote(member.id, String(message.emote));
    else if (message.t === 'deploy') {
      const { helmet, tool, ability } = cleanProfile({ ...member.profile, helmet: message.helmet, tool: message.tool, ability: message.ability });
      room.arena?.deploy(member.id, Array.isArray(message.loadout) ? message.loadout : [], helmet, tool, ability);
    }
    else if (message.t === 'profile') {
      const profile = cleanProfile(message.profile);
      // A new name is taken only if nobody else holds it.
      if (profile.name !== member.profile.name && this.owners.has(profile.name.toLowerCase())) profile.name = member.profile.name;
      member.profile = profile;
      if (!room.arena) this.announce(room);
    } else if (message.t === 'settings') {
      if (member.id !== room.hostId || room.arena) return;
      const settings = cleanSettings(message.settings);
      room.settings = settings;
      this.announce(room);
    } else if (message.t === 'start') this.start(room, member);
  }

  leave(connection: Connection): void {
    const here = this.where.get(connection);
    if (!here) return;
    this.where.delete(connection);
    this.remove(here.room, here.member);
  }

  private remove(room: Room, member: Member): void {
    room.members.delete(member.id);
    room.arena?.remove(member.id);
    if (!room.members.size) {
      this.rooms.delete(room.code);
      return;
    }
    // The longest-staying person takes over.
    if (room.hostId === member.id) room.hostId = room.members.keys().next().value!;
    this.announce(room);
  }

  /** The connection was lost, not given up: hold the place for a while. */
  drop(connection: Connection): void {
    const here = this.where.get(connection);
    if (!here) return;
    this.where.delete(connection);
    here.member.away = Math.round(NET.holdSeconds / TICK_DT);
    here.member.queue = [];
    here.member.connection = GONE;
  }

  private resume(connection: Connection, token: string): void {
    for (const room of this.rooms.values()) {
      const member = token ? [...room.members.values()].find((m) => m.token === token) : undefined;
      if (!member) continue;
      // The old line may not have noticed it is dead yet.
      this.where.delete(member.connection);
      member.connection = connection;
      member.away = 0;
      member.queue = [];
      this.where.set(connection, { room, member });
      return this.announce(room);
    }
    connection.send({ t: 'error', message: 'Your place in the room is no longer there.', missing: true });
  }

  /** Advances every running match by one tick. */
  step(): void {
    this.ticks++;
    for (const room of this.rooms.values()) {
      for (const member of [...room.members.values()]) if (member.away && --member.away === 0) this.remove(room, member);
      if (!room.members.size) continue;
      const arena = room.arena;
      if (!arena) continue;
      for (const member of room.members.values()) {
        member.budget = Math.min(MAX_BURST, member.budget + 1);
        while (member.queue.length && member.budget >= 1) {
          const next = member.queue.shift()!;
          member.budget--;
          arena.input(member.id, next.seq, next.input as NetInput, next.seen);
        }
      }
      room.events.push(...arena.step());
      if (arena.match.ended) room.over++;
      if (room.over === 1) this.report(room, arena);
      // The final tick is sent at once, so everyone sees the result.
      if (arena.tick % NET.snapshotEvery === 0 || room.over === 1) this.publish(room);
      if (room.over >= 1) {
        room.arena = null;
        room.over = 0;
        this.announce(room);
      }
    }
  }

  /** Sends the results of a finished match, for the people in the room, to the leaderboard. */
  private report(room: Room, arena: Arena): void {
    let winners: string[] = [];
    for (const e of room.events) if (e.kind === 'match' && e.event.type === 'ended') winners = e.event.winnerIds;
    const results = [...room.members.values()].flatMap((m) => {
      const p = arena.match.players.get(m.id);
      return p ? [{ name: m.profile.name, won: winners.includes(m.id), kills: p.kills, deaths: p.deaths, seconds: Math.round(arena.match.config.durationSeconds - arena.match.timeLeft) }] : [];
    });
    void recordResults(results);
  }

  /** Rooms with people in them and space for more, fullest first. Changes nothing. */
  /** How many people are in a room right now, and up to twelve of their names. Changes nothing. */
  private whoIsOn(): { online: number; names: string[] } {
    const people = [...this.rooms.values()].flatMap((r) => [...r.members.values()].filter((m) => !m.away));
    const names = [...new Set(people.map((m) => m.profile.name.slice(0, 16)))].slice(0, 12);
    return { online: people.length, names };
  }

  private openRooms(): OpenRoom[] {
    return [...this.rooms.values()]
      .map((r) => ({ room: r, people: [...r.members.values()].filter((m) => !m.away).length }))
      // Someone whose line has dropped is not really there, and a full room has no place left.
      .filter(({ room, people }) => people > 0 && room.members.size < NET.maxPlayers && !room.arena?.match.ended)
      .map(({ room, people }) => ({ code: room.code, people, mode: room.settings.mode, map: room.settings.map, playing: !!room.arena }))
      .sort((a, b) => b.people - a.people)
      .slice(0, 20);
  }

  /** Which of these friend codes are in a room now, and where. Changes nothing. */
  private presence(codes: unknown): Record<string, FriendStatus> {
    const friends: Record<string, FriendStatus> = {};
    if (!Array.isArray(codes)) return friends;
    const asked = new Set(codes.slice(0, MAX_FRIENDS).filter(isFriendCode));
    for (const room of this.rooms.values()) {
      for (const member of room.members.values()) {
        // Someone whose line has dropped is not really there.
        if (member.friend && !member.away && asked.has(member.friend)) friends[member.friend] = { name: member.profile.name, room: room.code };
      }
    }
    return friends;
  }

  private create(connection: Connection, profile: unknown, friend: unknown): void {
    if (this.rooms.size >= MAX_ROOMS) return connection.send({ t: 'error', message: 'The server is full. Try again shortly.' });
    let code = '';
    do {
      code = Array.from({ length: NET.codeLength }, () => ALPHABET[this.random(ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room: Room = { code, hostId: '', settings: { ...DEFAULTS }, members: new Map(), arena: null, events: [], over: 0 };
    this.rooms.set(code, room);
    this.add(room, connection, profile, friend);
  }

  private join(connection: Connection, code: string, profile: unknown, friend: unknown): void {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return connection.send({ t: 'error', message: 'No room has that code.', missing: true });
    if (room.arena?.match.ended) return connection.send({ t: 'error', message: 'That match is just ending. Try again in a moment.' });
    if (room.members.size >= NET.maxPlayers) return connection.send({ t: 'error', message: 'That room is full.' });
    const member = this.add(room, connection, profile, friend);
    // A match already under way takes them straight in.
    const { arena } = room;
    if (!arena?.join({ id: member.id, ...member.profile, team: null })) return;
    const { mode, map } = room.settings;
    connection.send({ t: 'start', mode, map, scoreLimit: arena.match.config.scoreLimit, state: arena.snapshot(member.id) });
  }

  private add(room: Room, connection: Connection, profile: unknown, friend: unknown): Member {
    const token = Array.from({ length: 28 }, () => ALPHABET[this.random(ALPHABET.length)]).join('');
    const member: Member = {
      id: `p${this.nextId++}`,
      connection,
      token,
      friend: isFriendCode(friend) ? friend : '',
      away: 0,
      profile: cleanProfile(profile),
      team: null,
      queue: [],
      budget: 0,
    };
    room.members.set(member.id, member);
    room.hostId ||= member.id;
    ensurePlayer(member.profile.name);
    this.where.set(connection, { room, member });
    this.announce(room);
    return member;
  }

  private start(room: Room, member: Member): void {
    if (member.id !== room.hostId || room.arena) return;
    const { mode, bots } = room.settings;
    if (!MODES[mode].teams && room.members.size + bots < 2) {
      return member.connection.send({ t: 'error', message: 'Invite a friend or add a bot first.' });
    }
    const players = [...room.members.values()].map((m) => ({ id: m.id, ...m.profile, team: m.team }));
    const { map } = room.settings;
    room.arena = new Arena(MAPS[map], players, { ...room.settings, seed: this.random(1_000_000) + 1 });
    room.events = [];
    room.over = 0;
    for (const m of room.members.values()) {
      m.queue = [];
      m.budget = 0;
      m.connection.send({ t: 'start', mode, map, scoreLimit: room.arena.match.config.scoreLimit, state: room.arena.snapshot(m.id) });
    }
    this.announce(room);
  }

  private publish(room: Room): void {
    const events = room.events;
    room.events = [];
    for (const m of room.members.values()) {
      // Anything about one person goes only to them.
      const mine = events.filter((e) => !((e.kind === 'item' && e.to !== null && e.to !== m.id) || (e.kind === 'push' && e.to !== m.id)));
      // A slow line skips a snapshot, but never one that carries news.
      if (m.connection.congested() && !mine.length) continue;
      m.connection.send({ t: 'state', state: room.arena!.snapshot(m.id), events: mine });
    }
  }

  private announce(room: Room): void {
    const info: RoomInfo = {
      code: room.code,
      hostId: room.hostId,
      settings: room.settings,
      members: [...room.members.values()].map((m) => ({ id: m.id, ...m.profile, team: m.team })),
      playing: !!room.arena,
    };
    for (const m of room.members.values()) m.connection.send({ t: 'room', room: info, you: m.id, token: m.token });
  }
}

export const STEP_MS = TICK_DT * 1000;
