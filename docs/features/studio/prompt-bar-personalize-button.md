---
name: Personalize button in every studio's prompt bar
area: studio
status: live
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Studio > (Image, Video, AI Clipping, Motion Control, Lip Sync, Cinema, Marketing, Recast, VFX, Thumbnail, AI Influencer, Edit, Layers, Design Agent, Storyboard, Motion Director, GO AI, Zack D, Photo/Brand Studio) > prompt bar > Personalize
code:
  - src/shared/personalization/studioEntry.ts
  - components/PersonalizeVideoAction.js
  - components/StandaloneShell.js
  - e2e/marketing-demos/studios/personalize-toolbar.demo.spec.ts
  - packages/studio/src/components/ImageStudio.jsx
  - packages/studio/src/components/VideoStudio.jsx
  - src/apps/vfx-studio/components/VfxInputBar.tsx
  - src/apps/thumbnail-studio/ThumbnailStudio.tsx
  - packages/studio/src/components/edit/EditToolPlayground.jsx
  - packages/studio/src/components/LayersStudio.jsx
  - src/apps/storyboard/pages/StoryboardPlanner.tsx
  - src/apps/motion-director/pages/MotionStudioEntry.tsx
  - src/apps/go-ai-studio/GoAiStudio.tsx
  - src/apps/zackd/ZackD.jsx
  - app/(brand-studio)/photo-studio/page.tsx
---

## What it does
Puts a Personalize button next to the other prompt-bar controls (Draw, Recipes, Library, Generate) in every studio, so the
Personalization window can be opened from the input itself. Before, the only trigger sat in the reference-image row and
appeared only after you uploaded a source, so it was missing after a plain text-to-image run. The button is always visible.
With nothing to personalize yet it is greyed out and its tooltip says to upload or generate something first.

## Where in the app
The prompt bar of each studio. Image and Video Studio hand over the uploaded reference first, otherwise the newest result.

Not included: AI Apps (a marketplace with no prompt bar or media), Audio, Workflows, Agents, SmartWarmupAI, SmartAgentSDR, SmartDownloader, GO-Viral and Video Outreach.

The toolbar button is deliberately compact (icon + label, `px-2`) and Image/Video Studio use their `compact` pill variants for
the neighbouring controls, so it stays on the same row as the other controls at desktop width instead of wrapping.

## Depends on
The shared Personalization window (`useStudioPersonalize`). No new service. Studios call
`renderPersonalizeAction(options, { placement: 'toolbar' })`; the app shell supplies the button.

## How to test
Image Studio: generate an image with no upload, then click Personalize in the prompt bar. Click-through (local, mocked MuAPI, see docs/e2e-auth-bypass.md): `npx playwright test -c playwright.studio-demos.config.ts personalize-toolbar`. Unit tests:
`src/shared/personalization/__tests__/PersonalizeToolbarButton.test.tsx`, `packages/studio/src/components/StudioPersonalizeHandoff.test.jsx`.
