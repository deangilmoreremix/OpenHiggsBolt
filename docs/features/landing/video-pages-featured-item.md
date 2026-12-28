---
name: Video Pages - featured product or service and featured video
area: landing
status: beta
added: 2026-12-23
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website, and the page editor > Business profile > Featured item
code:
  - src/lib/landingPages/enhance/featuredItem.js
  - src/lib/landingPages/enhance/applySiteProfile.js
  - src/lib/landingPages/enhance/catalogSections.js
  - src/lib/landingPages/enhance/offerWindow.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/apps/video-pages/SectionsPanels.tsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/lib/landingPages/__tests__/featuredItem.test.js
  - scripts/e2e-video-pages/features-featured.cjs
---

## What it does
You choose which approved product or service a page promotes, and which video plays. The page no longer promotes "the first item found".

- **Featured item**: a list of the products and services you approved (nothing else is listed). The choice fills the top section of the page: the item's name, its text, its price as published (with a live offer's badge), its approved picture and the main button.
- **Main button**: the item's own approved buy link (products) or booking link (services), else its approved page, else your approved booking or contact link, else the business's approved phone. Nothing is invented, and every address must be https (or tel:) and pass the safe-address check. The design's own in-page button (for example "Watch your video") is not your address: the featured button goes in front of it and the design's button stays.
- **Featured video**: your own video stays by default; you can pick an approved, rights-cleared video found on the business's site instead.
- **Changing the choice** rewrites only what the earlier choice wrote. Words you typed yourself, and a button address you set, are kept. Clearing the choice takes back what it wrote.
- **Not chosen = unchanged**: a page with no choice behaves exactly as before. The choice is kept on the saved profile (`featured`), so old pages load as before.
- **Safety**: an unapproved, rejected or unknown item cannot be chosen or shown. An offer that has ended is not shown when the page is created, and the offer words leave the published page when the offer ends (price stays).

## Where
Create from website (the editor panel after creating a page) and the page editor's Business profile panel. "Refresh from approved profile" re-applies the choice and removes an item that is no longer approved.
