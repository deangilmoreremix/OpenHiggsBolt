---
name: Sound effects, film looks and library lower thirds (Personalization)
area: personalization
status: beta
added: 2026-12-10
pr: pending
route: Personalize a video > Step 4 (Preview and approve) > Audio mix, Look presets and Add designs > Lower thirds
code:
  - src/shared/personalization/guided/SoundEffectsPicker.tsx
  - src/shared/personalization/guided/AudioPanel.tsx
  - src/shared/personalization/audio/soundLibrary.ts
  - src/shared/personalization/preview/effects.ts
  - src/shared/personalization/templates/designs/libraryLowerThirds.tsx
  - src/shared/personalization/templates/libraryEntries.ts
  - src/shared/personalization/guided/__tests__/soundEffectsPicker.test.tsx
  - src/shared/personalization/templates/__tests__/libraryEntries.test.tsx
---

## What it does

Three free additions to Step 4, all rendered in the browser with no credits:

- **Sound effects.** The Audio mix lists 39 sound effects, searchable and grouped. Add puts one on the video as a music track through the same path as an uploaded file.
- **Film looks.** Look presets gain 11 looks (Teal and orange, Sunset, Cyber, Bleach bypass, Fuji Classic Chrome, Portra, Velvia, High-contrast mono, Kodak Gold, Disposable camera, CineStill), built from the existing sliders and overlay.
- **Lower thirds.** Nine lower thirds redrawn as native designs, so the Lower thirds tab in the design gallery and in Add designs has 13. They fill in the business name and offer and use the accent colour.

## Where in the app

Step 4 of the Personalization modal: Audio mix, Look presets, and Add designs. The same items are on the landing page under "Made free in your browser".

## Depends on

The mp3 files in `public/sound-effects/`, the existing audio mix (`MAX_AUDIO_TRACKS`) and the design registry.

## How to test

Run `npx vitest run src/shared/personalization/guided/__tests__/soundEffectsPicker.test.tsx src/shared/personalization/templates/__tests__/libraryEntries.test.tsx`. In the modal, open Step 4, add a sound and a look, and add a lower third.
