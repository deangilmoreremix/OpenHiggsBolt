---
name: A plan per business for the chosen video
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Find business > Bulk > Review personalization plans
code:
  - src/shared/personalization/bulkPlans.ts
  - src/shared/personalization/BulkDiscoveryPanel.tsx
---

## What it does
After a bulk run, lists each business with a sourced headline, call to action, offer and phone for the video you chose, plus a details-found count and a CSV download. Built from that business only; nothing is applied and no video or paid generation is started. Photos are picked when you open the business.

## Where in the app
Personalization window > Find business > Bulk > Review personalization plans.

## Depends on
A saved or discovered business profile. No new service and no AI credits.

## How to test
Run a bulk read on two or more businesses, open "Review personalization plans": each row shows only that business's own facts.

## Landing page preparation per business
Each business row also says what a landing page could start with: the offer, products or services, call to action, phone and logo the site published. It is ready only when there is something to promote and a way to contact the business; template headlines do not count. Customer quotes and opening hours are listed as held back, because each needs a person to confirm it (permission for a quote, "still current" for hours). The CSV has a `landing_page` column. Nothing is created from here: pages are made one at a time through "Create landing page".

## Brand and spoken details per business
Each row also shows the brand colors the business's own site uses (each color once), the closest font the editor can draw for its headings and text, and its tone, marked as our guess because it is read from the wording of the site. Below that are the spoken details the existing spoken-personalization controls read: business name, product or service, location, offer, phone and call to action, each from that business's own profile and kept with its source page. A business that published nothing shows nothing; no color, font or detail is made up. These are text and settings to review: no speech is generated and no credits are used. The same details are in the CSV export (`brand_colors`, `heading_font`, `body_font`, `tone`, `spoken_variables`).

Status: built and unit-tested, not live-verified.

## Footage and fonts in each business's plan

Every business in a campaign shows, on its own row, its featured item with the price, purchase or booking link and benefits its own site published, and the footage it would use, in this order: its own demonstration of that item, then its promotional footage, then facility and other published footage (importable files only; an embedded or streaming video is named as a reference, never offered as footage), and last the campaign's own source video, kept as it is. A business with nothing importable and no source video says "no footage". Only the address and title of a clip are used; nothing is downloaded until a person approves one. The brand line also states each font's weight and style as they will be drawn, and says when the embedded font lacks a weight or italic.
