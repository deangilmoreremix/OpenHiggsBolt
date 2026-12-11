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

A saved copy is only reused for a request it fully covers. If a business was read with a content filter (for example only product
images), the saved copy remembers which sections and photo kinds were asked for. A later full-profile run or campaign does not
treat that partial copy as complete: it reads the website again for what was never read. A copy saved from an unfiltered run
covers any request.

## Where in the app
Personalization window > Client. Nothing new to click: saving a business syncs it.

## Depends on
- Table `personalization_business_profiles` (up to 200 per user, profile up to 600 KB) and its list / upsert / delete functions. The
  migration is applied on the production project; nothing calls it there until this branch is merged and deployed.
- Route `/api/personalization/business-profiles` and its Netlify mirror in `netlify/functions/_personalization/`.

## How to test
Sign in, save a business, open the window in a private tab signed in as the same user: it appears. Delete it in one place: it
disappears in the other after the next sync. Facts without a source page are dropped when saved.

## A saved business remembers how deep its profile was read
The depth stored with a saved profile (Deep or Complete profile) is the depth of the run that produced it, not whatever the depth selector shows when you press save. If you run Deep, then switch the selector to Complete profile and save, the business is still saved as Deep, so a later Complete-profile campaign reads it again instead of treating it as already complete. Switching to Quick afterwards does not drop the profile either.

## A changed website does not keep the old profile
When another device changes a saved business to a different website, this device keeps the discovery profile it already had only while the website is still the same one (www or not does not matter). Otherwise the business comes in without a profile, so the old business's products and contact details never show up under the new website.

## Reopening a business does not make it look freshly read
Opening a saved business and saving an ordinary form edit keeps the profile's own "saved at" time and depth. They change only when a new discovery was actually run for that business, so an old Deep profile is never relabelled as a fresh Complete one and the cache checks still see when it was really read.

## One browser, more than one account
Saved businesses live in one bucket in the browser. The server tells the page which account is signed in, as an opaque tag (never the account id). The bucket remembers whose it is. Businesses saved before anyone signed in are claimed by the first account that signs in. If a different account signs in on the same browser, the first account's businesses, deletes and sync record are put aside on this device under that account's tag, the bucket becomes the new account's own, and nothing of the first account is ever uploaded to the second. When the first account returns, its businesses are restored. If the server gives no tag (an older server), the bucket is left as it was.

Source: `businessProfilesApi.ts` (`scopeLocalToAccount`, `syncBusinessProfilesScoped`), the business-profiles route. Tests: `__tests__/businessProfilesApi.test.ts`.

