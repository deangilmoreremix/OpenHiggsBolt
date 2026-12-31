---
name: Business research - contact details are real addresses, never stitched text
area: personalization
status: live
added: 2026-12-31
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website; any studio step that researches a business website
code:
  - netlify/functions/_personalization/src/server/businessEnrichment/extract.ts
  - netlify/functions/_personalization/src/server/businessEnrichment/__tests__/enrichment.test.ts
  - services/scrapling-worker/business_extractor.py
  - services/scrapling-worker/tests/test_contacts_not_stitched.py
---

## What it does
When a business website is researched, an email, phone number or social link is shown only if it is written on the page (a mailto: or tel: link, structured data, or a plain address in one run of text). Text from neighbouring parts of a page is no longer run together, so a page with "contact", an address and "postal" next to each other no longer produces an address like `contactiana@iana.orgpostal`. An address whose domain ends in a real extension with extra letters stuck on it is dropped, and "name [at] example.com" is not turned into an address.

## Where in the app
Video Pages > New page > Create from website, and any other step that reads a business's website for contact details.

## Depends on
The page-text reader in `businessEnrichment/extract.ts` and the shared Scrapling worker's `business_extractor.py` (its mailto: check). The live worker only picks up the change once the owner deploys it.

## How to test
`cd services/scrapling-worker && python -m pytest tests/test_contacts_not_stitched.py`, and `npx vitest run` on `enrichment.test.ts` (the "contact extraction never stitches text together" group).
