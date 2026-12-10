---
name: Brand fonts and tone for the video
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Personalize > Prepare this video from the website
code:
  - src/shared/personalization/fontRecommend.ts
  - src/shared/personalization/brandTone.ts
  - src/shared/personalization/PersonalizationPlanPanel.tsx
---

## What it does
- **Fonts:** the website's heading and body fonts are matched to the nearest font the editor already embeds (a recommendation with the reason). The website's own font files are never downloaded or reused. Applying it uses the existing caption font path, so preview and export use the same embedded font. Nothing is invented: an unknown font gets a plain sans default and says so.
- **Tone:** a tone is inferred from the site's own wording and labelled as a guess with the words it came from. Nothing changes until a person approves a tone. An approved tone changes the suggested headline, call to action, offer line, spoken script, captions, opening and closing text and landing copy. Lines are templates built only from published facts; a line whose fact is missing is not produced.

## Depends on
A discovered business profile. No AI credits and no network call for either.

## How to test
Discover a business with a published font and slogan, open Prepare this video, approve a tone: the suggested lines change and each keeps its source.

Status: built and unit-tested, not live-verified. Not checked in a browser; export-versus-preview font match relies on the existing embedded-font path and has not been compared frame by frame.
