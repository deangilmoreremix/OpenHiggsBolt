---
name: How to create page
area: landing
status: beta
added: 2026-12-03
route: /how-to-create (public; linked from the landing nav and the Deep dives section)
code:
  - app/how-to-create/page.tsx
  - components/landing/HowToCreate.tsx
  - components/landing/landingData.js
  - components/landing/LandingNav.tsx
  - components/landing/StudioDeepDivesSection.tsx
  - src/data/studioDeepDives.ts
  - src/data/studioDemos.ts
  - src/data/vsl.ts
  - tests/how-to-create.vitest.test.tsx
---

## What it does
A public page with every demo video: a "Start here" row (the studio tour and the full SmartVideo GO overview), all 32 studio deep dives grouped by family (Create media, Characters and performance, Edit and finish, Plan and brand, Automate, Publish and grow), and a "Quick demos" section with the 30 under-a-minute studio demos from `STUDIO_DEMOS`. The Image, Video, Cinema and Audio quick demos show real MuAPI results (see `studio-demos-section.md`). Each card shows the poster and length; pressing it swaps in the video, so nothing downloads until play. Each card links to its studio. `/how-to-create#<studio id>` (for example `#cinema`) scrolls to that video and starts it.

## Where in the app
`/how-to-create`. The landing nav has a "How to create" link and the Deep dives section has a "Browse all how-to videos" button. The page and the assistant both read `STUDIO_DEEP_DIVES` in `src/data/studioDeepDives.ts` (`deepDivesByFamily`, `deepDiveForStudio`), so adding a deep dive there adds it everywhere.

## How to test
`npx vitest run tests/how-to-create.vitest.test.tsx`. Open `/how-to-create`, press play on a card, and try `/how-to-create#go-ai-viral`.
