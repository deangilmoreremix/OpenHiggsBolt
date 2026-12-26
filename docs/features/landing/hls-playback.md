---
name: Streaming (HLS) video plays in the published Video Pages player
area: landing
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#401
route: Video Pages > editor > Video player > paste an .m3u8 link; shown on the published page
code:
  - src/lib/landingPages/puck/hlsSource.js
  - src/lib/landingPages/puck/components.jsx
  - scripts/e2e-video-pages/features-hls.cjs
---

## What it does
A Video player block now plays HLS streams (links ending in `.m3u8`). Browsers that play HLS themselves (Safari, and current Chromium) use their own player. Others load the open-source hls.js (Apache-2.0, loaded only when an HLS link is used). A stream that cannot be loaded shows "This video could not be played." instead of a silent player. A network or media hiccup is retried once; a missing playlist is reported at once.

## Where in the app
Same Video player block as before. Interactive cues, chapters, speed and Picture-in-Picture work as with other videos. Stream hosts must be allowed by the page's content-security policy (https and the Supabase storage host today).
