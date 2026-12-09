// Public landing pages (/p/<slug>) may load the owner's own tracking (Tag Manager, Google Analytics, Facebook and TikTok
// pixels), set on a page's sign-up form. Those hosts are allowed on /p/ only; every other route keeps the stricter policy.
const SCRIPT = 'https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com';
const CONNECT = 'https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://www.facebook.com https://connect.facebook.net https://analytics.tiktok.com https://*.tiktok.com';

/** @param {string} csp the app's policy @param {string} [pathname] */
export function withPageTracking(csp, pathname = '') {
  if (!String(pathname).startsWith('/p/')) return csp;
  return csp.split('; ').map((d) => (d.startsWith('script-src ') ? `${d} ${SCRIPT}` : d.startsWith('connect-src ') ? `${d} ${CONNECT}` : d)).join('; ');
}

// ---- embedding (VP-110): which sites may put /p/<key> in an iframe. The value comes from the page's saved embed origins,
// which middleware cannot read itself, so it asks /api/landing-pages/frame-policy. Only framed loads (or ?embed=1) pay for that.
const PAGE_PATH = /^\/p\/([^/]+)\/?$/;
const SAFE_SOURCES = /^[A-Za-z0-9'\-:/.* ]{1,2200}$/;

/** The page key of /p/<key>, or '' for any other path. */
export const pageKeyOf = (pathname = '') => { const m = PAGE_PATH.exec(String(pathname)); if (!m) return ''; try { return decodeURIComponent(m[1]); } catch { return ''; } };

/** True when the request is a framed load of a page or the documented embed mode. */
export const isFramedLoad = (headers, searchParams) => searchParams?.get('embed') === '1' || /^i?frame$/i.test(headers?.get('sec-fetch-dest') || '');

/** Adds `frame-ancestors <value>` to a policy. A value that could break out of the directive is ignored. */
export function withFrameAncestors(csp, value) {
  const v = String(value || '').trim();
  if (!v || !SAFE_SOURCES.test(v)) return csp;
  return `${String(csp).split('; ').filter((d) => !d.startsWith('frame-ancestors ')).join('; ')}; frame-ancestors ${v}`;
}

/** Looks the policy up (fail open, 1.5 s limit). */
export async function frameAncestorsLookup(origin, key, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${origin}/api/landing-pages/frame-policy?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(1500), headers: { accept: 'application/json' } });
    if (!res.ok) return '';
    const body = await res.json();
    return typeof body?.frameAncestors === 'string' ? body.frameAncestors : '';
  } catch {
    return '';
  }
}
