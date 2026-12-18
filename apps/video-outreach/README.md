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
