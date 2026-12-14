import { NET, type ServerMessage } from '@helmet-wars/shared';
import { describe, expect, it } from 'vitest';
import { LIMITS, Seats, originAllowed } from '../server/src/guard';
import { Rooms, type Connection } from '../server/src/rooms';

const profile = { name: 'Ada', helmet: 'striker' as const, skin: '', wrap: '', tool: '', tracer: '', finisher: '', loadout: ['ripper' as const, 'sidekick' as const] };
const player = (address = '') => {
  const inbox: ServerMessage[] = [];
  const connection: Connection = { send: (m) => inbox.push(m), congested: () => false, address };
  return { connection, inbox, error: () => [...inbox].reverse().find((m) => m.t === 'error') };
};
const request = (origin: string | undefined, host = 'helmet-wars.onrender.com') => ({ headers: { origin, host }, socket: {} }) as unknown as Parameters<typeof originAllowed>[0];

describe('server limits', () => {
  it('lets in the game and this computer, and no other site', () => {
    expect(originAllowed(request('https://helmetwars.github.io'))).toBe(true);
    expect(originAllowed(request('http://localhost:5173'))).toBe(true);
    expect(originAllowed(request('http://192.168.1.4:8787', '192.168.1.4:8787'))).toBe(true);
    expect(originAllowed(request('https://copy.example.com'))).toBe(false);
    expect(originAllowed(request('https://helmetwars.github.io.evil.com'))).toBe(false);
    expect(originAllowed(request(undefined))).toBe(false);
    const local = (headers: object) => ({ headers, socket: { remoteAddress: '127.0.0.1' } }) as unknown as Parameters<typeof originAllowed>[0];
    expect(originAllowed(local({}))).toBe(true);
    expect(originAllowed(local({ 'x-forwarded-for': '203.0.113.9' }))).toBe(false);
  });

  it('caps the connections from one address', () => {
    const seats = new Seats();
    for (let i = 0; i < LIMITS.connections; i++) expect(seats.take('1.2.3.4')).toBe(true);
    expect(seats.take('1.2.3.4')).toBe(false);
    expect(seats.take('5.6.7.8')).toBe(true);
    seats.free('1.2.3.4');
    expect(seats.take('1.2.3.4')).toBe(true);
  });

  it('keeps a name with the first player who used it', () => {
    const rooms = new Rooms((n) => Math.floor(Math.random() * n));
    const first = player();
    const second = player();
    rooms.receive(first.connection, { t: 'create', v: NET.version, id: 'a'.repeat(32), profile });
    rooms.receive(second.connection, { t: 'create', v: NET.version, id: 'b'.repeat(32), profile });
    expect(second.error()).toMatchObject({ message: expect.stringContaining('using that name') });
    rooms.receive(second.connection, { t: 'create', v: NET.version, id: 'b'.repeat(32), profile: { ...profile, name: 'Player 4' } });
    expect(rooms.holds(second.connection)).toBe(true);
  });

  it('limits new rooms from one address', () => {
    const rooms = new Rooms((n) => Math.floor(Math.random() * n));
    const one = player('9.9.9.9');
    for (let i = 0; i < LIMITS.roomsPerMinute + 1; i++) rooms.receive(one.connection, { t: 'create', v: NET.version, profile });
    expect(one.error()).toMatchObject({ message: expect.stringContaining('Too many new rooms') });
  });

  it('warns every room before the server stops', () => {
    const rooms = new Rooms((n) => Math.floor(Math.random() * n));
    const one = player();
    rooms.receive(one.connection, { t: 'create', v: NET.version, profile });
    rooms.closing(25);
    expect(one.inbox.at(-1)).toEqual({ t: 'closing', seconds: 25 });
  });
});
