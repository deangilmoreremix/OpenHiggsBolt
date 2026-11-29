/**
 * Smartvid Downloader gate — host glue for the vendored upstream Smartvid Downloader web app (apps/smartvid).
 *
 * Upstream Smartvid Downloader is single-tenant with no login (it can browse server folders and change its download
 * directory), so it is only reachable through this gate.
 * Any signed-in user may use it. Optional restriction: SMARTVID_ALLOWED_USERS="user_123,admin@example.com" (Clerk user id or email).
 */
import { createHmac } from 'node:crypto';

const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'host', 'content-length']);

const allowList = (env) => (env.SMARTVID_ALLOWED_USERS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

/** Any signed-in user may use it. Setting SMARTVID_ALLOWED_USERS narrows that to the listed users. All users share one queue and library. */
export const isAllowed = (user, env = process.env) => {
  if (!user?.id) return false;
  const list = allowList(env);
  // No allowlist: every signed-in user, but only when each user gets a private library (SMARTVID_PER_USER=1, also set on the
  // web edition as VIDBEE_PER_USER=1). Otherwise everyone would share one library, so it stays closed.
  if (!list.length) return env.SMARTVID_PER_USER === '1';
  return [user.id, ...(user.emails || [])].filter(Boolean).some((v) => list.includes(String(v).toLowerCase()));
};

/** Opaque, stable per-user id (32 hex) that names the user's folders on the web edition; same derivation as remix-new-editor's gate. */
export const USER_HEADER = 'x-smartvid-user';
export const userKey = (userId, env = process.env) =>
  createHmac('sha256', env.SMARTVID_GATE_TOKEN || '').update(`vidbee-user:${userId}`).digest('hex').slice(0, 32);

/** Upstream's built JS/CSS/icons are public code; everything else (rpc, events, files, images, pages) is gated. */
export const isPublicAsset = (method, pathname) =>
  method === 'GET' && (/^\/vidbee\/assets\/[\w.\-]+$/.test(pathname) || /^\/vidbee\/(favicon\.ico|app-icon\.png|web-shim\.js)$/.test(pathname));

/** Stream a request to the Smartvid Downloader web server (pages + /rpc + /events SSE + /files + /images). */
export async function proxyToSmartvid(request, target = process.env.SMARTVID_WEB_URL || 'http://127.0.0.1:3300', user = null) {
  if (process.env.NODE_ENV === 'production' && !process.env.SMARTVID_WEB_URL && target === 'http://127.0.0.1:3300') {
    return new Response('Smartvid Downloader is not configured (SMARTVID_WEB_URL).', { status: 503, headers: { 'content-type': 'text/plain' } });
  }
  const url = new URL(request.url);
  const headers = new Headers();
  for (const [k, v] of request.headers) if (!HOP.has(k.toLowerCase()) && !['cookie', 'authorization', 'x-smartvid-gate', 'x-vidbee-gate', USER_HEADER].includes(k.toLowerCase())) headers.set(k, v);
  // Shared secret: the web edition answers only requests that carry it (SMARTVID_GATE_TOKEN, the same value on both sides).
  if (process.env.SMARTVID_GATE_TOKEN) { headers.set('x-smartvid-gate', process.env.SMARTVID_GATE_TOKEN); headers.set('x-vidbee-gate', process.env.SMARTVID_GATE_TOKEN); }
  // Replaces anything the visitor sent: the web edition trusts this header to pick the user's private library.
  if (user?.id) headers.set(USER_HEADER, userKey(user.id));
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  try {
    // Next.js strips trailing slashes while upstream redirects /vidbee -> /vidbee/; serve the root directly to avoid a loop.
    const pathname = url.pathname === '/vidbee' ? '/vidbee/' : url.pathname;
    // A hung upstream must not hold the connection forever: limit the wait for the first response only (live streams then run on).
    const waitMs = Number(process.env.SMARTVID_UPSTREAM_TIMEOUT_MS) || 60_000;
    const hung = new AbortController();
    const timer = setTimeout(() => hung.abort(), waitMs);
    let res;
    try {
      res = await fetch(new URL(`${pathname}${url.search}`, target), { method: request.method, headers, body: hasBody ? request.body : undefined, duplex: hasBody ? 'half' : undefined, redirect: 'manual', signal: AbortSignal.any([request.signal, hung.signal]) });
    } finally {
      clearTimeout(timer);
    }
    const out = new Headers();
    for (const [k, v] of res.headers) if (!HOP.has(k.toLowerCase()) && k.toLowerCase() !== 'content-encoding') out.set(k, v);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
  } catch {
    return new Response('Smartvid Downloader service is not running.', { status: 502, headers: { 'content-type': 'text/plain' } });
  }
}

export async function handleSmartvid(request, { user, target } = {}) {
  const { pathname } = new URL(request.url);
  if (!isPublicAsset(request.method, pathname)) {
    if (!user?.id) return new Response('Sign in to use Smartvid Downloader.', { status: 401, headers: { 'content-type': 'text/plain' } });
    if (!isAllowed(user)) return new Response('Smartvid Downloader is not enabled for your account. Ask an admin to add you to SMARTVID_ALLOWED_USERS.', { status: 403, headers: { 'content-type': 'text/plain' } });
  }
  return proxyToSmartvid(request, target, user);
}
