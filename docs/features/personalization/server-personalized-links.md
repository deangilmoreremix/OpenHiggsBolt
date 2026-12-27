---
name: Server-side personalized links
area: personalization
status: beta
added: 2026-12-23
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > Contacts / Campaign
code:
  - src/lib/landingPages/server/contactVariant.js
  - src/lib/landingPages/enhance/variants.js
  - src/lib/landingPages/server/contactVariantAdmin.js
  - app/p/[slug]/page.tsx
  - src/apps/video-pages/ContactsTab.tsx
---

# Server-side personalized links

Each contact's personal link (`/p/<page>?c=<contact id>`) shows that contact's approved logo, brand colour, hero picture, video, products, services, offer and button text. The server applies them before the page is sent, so nothing for another contact is ever in the HTML.

## What it does
- One read of the contact's row gives only the allow-listed name/company tokens and the approved variant (`resolvePublicContact`). Email, notes and other fields are never returned.
- Pictures that the page's saved business profile lists as not approved or not rights-cleared are removed from the public variant.
- The link id is a random 12-character code, not a name or email. The owner can turn a link off (Contacts tab, "Turn link off") without deleting the contact; it then shows the standard page. Removing the contact also ends it.
- Stale variants (profile changed after approval) still fall back to the standard page.

## Where it lives
- `src/lib/landingPages/server/contactVariant.js` (resolver, asset filter)
- `src/lib/landingPages/enhance/variants.js` (`unapprovedAssetUrls`, `stripUnapprovedAssets`)
- `src/lib/landingPages/server/contactVariantAdmin.js` (`setLinkRevoked`)
- `app/p/[slug]/page.tsx`, `app/api/landing-pages/[id]/contacts/[contactId]/revoke/route.ts`
- `src/apps/video-pages/ContactsTab.tsx`, `CampaignPanel.tsx`

## Limits
Tested with stand-in database tests only (`serverContactVariant.test.js`); not browser-verified. No database migration is needed.
