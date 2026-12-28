---
name: Video Pages - bulk personalized pages from saved business profiles
area: landing
status: beta
added: 2026-12-23
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > My pages > a page > Personal links > Campaign preparation
code:
  - src/lib/landingPages/enhance/campaign.js
  - src/lib/landingPages/enhance/variants.js
  - src/lib/landingPages/customerProfile.js
  - src/apps/video-pages/CampaignPanel.tsx
  - src/lib/landingPages/__tests__/enhanceCampaign.test.js
  - src/lib/landingPages/__tests__/enhanceVariants.test.js
  - src/apps/video-pages/__tests__/CampaignPanel.test.tsx
  - scripts/e2e-video-pages/features-t09-bulk.cjs
---

## What it does
Turns one finished Video Page (the template) into one personal link per business, from business profiles that are already saved. Nothing is rediscovered and no AI credits are used.

1. **Choose businesses.** Every saved business that is not yet a contact is ticked; untick the ones to skip (or Select none / Select all). Up to 200 per batch. Contacts can also come from the existing CSV import on the Contacts tab (the mapping step there is the field mapping).
2. **Add them as contacts** in bounded chunks of 5 requests. Progress is real, Cancel stops after the running chunk, and a retry skips contacts that are already stored, so a dropped answer never makes a duplicate.
3. **Check each page.** A table shows what each business's personal page will contain and what is missing. Review shows the name, logo, picture, colour, subheading, offer (only one that has not ended), products, services and chosen video, all taken from that business's own profile.
4. **Approve and save.** Only approved pages are saved, one request per page, in chunks of 5, with Cancel, Resume and Retry failed (3 attempts). A hand-edited or already saved personal page is never offered again and never overwritten. The public link is the page's normal link plus `?c=<contact id>`.

Booking and checkout links: optional and off by default. When on, a business's own calendar link and hosted-checkout link replace only the calendar and checkout buttons already on the page; any other button keeps the sender's destination. Only allow-listed calendar and checkout hosts are used.

Two saved businesses with the same name cannot be told apart, so neither fills a page; the panel names them and asks for different names.

## Where in the app
Video Pages > My pages > open a page > Personal links > Campaign preparation.

## Limits
Batches resume from the browser they were started in. The variant is stored on the contact row (existing size limits apply). Business profiles come from the Personalization clients saved in the browser and the personalization lead/project routes.
