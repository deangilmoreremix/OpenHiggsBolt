---
name: Reload after a failed script download
area: studio
status: live
added: 2026-12-27
pr: deangilmoreremix/OpenHiggsBolt#492
route: Any page (shows only when a page script fails to download)
code:
  - lib/reloadOnChunkError.ts
  - app/error.tsx
  - app/global-error.tsx
  - tests/reload-on-chunk-error.vitest.test.ts
---

## What it does
When one of a page's script files fails to download (the server answered 502 during a deploy, the connection dropped, or an old file no longer exists after a redeploy), the page used to stop on "Something went wrong" until the visitor clicked Try again. It now reloads itself once, which fetches the current files and normally fixes it.

## Where in the app
Every page. A visitor sees a short flash and the page comes back. The page reloads at most once every five minutes. If the same failure happens again inside that window, the normal "Something went wrong" screen stays, so a persistent failure cannot cause a reload loop. Other kinds of error never reload.

## Depends on
Browser `sessionStorage`, which remembers that a reload already happened. Without it (some private modes) no automatic reload is done.

## How to test
Run `npx vitest run tests/reload-on-chunk-error.vitest.test.ts`. By hand: in DevTools, block one `/_next/static/chunks/*.js` request and open a studio page. It should reload once, and if the block stays, show the error screen with no further reload for the next five minutes.
