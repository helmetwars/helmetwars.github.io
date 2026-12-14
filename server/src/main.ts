import { NET } from '@helmet-wars/shared';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRooms } from './attach';

/**
 * The online server: it serves the built game and runs the rooms. Everything travels over one
 * ordinary web port, so on a public host with HTTPS it gets through restrictive Wi-Fi.
 */
const PORT = Number(process.env.PORT) || NET.port;
const HOST = process.env.HOST || '0.0.0.0';
const SITE = resolve(process.env.SITE_DIR || fileURLToPath(new URL('../../client/dist', import.meta.url)));

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

let online: ReturnType<typeof attachRooms>;

const web = createServer((request, response) => {
  if (online.handle(request, response)) return;
  void (async () => {
    let path = '/';
    try {
      path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400);
      return response.end();
    }
    if (path === '/health') {
      response.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      return response.end(JSON.stringify({ ok: true, rooms: online.rooms.count }));
    }
    const file = resolve(SITE, `.${path === '/' ? '/index.html' : path}`);
    // Nothing outside the built game may be read.
    if (!file.startsWith(SITE + sep) || !(await stat(file).then((s) => s.isFile(), () => false))) {
      response.writeHead(404, { 'content-type': 'text/plain' });
      return response.end('Not found. Build the game first: npm run online');
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': path.startsWith('/assets/index') ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    response.end(await readFile(file));
  })().catch((error) => {
    console.error(error);
    response.writeHead(500);
    response.end();
  });
});

online = attachRooms(web);

web.listen(PORT, HOST, () => {
  console.log(`Helmet Wars server on http://localhost:${PORT}`);
  if (HOST !== '0.0.0.0') return;
  for (const addresses of Object.values(networkInterfaces())) {
    for (const a of addresses ?? []) {
      if (a.family === 'IPv4' && !a.internal) console.log(`Friends on the same Wi-Fi: http://${a.address}:${PORT}`);
    }
  }
});

process.on('SIGINT', () => process.exit(0));
// The host asks politely before restarting: warn every room, then stop. Kept under its 30 s limit.
const WARNING_SECONDS = 25;
process.on('SIGTERM', () => {
  online.rooms.closing(WARNING_SECONDS);
  setTimeout(() => process.exit(0), WARNING_SECONDS * 1000);
});
