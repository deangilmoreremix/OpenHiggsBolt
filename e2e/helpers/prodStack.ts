/**
 * Serves the PRODUCTION Next build (`next start`) behind a small proxy that adds the response headers netlify.toml would add on Netlify
 * ([[headers]] rules), so Content-Security-Policy and cache headers are exercised the way a deploy serves them. Not a Netlify emulator:
 * only `for = "..."` header rules are applied (later rules win per header name, like Netlify), and every request is logged.
 *
 * `next start` runs with throw-away Clerk-shaped keys only so the real middleware (and its real CSP) can run offline; no Clerk
 * request can succeed and none is needed.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

export interface HeaderRule { for: string; values: Record<string, string> }

export function parseNetlifyHeaders(toml: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  let cur: HeaderRule | null = null;
  let inValues = false;
  for (const raw of toml.split('\n')) {
    const line = raw.trim();
    if (line === '[[headers]]') { cur = { for: '', values: {} }; rules.push(cur); inValues = false; continue; }
    if (line.startsWith('[')) { inValues = line === '[headers.values]' && !!cur; if (!inValues && line !== '[headers.values]') cur = null; continue; }
    if (!cur || !line || line.startsWith('#')) continue;
    const m = /^([A-Za-z0-9_-]+)\s*=\s*"(.*)"\s*$/.exec(line);
    if (!m) continue;
    if (!inValues && m[1] === 'for') cur.for = m[2];
    else if (inValues) cur.values[m[1]] = m[2];
  }
  return rules.filter((r) => r.for);
}

export const matchesRule = (pattern: string, pathname: string): boolean =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(pathname);

export interface LoggedRequest { method: string; path: string; status: number; contentType: string; bytes: number; cacheControl: string }

export interface ProdStack {
  origin: string;
  log: LoggedRequest[];
  /** paths containing any of these strings answer 404 (simulates a deleted/undeployed asset) */
  block: Set<string>;
  headersFor(pathname: string): Record<string, string>;
  stop(): Promise<void>;
}

const freePort = () => new Promise<number>((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => res(p)); }); });

export async function startProdStack(root = process.cwd()): Promise<ProdStack> {
  if (!fs.existsSync(path.join(root, '.next/BUILD_ID'))) throw new Error('No production build found: run `SMARTSALES_E2E_HARNESS=1 npx next build` first.');
  const rules = parseNetlifyHeaders(fs.readFileSync(path.join(root, 'netlify.toml'), 'utf8'));
  const nextPort = await freePort();
  const pk = ['pk', 'live', Buffer.from('clerk.e2e.invalid$').toString('base64').replace(/=+$/, '')].join('_');
  const child: ChildProcess = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-p', String(nextPort)], {
    cwd: root, env: { ...process.env, NODE_ENV: 'production', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, CLERK_SECRET_KEY: ['sk', 'live', 'e2e-placeholder-not-a-real-key'].join('_'), NEXT_TELEMETRY_DISABLED: '1' }, stdio: 'ignore',
  });
  const log: LoggedRequest[] = [];
  const block = new Set<string>();
  const headersFor = (pathname: string) => {
    const out: Record<string, string> = {};
    for (const r of rules) if (matchesRule(r.for, pathname)) Object.assign(out, r.values);
    return out;
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const entry: LoggedRequest = { method: req.method ?? 'GET', path: url.pathname, status: 0, contentType: '', bytes: 0, cacheControl: '' };
    if ([...block].some((b) => url.pathname.includes(b))) { entry.status = 404; log.push(entry); res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    const up = http.request({ host: '127.0.0.1', port: nextPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${nextPort}` } }, (ur) => {
      const h: Record<string, string | string[]> = {};
      for (const [k, v] of Object.entries(ur.headers)) if (v !== undefined) h[k] = v;
      const extra = headersFor(url.pathname);
      for (const [k, v] of Object.entries(extra)) {
        const existing = Object.keys(h).find((e) => e.toLowerCase() === k.toLowerCase());
        // two Content-Security-Policy headers are both enforced by the browser (the strictest combination), which is the worst case on Netlify
        if (k.toLowerCase() === 'content-security-policy' && existing) h[existing] = ([] as string[]).concat(h[existing] as string, v);
        else h[existing ?? k] = v;
      }
      entry.status = ur.statusCode ?? 0; entry.contentType = String(ur.headers['content-type'] ?? ''); entry.cacheControl = String(h['Cache-Control'] ?? h['cache-control'] ?? '');
      res.writeHead(ur.statusCode ?? 502, h);
      ur.on('data', (c: Buffer) => { entry.bytes += c.length; });
      ur.pipe(res);
      ur.on('end', () => log.push(entry));
    });
    up.on('error', () => { entry.status = 502; log.push(entry); res.writeHead(502).end(); });
    req.pipe(up);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    try { const r = await fetch(`http://127.0.0.1:${nextPort}/favicon.svg`); if (r.status < 500) break; } catch { /* not up yet */ }
    if (Date.now() > deadline) { child.kill(); throw new Error('next start did not become ready'); }
    await new Promise((r) => setTimeout(r, 300));
  }
  log.length = 0;
  return { origin, log, block, headersFor, async stop() { child.kill('SIGTERM'); await new Promise<void>((r) => server.close(() => r())); } };
}
