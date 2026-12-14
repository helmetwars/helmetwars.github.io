import { NET, type ClientMessage } from '@helmet-wars/shared';
import { randomInt } from 'node:crypto';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { LIMITS, Seats, addressOf, originAllowed } from './guard';
import { httpRooms } from './http';
import { Rooms, STEP_MS, type Connection } from './rooms';

const MAX_CONNECTIONS = 400;
/** Messages a connection may send each second; the game needs about 65. */
const MESSAGES_PER_SECOND = 150;

/**
 * Runs the online rooms on a web server, under the game's own path. The game server uses this, and
 * so does the development page, so that making a room works without starting anything else.
 * `handle` serves the players whose network only allows ordinary web requests; call it first for
 * every request.
 */
export function attachRooms(web: Server): { rooms: Rooms; handle(request: IncomingMessage, response: ServerResponse): boolean; stop(): void } {
  const rooms = new Rooms(randomInt);
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const alive = new Map<WebSocket, boolean>();

  const seats = new Seats();
  const polled = httpRooms(rooms, () => polled.count + sockets.clients.size < MAX_CONNECTIONS, seats);

  sockets.on('connection', (socket, request) => {
    if (sockets.clients.size + polled.count > MAX_CONNECTIONS) return socket.close(1013, 'busy');
    const address = addressOf(request);
    if (!seats.take(address)) return socket.close(1013, 'too many');
    const idle = setTimeout(() => {
      if (!rooms.holds(connection)) socket.close(1000, 'idle');
    }, LIMITS.roomlessMs);
    const connection: Connection = {
      address,
      send: (message) => {
        if (socket.readyState !== WebSocket.OPEN) return;
        // A line that has stalled completely is dropped rather than buffered without end.
        if (socket.bufferedAmount > 2_000_000) return socket.terminate();
        socket.send(JSON.stringify(message));
      },
      congested: () => socket.bufferedAmount > 64_000,
    };
    alive.set(socket, true);
    let since = performance.now();
    let count = 0;
    socket.on('pong', () => alive.set(socket, true));
    socket.on('message', (data) => {
      const now = performance.now();
      if (now - since >= 1000) {
        since = now;
        count = 0;
      }
      if (++count > MESSAGES_PER_SECOND) return;
      try {
        rooms.receive(connection, JSON.parse(data.toString()) as ClientMessage);
      } catch (error) {
        console.warn('Ignored a bad message:', String(error));
      }
    });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      alive.delete(socket);
      clearTimeout(idle);
      seats.free(address);
      rooms.drop(connection);
    });
  });

  // Only the game's path is ours: other upgrades (such as the development page's own) pass by.
  const upgrade = (request: IncomingMessage, socket: unknown, head: unknown) => {
    if (new URL(request.url ?? '/', 'http://localhost').pathname !== NET.path) return;
    if (!originAllowed(request)) return (socket as { destroy(): void }).destroy();
    sockets.handleUpgrade(request, socket, head, (client) => sockets.emit('connection', client, request));
  };
  web.on('upgrade', upgrade);

  // Drop connections that have silently gone away.
  const check = setInterval(() => {
    for (const [socket, answered] of alive) {
      if (!answered) socket.terminate();
      else {
        alive.set(socket, false);
        socket.ping();
      }
    }
  }, 10_000);

  // Run matches at 60 ticks a second, catching up after short stalls.
  let last = performance.now();
  let owed = 0;
  const run = setInterval(() => {
    const now = performance.now();
    owed = Math.min(owed + now - last, STEP_MS * 8);
    last = now;
    while (owed >= STEP_MS) {
      owed -= STEP_MS;
      try {
        rooms.step();
      } catch (error) {
        console.error('A match tick failed:', error);
      }
    }
  }, 4);

  return {
    rooms,
    handle: polled.handle,
    stop() {
      polled.stop();
      clearInterval(check);
      clearInterval(run);
      web.off('upgrade', upgrade);
      for (const socket of alive.keys()) socket.terminate();
    },
  };
}
