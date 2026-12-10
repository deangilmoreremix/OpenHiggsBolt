---
name: Published reviews and stories, used only with permission
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Business profile
code:
  - src/shared/personalization/reviewIntel.ts
  - src/shared/personalization/BusinessProfilePanel.tsx
  - src/shared/personalization/BusinessOverview.tsx
---

## What it does
Lists the reviews, quotes and success stories a business published on its own site, with author, date, subject (product or service) and source page, plus the site's own average rating exactly as the site states it. A review is offered for a video or landing page only after a person confirms permission. Nothing is averaged, rounded up or given an author it did not have. Third-party review sites are not scraped.

## Depends on
The worker's profile `testimonials` and `rating_summary` (structured Review/AggregateRating data and review blocks). No AI credits.

## How to test
Open a profile with published reviews; the permission tick gates the "use" action.

Status: built and unit-tested (worker and modal), not live-verified; the deployed worker is the older build without ratings.
