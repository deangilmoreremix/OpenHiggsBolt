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
Three host adapters stand in for remix-only modules: `lib/router.js` (navigation goes to the host), `components/AuthModal.js` (asks the host for its API key popup), and `features/personalization/mount.jsx` (the Personalize button calls `window.parent.__ovOpenPersonalize`, which `StoryboardFrame.tsx` binds to Bolt's own Personalize modal with a prompt-only or media source; without a host it shows a notice). The GTM Boost modals and the free thumbnail designer are the real remix code, not stubs.

## Parity with remix

The storyboard bundle is built from remix's own files: the studio, its engine, cloud, timeline and intent store, the GTM Boost, template-generator, caption and thumbnail-designer trees, and the API-key, history, entitlement and chrome libs are byte-identical to remix, except for the files and the one edit listed here.

- **Endpoints:** the same set as remix: `muapi-proxy` and `storage-delete` (Supabase edge functions, identical in both repos), `supabase-token` (Netlify; Bolt's copy is older but storyboard only needs `sub`) and the `storyboard_projects` table.
- **Intentionally different:** `lib/router.js`, `lib/routeUrl.js`, `lib/studioRoutes.js`, `lib/thumbnails.js` (Bolt asset paths), `lib/clerkInit.js`, `lib/clerkEntitlements.js` (adds the host access flag), `components/AuthModal.js` and `features/personalization/mount.jsx` (adapters), and the landing-page, content-library, outreach and publishing files (`lib/landingPages/*`, `lib/contentLibrary.js`, `lib/outreach/*`, `lib/editor/publish/publishClient.js`), which are coupled to Bolt's database (it has no `video_campaign_recipients` table), so the Video Pages button opens Bolt's own landing-page picker. A frame's Publish button opens Bolt's own social publisher: the frame's entry defines `window.openModal` for the `social-publish` modal and calls the host's `__ovOpenPublish` (set by `StoryboardFrame`), after uploading an inline (data:) image to a web URL.
- **Edits to remix's code (seven places):** `StoryboardStudio.js` writes edits still waiting on the autosave delay before the board is replaced. `loadByName` does it so they are not saved under the next project's name, and "New storyboard" does it and then detaches the project (empty name box) so the cleared board cannot autosave over it. Both use a small `flushPendingSave()` helper, which keeps the board (with an error toast) if the browser will not store the edits. The account connection and the account read on Load each give up after 10 s and use the copy on this device (a project that exists only in the account then gets a "did not answer in time" message). Loading accepts a saved project that has a brief and no frames yet (Save allows it, and the legacy import creates them), and stops with an error if a local project cannot be read. A planning request that finishes after another project (or a new storyboard) has taken the board is discarded with a notice, instead of replacing that board. Save hands `pushCloud` the board it just saved, so a board replaced while the account copy is starting up is not uploaded under that project's name. `animateFrame` also stages the storyboard's `aspectRatio`, which the host passes to Video Studio so a portrait frame is not animated as landscape (Codex review findings). A board nobody has named yet (frames, or a brief with text in it) is kept in one separate device slot (`storyboard_unsaved_draft_v1`) when the studio closes, and restored with a notice the next time it opens empty, so switching tabs no longer discards it; a named save, "New storyboard" or loading a project replaces or clears that slot, a draft older than 7 days is dropped, and a full browser storage is reported with a toast (large inline images are left out of the draft first). Load also drops a result that arrives after the open board was replaced, or after an unnamed board was started and edited meanwhile, instead of overwriting that work. The same fixes are needed in remix-new-editor.
- **Also different:** `lib/storyboardCloud.js` `deleteCloudProject` takes an optional `{ updatedAt }` so the studio can take out only the cloud revision a late save wrote (a newer save of the same name is left alone). Both this and the studio edits above are also needed in remix-new-editor to keep the two in step.
- **Content-Security-Policy:** the studio calls OpenAI straight from the browser with the user's own key, which the site-wide policy in `netlify.toml` does not allow, so `/video-outreach-app/storyboard.html` has its own header rule: the site-wide policy plus `https://api.openai.com` in `connect-src`, nothing else (`tests/storyboard/csp.vitest.test.ts` keeps the two in step). The rule is listed after the site-wide one, like the other page-specific rules in that file; confirm on a deploy preview that it is the one served.
- **Access:** the host passes the paid or super-user flag; the gate is client-side only.

The old planner's "Send to" lock and "Fit" are gone from the menu.

## Depends on
`npm run build:video-outreach` (builds `storyboard.html` next to the Video Outreach page), the Muapi API key, and the `storyboard_projects` Supabase table (migration `20261127120000_create_storyboard_projects.sql`) for cloud projects.

## How to test
Signed in, open Studio > Storyboard and check the studio loads in the cyan theme. Enter a brief and press Generate storyboard, then save and reload to check the project comes back. Open from a template and check the brief is prefilled.
