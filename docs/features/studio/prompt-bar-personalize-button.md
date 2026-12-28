---
name: Personalize button in every studio
area: studio
status: live
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#385
route: Studio > (Audio, Workflows, Agents, SmartWarmupAI, SmartAgentSDR, GO-Viral, SmartDownloader, Video Outreach, AI Apps, Brand Studio landing + Image, Video, AI Clipping, Motion Control, Lip Sync, Cinema, Marketing, Recast, VFX, Thumbnail, AI Influencer, Edit, Layers, Design Agent, Storyboard, Motion Director, GO AI, Zack D, Photo/Brand Studio) > prompt bar > Personalize
code:
  - src/shared/personalization/studioEntry.ts
  - components/PersonalizeVideoAction.js
  - components/StandaloneShell.js
  - components/LatestCreationPersonalize.jsx
  - components/ToolbarVideoPage.jsx
  - components/__tests__/ToolbarVideoPage.test.tsx
  - src/shared/personalization/latestCreation.ts
  - src/shared/personalization/hostedMedia.ts
  - src/apps/video-pages/libraryMedia.ts
  - src/lib/accountGenerations.js
  - src/shared/personalization/__tests__/latestCreation.test.ts
  - src/shared/personalization/__tests__/LatestCreationPersonalize.test.tsx
  - e2e/marketing-demos/studios/personalize-all-studios.demo.spec.ts
  - packages/studio/src/components/edit/EditStudio.jsx
  - app/(brand-studio)/brand-studio/page.tsx
  - e2e/marketing-demos/studios/personalize-toolbar.demo.spec.ts
  - packages/studio/src/components/ImageStudio.jsx
  - packages/studio/src/components/VideoStudio.jsx
  - src/apps/vfx-studio/components/VfxInputBar.tsx
  - src/apps/thumbnail-studio/ThumbnailStudio.tsx
  - packages/studio/src/components/edit/EditToolPlayground.jsx
  - packages/studio/src/components/LayersStudio.jsx
  - src/apps/storyboard/StoryboardFrame.tsx
  - src/apps/motion-director/pages/MotionStudioEntry.tsx
  - src/apps/go-ai-studio/GoAiStudio.tsx
  - src/apps/zackd/ZackD.jsx
  - app/(brand-studio)/photo-studio/page.tsx
---

## What it does
Puts a Personalize button next to the other prompt-bar controls (Draw, Recipes, Library, Generate) in every studio, so the
Personalization window can be opened from the input itself. Before, the only trigger sat in the reference-image row and
appeared only after you uploaded a source, so it was missing after a plain text-to-image run. The button is always visible and clickable.
With nothing to personalize yet it asks for an image or video from your device, then opens the window with it.

A **Video page** button sits next to it in every prompt bar (`components/ToolbarVideoPage.jsx`). It takes the same media as
Personalize, uploads a browser-only (`blob:`/`data:`) reference first and opens the Video Pages picker. With no media it opens
the picker with nothing attached, so media can be chosen there. A studio that draws its own button (Edit's tool pages) passes `videoPage: false`. Storyboard's prompt bar is
inside its own frame and keeps its "Add to Video Page" on frames.

## Where in the app
The prompt bar of each studio. Image and Video Studio hand over the uploaded reference first, otherwise the newest result.

Studios with no prompt bar (Audio, Workflows, Agents, SmartWarmupAI, SmartAgentSDR, GO-Viral, SmartDownloader, Video Outreach,
AI Apps) show ONE Personalize button in the app header, left of the balance pill, with the same cyan-outlined look
(`LatestCreationPersonalize`, rendered by `StandaloneShell`). The Brand Studio landing ("New Brand") page shows it under the form,
and Edit Studio's tool gallery (before a tool is open) shows it next to the category filters, via
`renderPersonalizeAction(options, { placement: 'toolbar', latest: true })`.

What it hands over: the newest saved image or video (account library via `listAccountGenerations()` plus this browser's
`liveStudioHistory()`), mapped by `latestCreationToPersonalizeOptions` with `originStudio` = the studio and
`studioProjectId` = `latest-creation:<id>`. Audio items are skipped. With nothing saved it asks for a file from your device. Not done: handing over a studio's own media (GO-Viral video,
Video Outreach output, SmartDownloader download). Workflows' full-screen editor hides the app header, so the button is not shown there.

The same header slot and Edit's gallery also show a "Video page" button next to Personalize (`LatestCreationVideoPage`): it hands the
newest saved image or video to the Video Pages picker, and opens the empty picker until something is saved. SmartChat, SmartReports,
SmartSales and Library now get both (they were missing). Brand Studio's layout now mounts `LandingPagePickerProvider`; without it every
Video page button inside Brand Studio (`/brand/[id]`, `/photo-studio`) silently did nothing. Storyboard frames have "Add to Video Page"
beside Animate and Publish (`window.__ovOpenVideoPage`, bound in `StoryboardFrame.tsx`).

The header and gallery buttons reload themselves when the account Library changes (a save or removal in the Library tab, or a
finished studio result): `src/lib/accountGenerations.js` fires an `account-library-changed` window event after its writes, and
`useLatestCreationOptions` (in `LatestCreationPersonalize.jsx`) listens, with a request counter so a slower older reload never
overwrites a newer one. Personalize on a browser-only (`blob:`/`data:`) result uploads it first (`hostedMedia.ts`, reused for
the same source), and the Video Pages picker lists both the asset library and the account Library (`libraryMedia.ts`).

Every Edit Studio tool and app page (opened from a gallery thumbnail) also shows Personalize and a "Video page" button beside
Generate. Both are always clickable; with an uploaded or generated image or video "Video page" opens the
Video Pages picker with that media, otherwise with nothing attached (`VideoPageButton`). Same compact cyan outline as the prompt-bar button.

The toolbar button is deliberately compact (icon + label, `px-2`) and Image/Video Studio use their `compact` pill variants for
the neighbouring controls, so it stays on the same row as the other controls at desktop width instead of wrapping.

## Depends on
The shared Personalization window (`useStudioPersonalize`). No new service. Studios call
`renderPersonalizeAction(options, { placement: 'toolbar' })`; the app shell supplies the button.

## How to test
Image Studio: generate an image with no upload, then click Personalize in the prompt bar. Click-through (local, mocked MuAPI, see docs/e2e-auth-bypass.md): `npx playwright test -c playwright.studio-demos.config.ts personalize-toolbar`. Unit tests:
`src/shared/personalization/__tests__/PersonalizeToolbarButton.test.tsx`, `packages/studio/src/components/StudioPersonalizeHandoff.test.jsx`.
