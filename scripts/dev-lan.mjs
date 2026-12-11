#!/usr/bin/env node
// Run the app locally against a backend on another machine (e.g. a teammate's server on the same Wi-Fi).
//
//   npm run dev:lan -- http://192.168.58.71:8080        (or set MV_BACKEND_URL in .env.local)
//   then open http://localhost:3000
//
// Like Caddy in production, one origin serves everything: /api, /media and /ws (including the live
// WebSocket) go to the backend, every other request goes to `next dev`. The session cookie therefore
// stays first-party and the live socket connects as usual. No extra packages needed.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import { spawn } from 'node:child_process';

function envFile(name) {
  try {
    const line = fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
  } catch {
    return undefined;
  }
}

const raw = process.argv[2] ?? process.env.MV_BACKEND_URL ?? envFile('MV_BACKEND_URL');
if (!raw) {
  console.error('Give the backend address, e.g.  npm run dev:lan -- http://192.168.58.71:8080');
  process.exit(1);
}
const backend = new URL(raw.includes('://') ? raw : `http://${raw}`);
const PORT = Number(process.env.PORT ?? 3000);
const NEXT_PORT = PORT + 1;
const toBackend = (url) => /^\/(api|media|ws)(\/|$|\?)/.test(url ?? '');
const target = (url) => (toBackend(url) ? { host: backend.hostname, port: Number(backend.port || 80) } : { host: '127.0.0.1', port: NEXT_PORT });

const next = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['next', 'dev', '-p', String(NEXT_PORT)], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
next.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => next.kill(sig));

const server = http.createServer((req, res) => {
  const t = target(req.url);
  const headers = { ...req.headers };
  if (toBackend(req.url)) headers.host = backend.host;
  const up = http.request({ ...t, method: req.method, path: req.url, headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  up.on('error', (e) => {
    const where = toBackend(req.url) ? `the backend at ${backend.host}` : 'next dev (still starting?)';
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`Could not reach ${where}: ${e.message}`);
  });
  req.pipe(up);
});

// WebSocket upgrades: /ws to the backend, Next's hot reload to next dev. Raw pipe after re-sending the headers.
server.on('upgrade', (req, socket, head) => {
  const t = target(req.url);
  const up = net.connect(t.port, t.host, () => {
    const headers = { ...req.headers };
    if (toBackend(req.url)) headers.host = backend.host;
    const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (const [k, v] of Object.entries(headers)) for (const one of [v].flat()) lines.push(`${k}: ${one}`);
    up.write(lines.join('\r\n') + '\r\n\r\n');
    if (head?.length) up.write(head);
    up.pipe(socket).pipe(up);
  });
  up.on('error', () => socket.destroy());
  socket.on('error', () => up.destroy());
});

server.listen(PORT, () => {
  console.log(`\nMagnivision dev: http://localhost:${PORT}  (API, media and live socket -> ${backend.origin})\n`);
});
