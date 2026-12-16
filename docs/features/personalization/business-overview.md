---
name: Business overview
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Business profile
code:
  - src/shared/personalization/businessOverview.ts
  - src/shared/personalization/BusinessOverview.tsx
  - src/shared/personalization/BusinessProfilePanel.tsx
---

## What it does
In Advanced Editing, adds to the existing "Found on the website — review before using" list instead of replacing it. (Simple mode shows the same facts as tabs; see "What we found, in tabs".) Same look as the rest of that list: a small heading, then one row per fact with the page it came from. It adds the business itself, its brand (colors, fonts, headline, tone as a guess), its photos and what is ready for a video. Each business detail (description, phone, email, address) has a Use button, plus "Use all that do not replace anything". Products and services keep their own rows and gain a "Feature in video" button that shares the pick with "Prepare this video". Refresh and Save sit next to the Download buttons. Nothing is applied until a person presses a button. Products, services, offers, quotes and places are not repeated.

## Depends on
A discovered profile. Uses the existing saved-business sync. No AI credits.

Status: built and unit-tested, not live-verified.

## Product features and service benefits
When a product or service page lists named properties as structured data (for example `additionalProperty` on a product, or a service's stated output), the worker returns them as `features` (products) and `benefits` (services), up to six each. The Found tab and this overview show up to three beside the item. Nothing is read from marketing prose, so an item with no listed properties shows none. The worker must be redeployed before real runs return them.
