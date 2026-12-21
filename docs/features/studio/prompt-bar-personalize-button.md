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
  - src/shared/personalization/latestCreation.ts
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
appeared only after you uploaded a source, so it was missing after a plain text-to-image run. The button is always visible.
It is never greyed out and always opens the Personalization modal. With nothing to personalize yet the modal opens as a blank prompt-only project (`openEmpty` in `studioEntry.ts`), where the user adds their own images, videos and brand assets.

## Where in the app
The prompt bar of each studio. Image and Video Studio hand over the uploaded reference first, otherwise the newest result.

Studios with no prompt bar (Audio, Workflows, Agents, SmartWarmupAI, SmartAgentSDR, GO-Viral, SmartDownloader, Video Outreach,
AI Apps) show ONE Personalize button in the app header, left of the balance pill, with the same cyan-outlined look
(`LatestCreationPersonalize`, rendered by `StandaloneShell`). The Brand Studio landing ("New Brand") page shows it under the form,
and Edit Studio's tool gallery (before a tool is open) shows it next to the category filters, via
`renderPersonalizeAction(options, { placement: 'toolbar', latest: true })`.

What it hands over: the newest saved image or video (account library via `listAccountGenerations()` plus this browser's
`liveStudioHistory()`), mapped by `latestCreationToPersonalizeOptions` with `originStudio` = the studio and
`studioProjectId` = `latest-creation:<id>`. Audio items are skipped. With nothing saved the button stays clickable and opens the modal as a blank project; the
tooltip says to choose something from the library. Not done: handing over a studio's own media (GO-Viral video,
Video Outreach output, SmartDownloader download). Workflows' full-screen editor hides the app header, so the button is not shown there.

The same header slot and Edit's gallery also show a "Video page" button next to Personalize (`LatestCreationVideoPage`): it hands the
newest saved image or video to the Video Pages picker, and, until something is saved, opens the Video Pages picker on the library, upload and link chooser (`VideoPageLibraryButton`). SmartChat, SmartReports,
SmartSales and Library now get both (they were missing). Brand Studio's layout now mounts `LandingPagePickerProvider`; without it every
Video page button inside Brand Studio (`/brand/[id]`, `/photo-studio`) silently did nothing. Storyboard frames have "Add to Video Page"
beside Animate and Publish (`window.__ovOpenVideoPage`, bound in `StoryboardFrame.tsx`).

Every Edit Studio tool and app page (opened from a gallery thumbnail) also shows Personalize and a "Video page" button beside
Generate. Both are always visible and clickable (with no image or video yet, Personalize opens the modal blank, Video page opens the Video Pages picker); "Video page" opens the
Video Pages picker with that media (`VideoPageStep`). Same compact cyan outline as the prompt-bar button.

The toolbar button is deliberately compact (icon + label, `px-2`) and Image/Video Studio use their `compact` pill variants for
the neighbouring controls, so it stays on the same row as the other controls at desktop width instead of wrapping.

## Depends on
The shared Personalization window (`useStudioPersonalize`). No new service. Studios call
`renderPersonalizeAction(options, { placement: 'toolbar' })`; the app shell supplies the button.

## How to test
Image Studio: generate an image with no upload, then click Personalize in the prompt bar. Click-through (local, mocked MuAPI, see docs/e2e-auth-bypass.md): `npx playwright test -c playwright.studio-demos.config.ts personalize-toolbar`. Unit tests:
`src/shared/personalization/__tests__/PersonalizeToolbarButton.test.tsx`, `packages/studio/src/components/StudioPersonalizeHandoff.test.jsx`.
