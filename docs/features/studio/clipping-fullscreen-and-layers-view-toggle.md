---
name: Clip fullscreen preview and Layers view toggle
area: studio
status: live
added: 2026-12-26
pr: deangilmoreremix/OpenHiggsBolt#pending
route: AI Clipping Studio > Extracted Video Clips; Layers Studio > layer carousel
code:
  - packages/studio/src/components/ClippingStudio.jsx
  - packages/studio/src/components/LayersStudio.jsx
  - packages/studio/src/components/ClippingFullscreen.test.jsx
---

## What it does
In AI Clipping, clicking a generated clip now opens it in a fullscreen player with controls and autoplay. Close it with the close button, a click on the dark backdrop, or Escape. Before, the click did nothing.

In Layers, the view button beside the layer carousel is now labeled by what it does: "Show one layer" while all layers are stacked, "Show all layers" while only the active layer is shown. Behavior is unchanged.

## Where in the app
AI Clipping Studio results grid; Layers Studio layer carousel header.

## Depends on
No new APIs. Copy keys `headings.closePreview` (clippingStudio) and `carousel.showOneLayer` / `carousel.showAllLayers` (layersStudio); Chinese falls back to English until translated.

## How to test
Open a clip result and click a clip: the overlay plays; check the three ways to close. In Layers, decompose an image and toggle the button. Automated: `ClippingFullscreen.test.jsx` (needs the `qrcode` package installed, like `StudioPersonalizeHandoff.test.jsx`).
