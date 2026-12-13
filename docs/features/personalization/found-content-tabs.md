---
name: What we found, in tabs
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Simple mode > Find your business
code:
  - src/shared/personalization/guided/FoundBusinessCard.tsx
  - src/shared/personalization/guided/FoundContentTabs.tsx
  - src/shared/personalization/guided/FoundRows.tsx
  - src/shared/personalization/guided/StepFindBusiness.tsx
  - src/shared/personalization/DiscoveredAssetGrid.tsx
  - src/shared/personalization/modalFullscreen.ts
  - src/shared/personalization/displayUrl.ts
---

## What it does
After a website search, the "What we found" area in Simple mode shows two calm columns. On the left, one card says who the business is: logo, name, place, phone, the website as a short host (no tracking text), what its site says about itself, social links and a short "Ready for your video" checklist. On the right, tabs show only what was found, each with a count: Photos, Services & offers, Brand, Contact & hours, Reviews & questions. Photos open first. Every fact is one row: the value, "Found on host · page", and a quiet Use button (products and services also get "Feature in video"). Nothing is applied until Use is pressed.

Photos are shown in groups (Logos, People, Products & services, Places) with a ring when selected. Each photo's actions (edit, remove background, show original, category, remove) sit in one small menu. Background removal is one status line and a "Background tools" menu. The four drop boxes are one line of chips that open up while a photo is dragged. Automatic background removal in this view only cuts out people, logos and products; places and interiors are left alone (they can still be cut out by hand). Advanced Editing keeps its own grid and controls.

The window goes full screen once, the first time results arrive, on wide screens only, and not again after the person leaves full screen. When results exist they appear directly under the title, above the search boxes.

A visitor who is not signed in sees the photos only, and a calm note instead of an error when saving to the library needs an account.

## Depends on
The existing discovery, saved-business and background-removal code. No AI credits.

Status: built and unit-tested, not live-verified.

## Overview tab, tile pills and the folded website form (restored after the redesign)

The first version of the modern card dropped a few things from the old Step 1. They are back, inside the same calm layout:

- **Overview tab** (signed-in visitors): the business itself, its brand, the photo and media breakdown, the business details with **Use all that do not replace anything**, **Ready to personalize** (Available, Not found, **Needs your approval**, including a person's consent and permission to quote a customer), and **What we looked for** with every category's status and reason. It never takes the opening tab from the content it summarizes.
- **One pill per photo**: a failed cutout (tap to retry), then Edited / Video ready, then the section it was placed in, then Auto. The source, how sure the image check was, and why a cutout changed nothing are the first line of the photo's "…" menu.
- **No logo found** now says how to add one: a link to Advanced Editing.
- **Website form**: once results are showing it folds into one line (site and discovery depth) with **Change website or discovery depth**. **Cancel** for a deep crawl is inside the business card, so it is never below the photos.
