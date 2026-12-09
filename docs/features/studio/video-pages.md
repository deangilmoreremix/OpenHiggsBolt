---
name: Video Pages
area: studio
status: live
added: 2026-11-25
pr: deangilmoreremix/OpenHiggsBolt#251
route: any studio's result > Add to Video Page; Video Pages window > My pages
code:
  - src/apps/video-pages/LandingPagePicker.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/MediaChooser.tsx
  - src/apps/video-pages/MyPagesModal.tsx
  - src/apps/video-pages/VideoPagesStudio.tsx
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/slotFields.js
  - src/lib/landingPages/puck/viewerScope.jsx
  - components/StandaloneShell.js
  - components/VideoPageStep.tsx
  - components/__tests__/VideoPageStep.test.tsx
---

## What it does
Turns a video or picture into a branded, editable landing page with a call to action, a lead form and analytics. Video Pages is two windows, not a studio: the page picker (choose a design, then the full page editor opens; pick or upload the video or picture if none was handed over) and "My pages" (open, edit, publish, share and see analytics for saved pages). Every design with a video offers viewer options: start and stop time, a start frame shown as the picture, a subtitles file (.vtt, loaded by fetch, so it must be on the app origin or Supabase storage; other hosts are blocked by the CSP `connect-src`), text on the video (fills `{{tokens}}`), and a button that appears at a chosen second.

## Where in the app
There is no Video Pages button in the Studio header any more. Next to "Post to social" on each studio's finished pictures and videos (result cards, history and full-screen views) there is an "Add to Video Page" button (`VideoPageStep`). It opens the Video Pages window with that result already attached: the user picks a design, the page editor opens with the video or picture on it, and from there they save it, publish it and copy the link, add personal links, and open My pages to edit it again, share it and see analytics. Results that exist only in the browser (Zack D's final cut, Motion Director and Motion Studio renders) are uploaded first; anything that cannot be attached shows a disabled button with the reason. The saved-assets library tiles also offer "Add to Video Page". The older "Landing page" button in a studio's upload area still attaches the uploaded source. The "Create landing page" link in the generation toast works for any image or video result, even when the URL has no file extension. An old `/studio/video-pages` link opens My pages over Image Studio.

## Depends on
Supabase tables and RPCs behind `src/lib/landingPages/api.js` (pages, contacts, events), the library in `studio/src/lib/assetStore.js` for the media chooser, and the page editor (`@puckeditor/core`).

## How to test
`npx vitest run src/apps/video-pages src/lib/landingPages`. By hand: make a result in Image Studio > Add to Video Page > click a design > edit text > Save as my page; then Open in Video Pages (My pages) and open it.

## Button styling

`VideoPageStep` copies the look of the studio's own "Post to social" button next to it: on result cards that is an icon-only round button (the name "Add to Video Page" is in its tooltip and `aria-label`); in full-screen views, side panels and export bars it is a text button in that studio's button style.

## Smart Downloader, GO AI Studio, history lists and phones

- **Smart Downloader** (downloader mode): a finished video download has "Add to Video Page". The download link is private and expires, so the file is first copied to the Library (once per job) and the Library link is used. Audio downloads have no button. The iframe version of the Smart Downloader is a separate app and has no button.
- **GO AI Studio** (`src/apps/muapi-studio/MuapiStudioPanel.jsx`): the studio is a prebuilt bundle with no "result finished" hook, so a "Recent results" strip under it reads the studio's own saved history (`muapi-studio:history:v1*` in localStorage, refreshed every 3 s) and shows "Add to Video Page" on the newest finished hosted pictures and videos.
- **Video Studio page** (`src/apps/video-studio/pages/VideoGenerate.tsx`) has the button next to "Post to social".
- **Phones**: result cards hide their hover buttons below `md` and use the "⋯" menu (`MobileGenerationActions`). That menu now takes a `videoPage` prop and lists "Add to Video Page" for a hosted result, in Image, Video, Cinema, Marketing, Lip Sync, Body Swap, Motion Control, Vibe Motion, AI Clipping and AI Influencer.
