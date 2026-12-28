---
name: Practice studio edits carry into the full editor
area: landing
status: beta
added: 2026-12-27
pr: deangilmoreremix/OpenHiggsBolt#483
route: / (demo cards) > Personalize > Practice studio > Make > Open the full editor with my details
code:
  - src/shared/personalization/practice/practiceMount.jsx
  - src/shared/personalization/rail/handoff.js
  - src/shared/personalization/rail/usePersonalizableDemo.ts
  - src/shared/personalization/preview/seedSettings.ts
  - src/shared/personalization/DemoPersonalizeProvider.tsx
---

## What it does
Edits made in the free practice studio (headline, trim, speed, layout, look, shape, scenes and reel recipe, music, captions) now come with the visitor into the full personalization editor when they press "Open the full editor with my details". The editor opens on Preview and approve with the same video the studio was showing, plus the typed name, company, offer and brand. Before this, only the typed details carried over.

## Where in the app
Demo cards > Personalize tab > Practice studio > Make tab > "Open the full editor with my details". The studio closes only once the editor has opened; if it cannot open, the studio stays with its edits and shows a message. Starting the hand-off stops any photo download or background removal still running, so it cannot swap the photo that was just handed over, and when the editor opens the studio releases any file it made that the editor did not take (for example a photo no scene style used).

## Depends on
The studio hands its finished preview settings to the card's hand-off, which passes them to the modal as `initialPreviewSettings`. The modal applies them once on open (through `normalizePreviewSettings`, so unknown fields are dropped; this session's own music, voice and photo links are kept), and later edits in the editor are never overwritten. Real links are swapped for placeholder addresses while the settings are normalized; the placeholder prefix is random and checked against the seed, so a headline that happens to read like a placeholder is never replaced by a file link. The rail's own "Preview and approve" sends no studio settings and behaves as before.

## How to test
`npx vitest run src/shared/personalization/rail src/shared/personalization/__tests__/studioSeedHandoff.test.tsx`. Manually: open the practice studio, change the headline, trim and look, then Make > Open the full editor, and check step 4 shows the same edits.
