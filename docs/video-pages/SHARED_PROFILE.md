# Shared business profile (VP-012)

One business is read once and can then be reused by Video Pages, the Personalization Modal and Video Outreach without reading its website again. Each app keeps its own state, sign-in, entitlements and ownership; only a reviewed copy of the profile moves, and only when the owner presses a button.

## What is shared

| From | To | What moves |
| --- | --- | --- |
| Personalization / Outreach saved profile | Video Pages | Name, industry, address, phone, email, description, tagline, opening hours, products, services, offers, quotes, branches, videos, and (if a Video Pages hand-off made them) pictures and brand colours/fonts/logo. Every item arrives **unreviewed**. |
| Video Pages | Personalization / Outreach ("Save to my clients") | Only what the owner **approved**: approved text fields, approved products/services/offers/branches, approved rights-cleared videos, quotes that are approved **and** have permission, brand colours/fonts/logo/tone. Pictures and their rights decisions ride in a `video_pages` extension the Personalization side ignores. |

Provenance (source page, method, confidence, time) is kept per fact. Ids come from the content, so importing the same profile twice gives the same ids and the same result.

## Rules on every crossing

- https only, no usernames or passwords, no secret in a query string, text clipped, private items dropped (the same checks as `sanitizeSavedProfile`).
- Imported data is never approved. Pictures are `unreviewed` (a rejection is kept), quotes are `unconfirmed`. The owner approves facts and rights in the normal review. Approval flags in the extension are never trusted on the way back in.
- A quote leaves Video Pages only when approved and permitted.
- A hand-off onto an existing client keeps what that client already had (calls to action, selling points, social links) and de-duplicates by content.

## Where it lives

No new storage. The Personalization saved clients in this browser: `localStorage["smartvideo_clients"]`, field `savedProfile` (`SavedBusinessProfile`, schema version 1). Two optional fields were added: `ownerId` (the signed-in user's id) and `origin: "video-pages"`. Code: `src/shared/profileBridge/profileBridge.ts` (pure conversion), `savedProfileStore.ts` (read/write), `src/lib/outreach/profileContext.ts` (Video Outreach reader), `src/apps/video-pages/SavedProfileBridge.tsx` (buttons).

## Privacy

- A snapshot is offered only to the user whose id is in `ownerId`. Another user's snapshot, another website host, another schema version, or nobody signed in: nothing is offered.
- A snapshot with no `ownerId` was saved by the Personalization Modal before owners were recorded (the Modal does not always know the Clerk id). It is "device-local": the Video Pages and Video Outreach readers offer it, labelled "saved on this device", because the Modal already shows it to anyone using this browser. The hand-off never overwrites a device-local or another user's client; it creates its own.
- Reading never writes. Writing happens only from "Save to my clients". Nothing is sent to a server and no discovery is triggered.
- The profile is never put on a public page: `publicRow` removes `businessProfile` and `imports`; the bridge touches only the saved-clients key.
- Video Outreach gets read-only plain data about the sender's own business (`my_company`, `my_website`, ...), the brand, and offers the owner approved. Never quotes.

## Not built / needs a browser check

- The Video Outreach campaign editor (a separate bundle) reads the shared profile of a prospect's website through the host: `window.__ovSharedProfile(website)` (answered by `sharedPayloadFor(owner, website)`; this owner's own saves only, never a device-local snapshot, never another host). The payload is typed and re-validated in the editor (`apps/video-outreach/src/lib/outreach/review/sharedProfile.js`): unapproved branches, quotes without permission (and without the platform's permission for a review platform), pictures without an owned or licensed rights decision and offers that are not approved are removed; unknown keys are dropped. The Personalize tool shows it per prospect and offers the business name and licensed pictures; the call to action and every sender destination are never written. The older `window.__ovSavedBusinesses()` / `__ovSavedBusiness(website)` getters and the chip row are unchanged.
- Conflicts: every hand-off stamps `video_pages.updatedAt`. If the saved copy was written after Video Pages' last hand-off and both sides changed the same field, Save to my clients shows the differences (field, my value, saved value, winner) and writes nothing until the owner picks "Use my version" or "Keep the saved version". The automatic rule is: a hand-typed value wins, otherwise the newer write. Saving an unchanged profile is a no-op.
- No new table or migration: the profile lives in the existing saved clients and in `config.businessProfile`.
- The saved-clients store is per browser. Nothing is shared across devices or users.
