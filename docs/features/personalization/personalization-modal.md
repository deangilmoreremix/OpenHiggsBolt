---
name: Personalization Modal
area: personalization
status: live
added: 2026-09-02
pr: TBD
route: Personalize action in studios; /personalization-demo; /demo/[slug]
code:
  - src/shared/personalization/PersonalizationModal.tsx
  - src/shared/personalization/DemoPersonalizeProvider.tsx
  - src/shared/personalization/studioEntry.ts
  - components/PersonalizeVideoAction.js
  - src/shared/personalization/guided/SimpleModeWizard.tsx
---

## What it does
One shared modal that turns a video or image into a personalized one for a specific business. A guided flow runs through choosing a video, finding the business, personalizing it and previewing/approving, with templates, an overlay editor, an audio track picker, shape export and layout checks. The provider is mounted once around every studio, and studios only consume it.

## Where in the app
The Personalize action in studios (`PersonalizeVideoAction`), the demo pages `/personalization-demo` and `/demo/<slug>`, and the Brand Studio pages.

## Depends on
`/api/personalization/*`; Clerk auth; MuAPI.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
