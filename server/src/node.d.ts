/** The few parts of Node and `ws` the server uses, declared here to avoid extra type packages. */
declare const process: {
  env: Record<string, string | undefined>;
  cwd(): string;
  on(event: string, listener: () => void): void;
  exit(code?: number): never;
};
declare const console: { log(...args: unknown[]): void; warn(...args: unknown[]): void; error(...args: unknown[]): void };
declare function setInterval(handler: () => void, ms: number): unknown;
declare function setTimeout(handler: () => void, ms: number): unknown;
declare function clearTimeout(timer: unknown): void;
declare function clearInterval(timer: unknown): void;
declare const performance: { now(): number };

declare module 'node:http' {
  export interface IncomingMessage {
    url?: string;
    method?: string;
    headers: Record<string, string | string[] | undefined>;
    socket: { remoteAddress?: string };
    on(event: 'data', listener: (chunk: unknown) => void): void;
    on(event: 'end', listener: () => void): void;
  }
  export interface ServerResponse {
    writeHead(status: number, headers?: Record<string, string>): void;
    end(body?: unknown): void;
  }
  export interface Server {
    on(event: 'upgrade', listener: (request: IncomingMessage, socket: unknown, head: unknown) => void): void;
    off(event: 'upgrade', listener: (request: IncomingMessage, socket: unknown, head: unknown) => void): void;
    listen(port: number, host: string, ready?: () => void): void;
    close(done?: () => void): void;
    address(): { port: number } | string | null;
  }
  export function createServer(handler: (request: IncomingMessage, response: ServerResponse) => void): Server;
}
declare module 'node:fs/promises' {
  export function readFile(path: string): Promise<Uint8Array>;
  export function stat(path: string): Promise<{ isFile(): boolean }>;
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
  export function extname(path: string): string;
  export const sep: string;
}
declare module 'node:url' {
  export function fileURLToPath(url: unknown): string;
}
declare module 'node:os' {
  export function networkInterfaces(): Record<string, { family: string; internal: boolean; address: string }[] | undefined>;
}
declare module 'node:crypto' {
  export function randomInt(max: number): number;
  export function randomBytes(size: number): { toString(encoding: 'hex'): string };
}
declare module 'ws' {
  import type { IncomingMessage } from 'node:http';
  export class WebSocket {
    static readonly OPEN: number;
    readyState: number;
    bufferedAmount: number;
    send(data: string): void;
    close(code?: number, reason?: string): void;
    terminate(): void;
    ping(): void;
    on(event: 'message', listener: (data: { toString(): string }) => void): void;
    on(event: 'close' | 'pong' | 'error', listener: () => void): void;
  }
  export class WebSocketServer {
    constructor(options: { noServer: true; maxPayload: number });
    handleUpgrade(request: IncomingMessage, socket: unknown, head: unknown, done: (client: WebSocket) => void): void;
    emit(event: 'connection', client: WebSocket, request: IncomingMessage): void;
    clients: Set<WebSocket>;
    on(event: 'connection', listener: (socket: WebSocket, request: IncomingMessage) => void): void;
    close(): void;
  }
}
declare class URL {
  constructor(url: string, base?: string | URL);
  pathname: string;
}
interface ImportMeta {
  url: string;
}
