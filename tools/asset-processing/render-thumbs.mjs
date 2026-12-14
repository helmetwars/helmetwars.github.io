// Renders every item's menu picture to client/public/thumbs, so the menus have pictures without 3D.
// Needs Google Chrome, and `npm run dev` in another terminal. Run: npm run thumbs
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const DEV = process.env.DEV_URL ?? 'http://localhost:5173';
const PORT = 5199;
const root = fileURLToPath(new URL('../../', import.meta.url));
const page = join(root, 'client/_thumbs.html');
const out = join(root, 'client/public/thumbs');

// Without the dev server Chrome would wait in silence until the time limit.
await fetch(DEV).catch(() => {
  console.error(`Nothing is answering at ${DEV}. Run \`npm run dev\` in another terminal, then \`npm run thumbs\` again.`);
  process.exit(1);
});

writeFileSync(
  page,
  `<!doctype html><html><body><script type="module">
import { COSMETICS, GRENADES, LOADOUT_OPTIONS } from '@helmet-wars/shared';
import { draw } from '/src/ui/thumbnails.ts';
import { thumbKey } from '/src/ui/thumbKey.ts';
import { lookOf } from '/src/ui/menu/common.tsx';
const send = (path, body) => fetch('http://localhost:${PORT}/' + path, { method: 'POST', mode: 'no-cors', body });
const looks = [
  ...COSMETICS.filter((c) => c.type !== 'tracer' && c.type !== 'finisher').map(lookOf),
  { helmet: 'striker', turn: 0 },
  ...LOADOUT_OPTIONS.flat().map((weapon) => ({ weapon })),
  ...Object.keys(GRENADES).map((grenade) => ({ grenade })),
];
const all = new Map(looks.map((look) => [thumbKey(look), look]));
for (const [key, look] of all) {
  try {
    await send(key, await draw(look, 256));
  } catch (error) {
    await send('error', JSON.stringify(look) + ' ' + error);
  }
}
await send('done', String(all.size));
</script></body></html>
`,
);

// Held until Chrome is closed: a file written into client/ makes the dev server reload the page, which starts over.
const pictures = new Map();
const errors = [];
let finish;
const done = new Promise((resolve) => (finish = resolve));
const server = createServer((request, response) => {
  let body = '';
  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    const name = request.url.slice(1);
    if (name === 'done') finish();
    else if (name === 'error') errors.push(body);
    else if (/^[a-z0-9]+$/.test(name) && body.startsWith('data:image/png;base64,')) {
      pictures.set(name, Buffer.from(body.slice(body.indexOf(',') + 1), 'base64'));
    }
    response.end();
  });
}).listen(PORT, '127.0.0.1');

const profile = mkdtempSync(join(tmpdir(), 'hw-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--use-angle=metal', '--remote-debugging-port=0', `${DEV}/_thumbs.html`], { stdio: 'ignore' });
const timeout = setTimeout(() => {
  errors.push('Timed out');
  finish();
}, 300000);
await done;
clearTimeout(timeout);
chrome.kill();
server.close();
rmSync(page, { force: true });
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
// A failed run leaves the pictures from the last good one in place.
if (!errors.length) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, png] of pictures) writeFileSync(join(out, `${name}.png`), png);
  writeFileSync(join(root, 'client/src/data/thumbs.json'), `${JSON.stringify([...pictures.keys()].sort(), null, 1)}\n`);
  console.log(`${pictures.size} pictures written`);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
