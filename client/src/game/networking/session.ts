import { NET, type ClientMessage, type NetProfile, type OpenRoom, type RoomInfo, type RoomSettings, type ServerMessage } from '@helmet-wars/shared';
import { TRANSPORTS, type Link, type Transport } from './transport';

type Message<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

/**
 * Where to look for rooms, best first. A public server (set VITE_ONLINE_SERVER when building) is
 * reachable from any Wi-Fi, so it comes first. Then the machine that served this page, which
 * covers friends on the same network.
 */
export function serverAddresses(): string[] {
  const { protocol, host } = window.location;
  // The page comes from the game server (or the development server), which runs the rooms itself.
  const here = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}${NET.path}`;
  return [...new Set([publicServer(), here].filter((a) => !!a))];
}

/** The public game server this page was built for, if any. */
export const publicServer = () => (import.meta.env?.VITE_ONLINE_SERVER as string | undefined)?.trim() || '';

/** The longest a sleeping server is given to start up. */
const WAKE_MS = 75_000;

/**
 * A public server on a free plan goes to sleep when nobody plays, and takes up to a minute to
 * start again. Asking its health page wakes it, before any room is asked for.
 */
async function wake(address: string): Promise<void> {
  if (address !== publicServer()) return;
  const health = new URL(address.replace(/^ws/, 'http'));
  health.pathname = '/health';
  await fetch(health, { cache: 'no-store', signal: AbortSignal.timeout(WAKE_MS) }).then((r) => r.body?.cancel(), () => {});
}

/** This browser's secret id, which keeps your online name yours. */
function playerId(): string {
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const saved = localStorage.getItem('helmet-wars-player-id');
    if (saved) return saved;
    const id = fresh();
    localStorage.setItem('helmet-wars-player-id', id);
    return id;
  } catch {
    return fresh();
  }
}

export interface SessionState {
  status: 'idle' | 'connecting' | 'lobby' | 'playing';
  room: RoomInfo | null;
  you: string;
  error: string;
  /** The line dropped and your place is being taken back. */
  reconnecting: boolean;
  /** Seconds until the server restarts, when it has said so. */
  closing?: number;
}

const IDLE: SessionState = { status: 'idle', room: null, you: '', error: '', reconnecting: false };
const REPLY_MS = 6000;
/** A running match sends constantly; this much quiet means the line is dead. */
const QUIET_MS = 6000;

/** Your connection to an online room. */
export class Session {
  state: SessionState = IDLE;
  onChange: (state: SessionState) => void = () => {};
  onStart: (start: Message<'start'>) => void = () => {};
  /** Set by the running match. */
  onState: (update: Message<'state'>) => void = () => {};
  /** The connection was lost while in a room, and could not be taken back. */
  onLost: () => void = () => {};
  /** The match finished while you were disconnected: you are back in the room. */
  onReturn: () => void = () => {};
  private link: Link | null = null;
  private pings: ReturnType<typeof setInterval> | null = null;
  private attempt = 0;
  private token = '';
  private watch: ReturnType<typeof setInterval> | undefined;
  private heard = 0;
  private countdown: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly addresses: () => string[] = serverAddresses,
    private readonly transports: readonly Transport[] = TRANSPORTS,
  ) {}

  create(profile: NetProfile): void {
    void this.enter({ t: 'create', v: NET.version, id: playerId(), profile });
  }

  join(code: string, profile: NetProfile): void {
    void this.enter({ t: 'join', v: NET.version, id: playerId(), code: code.trim().toUpperCase(), profile });
  }

  /** Rooms with people in them that you can join, fullest first. Null when no server answered. */
  async openRooms(): Promise<{ rooms: OpenRoom[]; online: number; names: string[] } | null> {
    for (const address of this.addresses()) {
      const reply = await this.ask(address, { t: 'list', v: NET.version });
      if (!reply) continue;
      reply.link.close();
      if (reply.first.t === 'list') return { rooms: reply.first.rooms, online: reply.first.online ?? 0, names: reply.first.names ?? [] };
    }
    return null;
  }

  settings(settings: RoomSettings): void {
    this.send({ t: 'settings', settings });
  }

  profile(profile: NetProfile): void {
    this.send({ t: 'profile', profile });
  }

  team(team: number | null): void {
    this.send({ t: 'team', team });
  }

  start(): void {
    this.send({ t: 'start' });
  }

  leave(): void {
    this.attempt++;
    this.send({ t: 'leave' });
    this.drop();
    this.set(IDLE);
  }

  send(message: ClientMessage): void {
    this.link?.send(message);
  }

  private set(patch: Partial<SessionState>): void {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  private drop(): void {
    clearInterval(this.watch);
    clearInterval(this.countdown);
    if (this.pings) clearInterval(this.pings);
    this.link?.close();
    this.link = null;
    // No connection, no ping to show.
    ping.ms = null;
  }

  /** Tries each server in turn until one lets you in. */
  private async enter(request: ClientMessage): Promise<void> {
    const attempt = ++this.attempt;
    this.drop();
    this.set({ ...IDLE, status: 'connecting' });
    let reason = 'Could not reach a game server. Check your connection and try again.';
    for (const address of this.addresses()) {
      await wake(address);
      if (attempt !== this.attempt) return;
      const reply = await this.ask(address, request);
      if (attempt !== this.attempt) return reply?.link.close();
      if (!reply) continue;
      const { link, first } = reply;
      if (first.t === 'room') return this.settle(link, first);
      link.close();
      if (first.t === 'error') {
        reason = first.message;
        // Another server may have the room; any other refusal is final.
        if (!first.missing) break;
      }
    }
    this.set({ ...IDLE, error: reason });
  }

  /** Settles onto a line that has let you into a room. */
  private settle(link: Link, first: ServerMessage): void {
    this.link = link;
    this.startPings();
    link.onmessage = (message) => this.receive(message);
    link.onclose = () => void this.recover();
    this.heard = Date.now();
    clearInterval(this.watch);
    this.watch = setInterval(() => {
      if (this.state.status === 'playing' && !this.state.reconnecting && Date.now() - this.heard > QUIET_MS) void this.recover();
    }, 1000);
    this.receive(first);
  }

  /** The line dropped: get back to your place before the server gives it away. */
  private async recover(): Promise<void> {
    const attempt = ++this.attempt;
    const was = this.state.status;
    const token = this.token;
    this.drop();
    this.set({ reconnecting: true, error: 'Reconnecting…' });
    const until = Date.now() + (NET.holdSeconds - 2) * 1000;
    while (token && Date.now() < until) {
      for (const address of this.addresses()) {
        const reply = await this.ask(address, { t: 'resume', v: NET.version, token });
        if (attempt !== this.attempt) return reply?.link.close();
        if (!reply) continue;
        if (reply.first.t === 'room') {
          const playing = reply.first.room.playing;
          this.set({ reconnecting: false });
          this.settle(reply.link, reply.first);
          if (was === 'playing' && !playing) this.onReturn();
          return;
        }
        reply.link.close();
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
      if (attempt !== this.attempt) return;
    }
    this.set({ ...IDLE, error: 'The connection to the room was lost.' });
    this.onLost();
  }

  /** Says one thing to a server, by whichever means gets an answer. */
  private async ask(address: string, request: ClientMessage): Promise<{ link: Link; first: ServerMessage } | null> {
    for (const transport of this.transports) {
      const link = await transport(address);
      if (!link) continue;
      const first = await new Promise<ServerMessage | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), REPLY_MS);
        const done = (message: ServerMessage | null) => {
          clearTimeout(timer);
          resolve(message);
        };
        link.onmessage = done;
        link.onclose = () => done(null);
        link.send(request);
      });
      if (first) return { link, first };
      link.close();
    }
    return null;
  }

  private receive(message: ServerMessage): void {
    this.heard = Date.now();
    if (message.t === 'room') {
      if (message.token) this.token = message.token;
      this.set({ room: message.room, you: message.you, status: message.room.playing ? 'playing' : 'lobby', error: '' });
    } else if (message.t === 'error') this.set({ error: message.message });
    else if (message.t === 'start') this.onStart(message);
    else if (message.t === 'state') this.onState(message);
    else if (message.t === 'closing') this.closing(message.seconds);
    else if (message.t === 'pong') ping.ms = Math.max(0, Math.round(Date.now() - message.at));
  }

  /** Counts down to a server restart, then goes back to the menu while the line is still up. */
  private closing(seconds: number): void {
    clearInterval(this.countdown);
    let left = Math.max(1, Math.round(seconds));
    this.set({ closing: left });
    this.countdown = setInterval(() => {
      if (--left > 0) return this.set({ closing: left });
      this.leave();
      this.set({ error: 'The server restarted for an update. Start a new room in a minute.' });
      this.onLost();
    }, 1000);
  }

  /** Measures the connection every 2 seconds while it is open. */
  private startPings(): void {
    if (this.pings) clearInterval(this.pings);
    this.pings = setInterval(() => {
      if (!this.link) return;
      this.link.send({ t: 'ping', at: Date.now() });
    }, 2000);
  }
}

/** Round-trip time to the online server in milliseconds; null when not connected or not yet answered. */
export const ping: { ms: number | null } = { ms: null };
