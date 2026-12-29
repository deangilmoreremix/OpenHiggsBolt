---
name: Brand Studio menu refresh and GO-Viral Academy tab
area: studio
status: live
added: 2026-12-26
pr: deangilmoreremix/openhiggsbolt#0
route: Brand Studio > left menu > Brands; GO-Viral > header tabs > Academy
code:
  - app/(brand-studio)/layout.tsx
  - src/apps/go-ai-viral/GoAiViralStudio.tsx
  - tests/brand-studio-pages.vitest.test.ts
---

## What it does
Brand Studio's left menu now reloads the brands list whenever the route changes, so a brand created in the "New Brand" flow shows up as soon as the app moves to `/brand/<id>` (before, it said "No brands yet" until a full reload). In GO-Viral the Academy tab used to select a mode that nothing rendered; it now opens the working `/academy` page.

## Where in the app
Brand Studio side menu (desktop) and the compact menu (mobile). GO-Viral studio header, next to Feed and Video Prompts.

## Depends on
`GET /api/brands` (needs the SmartVideo GO entitlement and sign-in; failures leave the list as returned or empty). The `/academy` route (`app/academy/page.tsx`).

## How to test
`vitest run tests/brand-studio-pages.vitest.test.ts`. Manually: create a brand and check it appears in the menu without reloading; click Academy in GO-Viral and check `/academy` opens.
