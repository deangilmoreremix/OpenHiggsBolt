---
name: Video Pages - offers and contacts on the public page, with offer expiry
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website; published page /p/<slug>
code:
  - src/lib/landingPages/enhance/offerWindow.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/factUtils.js
  - app/p/[slug]/page.tsx
  - app/p/[slug]/PublicPage.tsx
  - services/scrapling-worker/business_extractor.py
---

# Video Pages: offers, contacts and the public page (Task 03A-2)

What the owner sees and what visitors get.

## Offers (VP-008)
- Discovery reads offers from Schema.org (Offer, Event, Product offers with price, currency, validFrom, priceValidUntil, availability) and from clearly marked page blocks (discount banners, coupon text, "limited time" lines). It copies what the page says and never invents a price, discount, date or "only a few left" message.
- In the review each offer shows its title, description, price and currency, discount (percent or amount), terms, start and end dates, source page, picture, and a purchase or booking link that only counts once you tick it as approved. You can edit, approve or reject every field.
- Status labels: "Until <date>", "No end date published" (no date is ever filled in for you), "Starts <date>" (not shown on the page until that day), "Ended <date>" (flagged and never put on the page). Two offers with the same title and terms, or the same source and discount, are marked as duplicates.
- Approved live offers feed the offer banner, the Countdown (only when there is a real end date; otherwise no countdown), the plans offer clock, the offers section and the related product or service card.
- Approved offers and their dates are saved with the page and come back when you reopen it.

## Contacts (VP-009)
- Phones, emails, addresses, opening hours, contact page and form links come from Schema.org (Organization, LocalBusiness, ContactPoint) and from the page (tel: and mailto: links, address blocks). Each has its source page. Branch details stay with their branch.
- Phone numbers are checked with libphonenumber-js (country guessed from the address or the website's domain) and shown as an international or national number; invalid values are flagged and not offered. Duplicates are merged.
- Only approved contacts reach the page's contact band and footer.
- The review states that these are the business's details and never replace your own booking link, button links, form destination, phone or email. This is enforced in code (`SENDER_OWNED_KEY`, `restoreSenderOwned`) and tested.

## Public page
- An offer's validity window is saved on the page (banner, countdown, plans clock, offer cards). It is checked every time the public page is served and again in the visitor's browser when it opens, on a timer and when the tab regains focus. After the end date the offer words and clock disappear and the rest of the page stays; before the start date the offer is not shown (its words are not even sent to the browser, so it appears the first time the page is loaded after the start date, not while an older copy stays open).
- The public page is served with no-store cache headers, so a cached copy cannot keep an offer that has ended past the next request.
- Rejected, unapproved and discovery-only information (sources, dismissed items, ownership flags, review flags, the saved profile) is not in the public page or its public data.

Verification: browser spec `scripts/e2e-video-pages/features-task03a-public.cjs` (real `/p/<id>` route, stand-in database and stand-in worker, no live site).
