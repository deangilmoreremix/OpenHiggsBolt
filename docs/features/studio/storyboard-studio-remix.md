---
name: Storyboard Studio (remix-new-editor studio)
area: studio
status: beta
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt
route: Studio > Storyboard (/studio/storyboard)
code:
  - src/apps/storyboard/StoryboardFrame.tsx
  - apps/video-outreach/storyboard.html
  - apps/video-outreach/storyboard-entry.js
  - apps/video-outreach/src/components/StoryboardStudio.js
  - apps/video-outreach/src/lib/storyboardEngine.js
  - apps/video-outreach/src/lib/storyboardCloud.js
  - apps/video-outreach/src/lib/uiIntegration.js
  - apps/video-outreach/src/components/AuthModal.js
  - components/StandaloneShell.js
---

## What it does
Replaces the old React storyboard planner with the Storyboard Studio from remix-new-editor: describe a video, get a planned set of frames (shot type, camera move, duration), generate frame images, reorder and time them on a timeline, and save projects locally or to the cloud.

## Where in the app
Studio > Storyboard. It runs in a same-origin iframe (`/video-outreach-app/storyboard.html`), the same way Video Outreach does, so its Tailwind 4 reset stays away from the host page and it reads the Clerk session from the host window. The host passes the Muapi key in memory (`window.__MUAPI_KEY__`) and stages a template's prompt as the brief (`sv_studio_prefill`).

## Differences from the remix build
Four host adapters stand in for remix-only modules: `lib/router.js` (navigation goes to the host), `lib/uiIntegration.js` (the GTM Boost buttons show a notice), `components/AuthModal.js` (asks the host for its API key popup), and the free thumbnail designer and Personalize modal (not bundled; they show a notice). The old planner's "Send to" lock and "Fit" are gone from the menu.

## Depends on
`npm run build:video-outreach` (builds `storyboard.html` next to the Video Outreach page), the Muapi API key, and the `storyboard_projects` Supabase table (migration `20261127120000_create_storyboard_projects.sql`) for cloud projects.

## How to test
Signed in, open Studio > Storyboard and check the studio loads in the cyan theme. Enter a brief and press Generate storyboard, then save and reload to check the project comes back. Open from a template and check the brief is prefilled.
