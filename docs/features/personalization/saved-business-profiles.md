---
name: Saved business profiles on the server
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization > Client > Saved businesses
code:
  - src/shared/personalization/businessProfilesApi.ts
  - src/shared/personalization/DemoPersonalizeProvider.tsx
  - src/server/finderContinuity/validate.ts
  - app/api/personalization/business-profiles/route.ts
  - supabase/migrations/20261210000100_personalization_business_profiles.sql
---

## What it does
A signed-in user's saved businesses, and the profile found for each, are now kept on the server as well as in the browser. They
follow the user to another device and are reused by campaigns instead of crawling the same website again. When two copies
differ, the one saved last wins. Deleting a business removes it everywhere. Signed-out visitors stay local only.

## Where in the app
Personalization window > Client. Nothing new to click: saving a business syncs it.

## Depends on
- Table `personalization_business_profiles` (up to 200 per user, profile up to 600 KB) and its list / upsert / delete functions. The
  migration is written but not applied until someone approves it.
- Route `/api/personalization/business-profiles` and its Netlify mirror in `netlify/functions/_personalization/`.

## How to test
Sign in, save a business, open the window in a private tab signed in as the same user: it appears. Delete it in one place: it
disappears in the other after the next sync. Facts without a source page are dropped when saved.

## Reopening a business does not make it look freshly read
Opening a saved business and saving an ordinary form edit keeps the profile's own "saved at" time and depth. They change only when a new discovery was actually run for that business, so an old Deep profile is never relabelled as a fresh Complete one and the cache checks still see when it was really read.
