---
name: Media downloader (OpenGrab)
area: studio
status: beta
added: 2026-11-29
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Studio > SmartDownloader, when MEDIA_DOWNLOADER=opengrab
code:
  - app/api/media-download/[[...path]]/route.ts
  - lib/mediaDownload/adapter.mjs
  - lib/mediaDownload/endpoint.mjs
  - src/apps/smartdownloader/SmartDownloader.jsx
  - src/apps/smartdownloader/MediaDownloader.jsx
  - src/apps/smartdownloader/mediaDownloadClient.js
  - tests/media-download-route.vitest.test.ts
  - tests/media-download-ui.vitest.test.tsx
  - lib/mediaDownload/adapter.nodetest.mjs
---

## What it does
Paste a video or audio link, analyze it, then download the video, the audio as MP3, or just a chosen section as a clip. Progress is real (queued, downloading, converting, saving), downloads keep running if you close the tab, and a finished file can be added to the asset library or saved to the device. Only content the user has permission to use; sources that are private, paid, protected or blocked for cloud servers will not work.

## Where in the app
The SmartDownloader tab. It replaces the embedded downloader only when the server has `MEDIA_DOWNLOADER=opengrab`; otherwise the tab is unchanged.

## Depends on
- The shared worker `services/opengrab-worker` in remix-new-editor (OpenGrab behind a gateway, on Beam), called server to server only.
- Env on the Next.js server: `MEDIA_DOWNLOADER=opengrab`, `MEDIA_WORKER_SECRET` (this app's secret, the worker's `WORKER_APP_SECRETS` entry for `ohb`), optional `MEDIA_APP_ID` (default `ohb`). The worker's address is not an env var: Beam changes it on every deploy, so the deploy script registers it in `public.service_endpoints` and the route looks it up (cached, re-looked-up after a connection failure). `MEDIA_WORKER_URL` only pins an address, for example a local worker.
- Clerk for the signed-in user (the user id is what keeps downloads private); `studio/src/lib/assetStore.js` for "Add to Library".
- The worker stores finished files in a private Supabase bucket and hands out short-lived signed links.

## How to test
`npm run test:media-download` (adapter, route with Clerk mocked, and the panel). Manually: set the three env vars, open the tab signed in, paste a video link you may use, Analyze, tick the permission box, Download, then Add to Library. Limits at the time of writing: 48 MB per file (Supabase upload limit), 60 minutes, 1080p, 2 downloads per user. Not built yet: playlists, batch, subtitles, thumbnails, live progress stream (progress is polled).

## Watch, Personalize and Video page on completed videos
Each finished video has three buttons. The file is first copied to the Library (100 MB limit), then **Watch** opens the
Library video viewer, **Personalize** the Personalization window and **Video page** the page picker
(`src/apps/smartdownloader/useDownloadActions.jsx`). This works in the OpenGrab panel and in the default embedded downloader,
whose buttons (`apps/smartvid/apps/web/src/components/download/download-item.tsx`) post a `smartvid:download-action` message to
the page. The embedded buttons appear only after the Smartvid Downloader service is redeployed.
