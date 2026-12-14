import { NET, type ClientMessage, type ServerMessage } from '@helmet-wars/shared';
import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { LIMITS, addressOf, originAllowed, type Seats } from './guard';
import type { Connection, Rooms } from './rooms';

/**
 * Rooms over ordinary web requests, for networks that do not let a WebSocket through. A player's
 * game repeatedly sends what it has to say and collects what is waiting for it, one request at a
 * time. To the rooms this is just another connection.
 */
const PREFIX = `${NET.path}/http`;
/** A player not heard from for this long has gone. */
const SILENT_MS = 8000;
const MAX_BODY = 32_000;
/** Messages a connection may send each second; the game needs about 65. */
const MESSAGES_PER_SECOND = 150;
/** Waiting messages beyond this mean the player has stalled. */
const MAX_WAITING = 200;

interface Poller {
  connection: Connection;
  waiting: ServerMessage[];
  heard: number;
  since: number;
  count: number;
  opened: number;
}

export function httpRooms(rooms: Rooms, room: () => boolean, seats: Seats) {
  const pollers = new Map<string, Poller>();

  const drop = (id: string) => {
    const poller = pollers.get(id);
    if (!poller) return;
    pollers.delete(id);
    seats.free(poller.connection.address ?? '');
    rooms.drop(poller.connection);
  };

  const open = (address: string): string => {
    const id = randomBytes(18).toString('hex');
    const waiting: ServerMessage[] = [];
    const connection: Connection = {
      address,
      send: (message) => {
        const last = waiting.at(-1);
        // Only the newest picture of a match matters, but no event may be lost.
        if (message.t === 'state' && last?.t === 'state') waiting[waiting.length - 1] = { ...message, events: [...last.events, ...message.events] };
        else waiting.push(message);
        if (waiting.length > MAX_WAITING) drop(id);
      },
      congested: () => false,
    };
    pollers.set(id, { connection, waiting, heard: performance.now(), since: performance.now(), count: 0, opened: performance.now() });
    return id;
  };

  const reply = (response: ServerResponse, status: number, body: unknown, origin = '') => {
    // Only the sites allowed to connect may read the answer.
    response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...(origin && { 'access-control-allow-origin': origin, vary: 'origin' }) });
    response.end(JSON.stringify(body));
  };

  const exchange = (response: ServerResponse, id: string, body: string, origin: string) => {
    const poller = pollers.get(id);
    if (!poller) return reply(response, 410, { gone: true }, origin);
    const now = performance.now();
    poller.heard = now;
    if (now - poller.since >= 1000) {
      poller.since = now;
      poller.count = 0;
    }
    let messages: unknown = [];
    try {
      messages = body ? JSON.parse(body) : [];
    } catch {
      return reply(response, 400, { bad: true }, origin);
    }
    if (Array.isArray(messages)) {
      for (const message of messages) {
        if (++poller.count > MESSAGES_PER_SECOND * 1.5) break;
        try {
          rooms.receive(poller.connection, message as ClientMessage);
        } catch (error) {
          console.warn('Ignored a bad message:', String(error));
        }
      }
    }
    reply(response, 200, poller.waiting.splice(0), origin);
  };

  const check = setInterval(() => {
    const now = performance.now();
    for (const [id, poller] of pollers) if (now - poller.heard > SILENT_MS || (now - poller.opened > LIMITS.roomlessMs && !rooms.holds(poller.connection))) drop(id);
  }, 2000);

  return {
    /** Answers a request if it is one of ours. */
    handle(request: IncomingMessage, response: ServerResponse): boolean {
      const url = new URL(request.url ?? '/', 'http://localhost');
      if (!url.pathname.startsWith(`${PREFIX}/`)) return false;
      const action = url.pathname.slice(PREFIX.length + 1);
      if (request.method !== 'POST') {
        reply(response, 405, { post: true });
        return true;
      }
      if (!originAllowed(request)) {
        reply(response, 403, { origin: false });
        return true;
      }
      const origin = String(request.headers.origin ?? '');
      let body = '';
      let over = false;
      request.on('data', (chunk) => {
        if (over) return;
        body += String(chunk);
        over = body.length > MAX_BODY;
      });
      request.on('end', () => {
        if (over) return reply(response, 413, { large: true }, origin);
        if (action === 'open') {
          const address = addressOf(request);
          if (!room() || !seats.take(address)) return reply(response, 503, { busy: true }, origin);
          return reply(response, 200, { id: open(address) }, origin);
        }
        if (action.startsWith('x/')) return exchange(response, action.slice(2), body, origin);
        reply(response, 404, { unknown: true }, origin);
      });
      return true;
    },
    get count() {
      return pollers.size;
    },
    stop() {
      clearInterval(check);
      pollers.clear();
    },
  };
}
