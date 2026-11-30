# Local E2E auth bypass (Playwright)

Lets the browser test harness open `/personalization-demo` and the Motion Director pages on a developer machine without a live Clerk instance.

**All** conditions must hold (`lib/e2eAuthBypass.js`, wired in `middleware.js` ahead of `clerkMiddleware`):

1. `NODE_ENV === 'development'` (never production/test builds)
2. `E2E_TEST_AUTH_BYPASS=true` in the dev server's environment
3. cookie `__e2e_auth_bypass` has the value `1`
4. hostname is `localhost`, `127.0.0.1` or `[::1]`, and the `Host` header agrees
5. no proxy signal: `forwarded`, `x-real-ip`, `x-original-host` absent; every `x-forwarded-for` entry is loopback and every `x-forwarded-host` is local (the Next dev server stamps loopback values on its own requests)
6. the path is in `E2E_BYPASS_ROUTES` (exact page paths, currently `/personalization-demo` and Motion Director's three pages `/studio/motion-director`, `/studio/motion-director/new`, `/studio/motion-director/workbench`; no API routes)

It authenticates nobody and does not touch API routes, entitlements, or likeness consent. Tests that need API data mock it inside Playwright; credit-free tests fail on any request to paid AI endpoints.

## Demo recording: studio pages

Setting a second flag, `E2E_DEMO_STUDIO_BYPASS=true`, extends condition 6 to every studio **page** (`/studio` and `/studio/...`) plus the landing page `/`, `/brand-studio` and `/brand-studio/*`, `/photo-studio`, `/brand/*`, `/campaign/*` and `/asset/*` (never `/api/...`). All other conditions still apply. It exists for `playwright.studio-demos.config.ts`, which records per-studio demo videos against a local server with mocked MuAPI.

### Paid/entitlement gates (demo recording only)

Some studios (Thumbnail, Storyboard, Design Agent, Brand Studio, GO-Viral, Personalize) also gate on the client-side access state. `NEXT_PUBLIC_E2E_DEMO_ACCESS=true` makes `SmartVideoAccessProvider` report a signed-in, fully entitled demo user (`src/access/demoAccess.ts`). It is off unless `NODE_ENV=development`, the flag is `true`, the host is loopback and the `__e2e_auth_bypass=1` cookie is set. It changes client state only: API routes still authenticate with Clerk, so the demo recorder mocks them.

## Run

```bash
E2E_TEST_AUTH_BYPASS=true NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<dummy pk_test_ value> CLERK_SECRET_KEY=sk_test_dummy \
  npx next dev -H 127.0.0.1 --port 3111
```

Bind to loopback so the server is not reachable from other machines. If the browser tests that call real API routes (for example the Motion Director capture) hang or return 500 with `Failed to proxy http://localhost:… socket hang up` in the server log, start the server with `-H localhost` instead of `-H 127.0.0.1`: Clerk rewrites API requests to `http://localhost:<port>`, and the dev server proxies that to itself. `localhost` is loopback too, so the condition above still holds. (Seen in the Linux sandbox this was tested in; page routes were not affected.)

## Why production cannot activate it

`next build`/`next start` set `NODE_ENV=production`, which fails condition 1 before any other input is read. Unit tests (`tests/e2e-auth-bypass.vitest.test.ts`) cover every negative case.
