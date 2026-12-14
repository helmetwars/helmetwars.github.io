/** Who may connect, and how much of the server one address may take. */
import type { IncomingMessage } from 'node:http';

export const LIMITS = {
  /** Open connections from one address at a time. A whole school can share one, so not too low. */
  connections: 6,
  /** New rooms one address may make in a minute. */
  roomsPerMinute: 3,
  /** A connection that has joined no room by now is closed. */
  roomlessMs: 60_000,
} as const;

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/** The game's public home. More can be added with ALLOWED_ORIGINS (comma separated). */
const PUBLIC = ['https://helmetwars.github.io'];

/**
 * A browser says which site its page came from. Allowed: the public game, this computer, the site
 * this server itself is serving (also on a home network), and any listed by the owner.
 */
export function originAllowed(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  // Browsers always say. Only a program on this computer, not one passed on by a proxy, may stay quiet.
  if (typeof origin !== 'string') return !request.headers['x-forwarded-for'] && LOOPBACK.includes(request.socket.remoteAddress ?? '');
  const extra = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  if (PUBLIC.includes(origin) || extra.includes(origin)) return true;
  const match = /^https?:\/\/(\[[^\]]+\]|[^/:]+)(?::(\d+))?$/.exec(origin);
  if (!match) return false;
  if (['localhost', '127.0.0.1', '[::1]'].includes(match[1]!)) return true;
  return origin.replace(/^https?:\/\//, '') === request.headers.host;
}

/**
 * The address a request came from, or '' for this computer, which is never limited. Behind the
 * host's proxy the first forwarded address is the player's.
 */
export function addressOf(request: IncomingMessage): string {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
  const address = first || request.socket.remoteAddress || '';
  return LOOPBACK.includes(address) ? '' : address;
}

/** Counts open connections by address. */
export class Seats {
  private readonly taken = new Map<string, number>();

  take(address: string): boolean {
    if (!address) return true;
    const now = this.taken.get(address) ?? 0;
    if (now >= LIMITS.connections) return false;
    this.taken.set(address, now + 1);
    return true;
  }

  free(address: string): void {
    const now = this.taken.get(address);
    if (now === undefined) return;
    if (now <= 1) this.taken.delete(address);
    else this.taken.set(address, now - 1);
  }
}
