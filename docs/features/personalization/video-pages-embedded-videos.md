---
name: Video Pages - embedded business videos (YouTube, Vimeo, Wistia)
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages editor > Video block > Choose a video I made; Video Pages > New page > choose a video; published page /p/<slug>
code:
  - src/lib/landingPages/enhance/embedProviders.js
  - src/lib/landingPages/enhance/factUtils.js
  - src/lib/landingPages/enhance/profileVideos.js
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/puck/embedAdapters.js
  - src/lib/landingPages/puck/embedPlayer.jsx
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/ImageField.jsx
  - src/lib/landingPages/puck/cueEditorField.jsx
  - src/lib/landingPages/handoff.js
  - src/lib/landingPages/tracker.js
  - src/apps/video-pages/MediaChooser.tsx
  - src/apps/video-pages/ProfileFactsReview.tsx
  - lib/pageCsp.js
  - scripts/e2e-video-pages/features-task03a-embeds.cjs
---

## What it does
A video you approved from your website (and said you own or have a licence for) can now play on your page even when it lives on
YouTube, Vimeo or Wistia. It plays inside the same video player as a video file: same 16:9 box on desktop and phone, same chapters,
buttons and end screen, same play, 25/50/75% and finished counts in Insights, plus which provider it was.

Visitors first see a picture with a play button. Nothing from the provider (no player, no script, no frame, no cookie) loads until a
visitor presses play. The picture is the one found with the video; for YouTube the video's own picture is used when none was found.
YouTube plays from its privacy host. If the provider refuses (the video owner turned embedding off, a Vimeo privacy rule, a Wistia
domain rule, a blocked network, or no answer within about 8 seconds) the visitor sees "This video can't be played here." with a
link to the video and where it came from. It never retries in a loop.

In the editor, approved embeds appear in "Choose a video I made" (and the new-page media chooser) with a Use button, the provider
and the page they came from. After choosing one the field shows its title and source with a Remove button; choose another to
replace it. Videos that are not approved, have no rights choice, or are marked as someone else's are not offered. Video files,
including .m3u8, play exactly as before, and existing pages are unchanged (the saved value is still one address in the same field).

## Safety
Only a YouTube, Vimeo or Wistia video address is recognised (watch, youtu.be, embed, shorts, nocookie, vimeo.com and player.vimeo.com
with an unlisted hash, wistia.com/medias, fast.wistia.net/embed/iframe, wi.st). Anything else, including `javascript:`, `data:`, look-alike
hosts such as youtube.com.evil.com and other sites' iframe addresses, is refused. The iframe address is built only from the provider
and the video id on youtube-nocookie.com, player.vimeo.com or fast.wistia.net; saving and the public page both drop any other value,
and the page's content-security policy allows only those hosts.

Wistia's player script runs in a sandboxed frame (`wistiaFrameHtml` in `puck/embedAdapters.js`), not in the page: a Wistia video can carry
scripts its owner added, and the page shares this site's origin with every signed-in visitor.

## Limits
Speed, quality, picture-in-picture and captions use the provider's own controls (the page says so). The cue editor's preview cannot
play an embed, so moments are timed by hand; on the page they follow the provider's own time. Provider playback was verified with
local stand-in providers in a real browser, not against the live YouTube, Vimeo and Wistia services.

## How to test
`node scripts/e2e-video-pages/features-task03a-embeds.cjs` (Chromium, stand-in providers and Supabase; see the header of the file).
Unit: `npx vitest run src/lib/landingPages/__tests__/embeddedVideos.test.jsx`.
