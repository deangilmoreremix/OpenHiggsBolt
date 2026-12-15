# Video Outreach (from remix-new-editor)

The full Video Outreach studio from `deangilmoreremix/remix-new-editor`, built as a browser bundle and shown on
`/studio/video-outreach` for buyers (see `src/apps/video-outreach/VideoOutreachStudio.tsx`).

- `src/` is a copy of the remix-new-editor sources the studio needs (same paths as there, so it can be re-synced),
  plus a few host adapters: `src/lib/router.js`, `src/lib/routeUrl.js` (`goTo`), `src/lib/clerkInit.js`,
  `src/lib/clerkEntitlements.js` (`hasPaidAccess` honours the host's purchase check) and `src/cinegen/lib/cloud/projects.ts`.
- `vite.config.mjs` recolours the studio from remix lime (#d9ff00) to the OpenHiggsBolt cyan (#22d3ee) at build time, and
  Tailwind 4 is used here (own `package.json`) while the host stays on Tailwind 3.
- Build: `pnpm run build:video-outreach` writes `public/video-outreach-app/` (git-ignored; part of `prebuild`).
- It runs in a same-origin iframe and reads the host's Clerk session (`index.html`).
- Backend: it uses the same Supabase project / `/api/outreach/*`, `/api/personalization/*` endpoints as remix-new-editor.

## Keeping the copy in step with remix-new-editor

`src/lib/landingPages` and the page-design CSS (`styles/page-editor`, `styles/site`) are **mirrored** from remix-new-editor: the
Video Pages picker loads its 76 designs, extensions and CSS with `import.meta.glob`, so a partial copy silently shows 1 design with blank previews.
Every other copied file that differs from remix (adapters, host-owned changes) is listed in `sync.config.json` and locked in `sync.lock.json`.

```bash
npm run check:video-outreach-sync                       # exit 1 on drift (needs a remix checkout: REMIX_EDITOR_DIR or ../remix-new-editor)
npm run sync:video-outreach                             # copy mirror trees + any files they now import from remix
node scripts/sync-video-outreach.mjs accept             # after reviewing host-owned files against remix
```

Without a remix checkout (Netlify) the check only verifies the lock and the mirror trees are present.

## The app's finished windows (Pages, Personalized images, Personalized thumbnails)

The toolbar buttons open the host's completed windows instead of re-implementing them: `hostBridge.js` calls
`window.__ovOpenVideoPages / __ovOpenMyPages / __ovOpenPersonalization / __ovOpenThumbnailDesigner`, installed by
`src/apps/video-outreach/VideoOutreachHostModals.tsx` (logic in `src/lib/outreach/hostModalHooks.ts`). Studio side: `components/outreach/HostWindows.js`.
If the host is missing (standalone), the studio falls back to its own simpler panels.
