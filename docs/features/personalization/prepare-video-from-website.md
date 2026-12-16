---
name: Prepare this video from the business's website
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization > Personalize > Prepare this video from the business's website
code:
  - src/shared/personalization/personalizationPlan.ts
  - src/shared/personalization/planApply.ts
  - src/shared/personalization/PersonalizationPlanPanel.tsx
  - src/shared/personalization/guided/StepPersonalize.tsx
  - services/scrapling-worker/asset_intel.py
---

## What it does
Pick the products or services the video is about and the panel proposes, in groups, what to put where: a photo for each product or
service scene (only photos tied to that item), the product or service name, a headline, a supporting line, the call to action,
phone, logo, brand colors, opening and closing scenes, and script, caption and voiceover lines. Tick what you want and apply it in
one click; Undo reverses it. Values you already set show as conflicts and stay unticked. Only facts the website published are used,
and each row links to its source page. Spokesperson photos found on the site are listed for review only and never chosen for you.
Script lines are text to copy: nothing here starts speech, dubbing or any paid generation.

## Where in the app
Personalization window > Personalize, above "For this video".

## Depends on
A discovered or saved business profile. Photo detail (logo type, size, ratio, transparency hint) comes from the Scrapling worker.
Brand fonts are a row you can tick: the nearest font the editor already embeds is applied, with the website's weight and style where that font has them. The tone is shown as a guess from the site's wording; it changes the written lines only after a person picks a tone.

## How to test
Find a business with a Deep profile with at least two products, open Personalize, tick two products: each product scene gets its own
photo and the headline reads "Explore <product>". Apply, check the preview, press Undo.
