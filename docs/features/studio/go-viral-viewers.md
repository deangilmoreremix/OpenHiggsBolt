---
name: GO-Viral image and video viewers
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/openhiggsbolt#522
route: GO-Viral > Feed or Video Prompts > a card
code:
  - src/components/viewer/ViralViewer.jsx
  - src/components/viewer/imageStage.js
  - src/components/viewer/imageEdits.js
  - src/apps/go-ai-viral/GoAiViralStudio.tsx
---

## What it does
Opening a picture shows it large with view tools, full screen, AI edit, background removal and crop, next to its prompt and actions. Opening a video shows the video viewer with its actions. A file the feed labels as a picture but that is a video shows and opens as a video. On a phone the feed filters open from a Filters button, and on a short window the viewer's picture column scrolls.

## Where in the app
GO-Viral > Feed or Video Prompts > click a card.

## Depends on
The asset library (Save to Assets, and links for edited pictures), social publishing, Video Pages, Personalize, and the person's own OpenAI key for AI edits.

## How to test
`npx vitest run src/components/viewer`, then open a picture card and a video card in GO-Viral.
