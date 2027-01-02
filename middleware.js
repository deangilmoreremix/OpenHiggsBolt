import { withPageTracking, withEmbedProviders, pageKeyOf, isFramedLoad, withFrameAncestors, frameAncestorsLookup } from './lib/pageCsp.js';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { shouldBypassClerkForE2e } from './lib/e2eAuthBypass.js';

const isProtectedRoute = createRouteMatcher([
  '/studio(/.*)?',   // not '/studio(.*)': that also gated the public /studios guides
  '/vfx(.*)',
  '/account(.*)',
  '/api/vfx(.*)',
  '/api/v1/protected(.*)',
]);

const isAuthRoute = createRouteMatcher([
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/forgot-password(.*)',
]);

// Complete CSP delivered at runtime. We intentionally set this in middleware
// (not next.config.mjs headers()) because Next.js 15 augments/normalizes CSP
// defined via headers(), which stripped Clerk's cross-origin style/font/connect
// origins and dropped frame-src — leaving /sign-in, /sign-up and the password-reset
// pages blank. Middleware-set response headers are not rewritten by Next.
// Dev-only allowance so the impeccable live-mode picker (localhost:8400) can load.
// Never present in production builds.
const IMPECCABLE_LIVE_DEV = process.env.NODE_ENV === 'development' ? ' http://localhost:8400' : '';

// SmartAgentSDR (upstream AgentSDR) runs on its own origin (apps/agentsdr, docs/AGENTSDR_DEPLOYMENT.md) and is framed by the SmartAgentSDR tab. Only a plain https origin is allowed.
const AGENTSDR_FRAME = (() => {
  try {
    const u = new URL(process.env.SMARTAGENTSDR_URL || process.env.NEXT_PUBLIC_AGENTSDR_URL || '');
    return u.protocol === 'https:' ? ` ${u.origin}` : '';
  } catch {
    return '';
  }
})();

// SmartReports (apps/smartreports) runs on its own origin (apps/smartreports-brand/README.md) and is framed by the SmartReports tab. Only a plain https origin is allowed.
const SMARTREPORTS_FRAME = (() => {
  try {
    const u = new URL(process.env.SMARTREPORTS_URL || '');
    return u.protocol === 'https:' ? ` ${u.origin}` : '';
  } catch {
    return '';
  }
})();

// Postmill (the Social page, app/social) runs on its own origin and is framed there. Only a plain https origin, taken from the same setting the sign-in uses.
const POSTMILL_FRAME = (() => {
  try {
    const u = new URL(process.env.POSTMILL_URL || '');
    return u.protocol === 'https:' ? ` ${u.origin}` : '';
  } catch {
    return '';
  }
})();

// SmartSales AI's Advanced AI (apps/decroche, docs/features/apps/smartsales-ai.md) runs on its own origin and is framed ONLY after the customer clicks
// "Start Advanced AI". Only a plain https origin is allowed. Listing it in frame-src / connect-src does not contact it (connect-src is what lets
// the Progress tab read the hosted training summary, and only after Advanced AI has been started).
const SMARTSALES_FRAME = (() => {
  try {
    const u = new URL(process.env.SMARTSALES_URL || process.env.NEXT_PUBLIC_SMARTSALES_URL || '');
    return u.protocol === 'https:' ? ` ${u.origin}` : '';
  } catch {
    return '';
  }
})();

// SmartChat (apps/openchatcut, docs/features/apps/smartchat.md) runs on its own origin and is framed by the SmartChat tab. Only a plain https origin is allowed.
const SMARTCHAT_FRAME = (() => {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SMARTCHAT_URL || '');
    return u.protocol === 'https:' ? ` ${u.origin}` : '';
  } catch {
    return '';
  }
})();

// SmartDrama (the AI Micro Drama tab): its framed web app, /smartdrama-app, is static (netlify.toml sets its policy); the Beam address
// is also listed here for a locally served build.
const SMARTDRAMA_API = 'https://smartvideo-microdrama-d41928b-latest-8000.app.beam.cloud';

const CSP = [
  "default-src 'self'",
  // cdn.jsdelivr.net: Transformers.js loads its ONNX Runtime WASM loader from there
  // (on-device background removal, @bg0/browser).
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://clerk.go.smartvid.app https://*.clerk.accounts.dev https://cdn.jsdelivr.net" + IMPECCABLE_LIVE_DEV,
  "style-src 'self' 'unsafe-inline' https://clerk.go.smartvid.app https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' blob: https://clerk.go.smartvid.app https://*.clerk.accounts.dev https://api.clerk.com https://muapi.ai https://*.muapi.ai https://*.supabase.co https://www.remotion.pro https://huggingface.co https://*.hf.co https://cdn.jsdelivr.net https://storage.googleapis.com https://video.twimg.com " + SMARTDRAMA_API + " " + SMARTDRAMA_API.replace('https:', 'wss:') + SMARTSALES_FRAME + IMPECCABLE_LIVE_DEV,
  "font-src 'self' data: https://clerk.go.smartvid.app https://fonts.gstatic.com",
  "worker-src 'self' blob:",
  "frame-src 'self' https://smartvid.app https://clerk.go.smartvid.app https://*.clerk.accounts.dev https://challenges.cloudflare.com" + AGENTSDR_FRAME + SMARTREPORTS_FRAME + POSTMILL_FRAME + SMARTSALES_FRAME + SMARTCHAT_FRAME,
].join('; ');

function cspFor(pathname = '') {
  return withEmbedProviders(withPageTracking(CSP, pathname), pathname);
}

function localeFromPathname() {
  return 'en';
}

function applyResponseHeaders(response, locale, pathname = '') {
  response.headers.set('Content-Security-Policy', cspFor(pathname));
  response.headers.set('x-locale', locale);
  return response;
}

const clerkHandler = clerkMiddleware(async (auth, request) => {
  // ── Production-env guard ──────────────────────────────────────────────
  // Prevent the app from running in production mode with test/development
  // Clerk keys. This stops the "development mode" banner from appearing
  // on production deployments and catches misconfigured env files early.
  const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const clerkSecret = process.env.CLERK_SECRET_KEY;
  if (
    (process.env.NODE_ENV === 'production' && process.env.CONTEXT === 'production') &&
    (clerkKey?.startsWith('pk_test_') || clerkSecret?.startsWith('sk_test_'))
  ) {
    const url = request.nextUrl;
    if (!url.pathname.startsWith('/env-error')) {
      return NextResponse.redirect(new URL('/env-error', request.url));
    }
  }
  // ── End production-env guard ──────────────────────────────────────────

  // Test-only auth bypass for personalization discovery verification.
  // Only honored on the exact discovery route, only when the explicit
  // test header is present, and NEVER in production — mirroring the
  // `__e2e_auth_bypass` gating below. Does not bypass auth for any other route.
  if (
    process.env.NODE_ENV !== 'production' &&
    request.headers.get('x-personalization-test-auth') === 'allow' &&
    request.nextUrl.pathname === '/api/personalization/discover-assets'
  ) {
    return NextResponse.next();
  }

  // Dev-only E2E auth bypass. When the `__e2e_auth_bypass` cookie is present and
  // we are NOT in production, skip Clerk auth so the Playwright suite can run
  // fully offline (no live Clerk session). Never active in production.
  if (
    process.env.NODE_ENV !== 'production' &&
    request.cookies.get('__e2e_auth_bypass')?.value === '1'
  ) {
    return NextResponse.next();
  }

  // Allow the dev-login route itself through without Clerk auth so it can set
  // the bypass cookie. Without this, the route would 500 because Clerk rejects
  // the localhost origin before the handler runs.
  if (
    process.env.NODE_ENV !== 'production' &&
    request.nextUrl.pathname === '/api/dev-login'
  ) {
    return NextResponse.next();
  }

  const url = request.nextUrl;
  const locale = localeFromPathname(url.pathname);
  const { userId } = await auth();

  if (isAuthRoute(request) && userId) {
    const dest = url.searchParams.get('redirect_url') || '/studio';
    return NextResponse.redirect(new URL(dest, request.url));
  }

  if (isProtectedRoute(request)) {
    const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    if (!clerkKey) {
      return NextResponse.next();
    }
    if (!userId) {
      const signInUrl = new URL('/sign-in', request.url);
      signInUrl.searchParams.set('redirect_url', url.pathname + url.search);
      return NextResponse.redirect(signInUrl);
    }
    await auth.protect();
  }

  // All /api/v1/* requests are handled by dedicated route handlers.
  // Removed legacy middleware rewrite to /api/api/v1/* so the centralized
  // catch-all route can apply explicit timeouts and JSON error responses.

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-locale', locale);
  requestHeaders.set('x-pathname', url.pathname); // lets app/p/[slug]/not-found.tsx say why a page is unavailable; always overwritten here, never trusted from the client
  const response = applyResponseHeaders(NextResponse.next({ request: { headers: requestHeaders } }), locale, request.nextUrl.pathname);
  // Embedding (VP-110): a /p/<page> loaded in a frame may only be framed by the owner's saved sites.
  const pageKey = pageKeyOf(url.pathname);
  if (pageKey && isFramedLoad(request.headers, url.searchParams)) {
    const frame = await frameAncestorsLookup(url.origin, pageKey);
    if (frame) response.headers.set('Content-Security-Policy', withFrameAncestors(response.headers.get('Content-Security-Policy') || '', frame));
  }
  return response;
});

// Local-only E2E bypass: must run BEFORE clerkMiddleware, because Clerk issues
// its handshake redirect before any handler code. It only fires when every
// condition in lib/e2eAuthBypass.js holds (development + E2E_TEST_AUTH_BYPASS
// + cookie value + loopback host + no forwarding headers + allow-listed page).
// See docs/e2e-auth-bypass.md. Never active in production.
export default function middleware(request, event) {
  if (shouldBypassClerkForE2e(request)) {
    return applyResponseHeaders(NextResponse.next(), localeFromPathname());
  }
  return clerkHandler(request, event);
}

export const config = {
  matcher: [
    '/api/workflow/:path*',
    '/api/app/:path*',
    '/api/vfx/:path*',
    '/api/v1/:path*',
    '/api/voice/:path*', // audio addresses end in .wav, which the pattern below skips
    // smartdrama-app is the static SmartDrama web app (public/), which signs in with the host session itself.
    '/((?!_next|smartdrama-app|.*\\..*).*)',
    // Smartvid Downloader: export downloads (/vidbee/exports/<id>/<file>.srt) and protocol URLs (/vidbee/protocol/…/<file>.jpg) carry file
    // extensions, which the pattern above skips. app/vidbee gates them and needs Clerk's auth context, or signed-in users get a 401.
    '/vidbee/exports/:path*',
    '/vidbee/protocol/:path*',
    '/__clerk/:path*',
  ],
};
