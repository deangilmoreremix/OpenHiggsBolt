---
name: Customer results and case studies
area: landing
status: planned
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Landing page > just above Pricing (#proof)
code:
  - components/landing/CustomerProofSection.tsx
  - src/data/customerProof.json
  - components/landing/__tests__/CustomerProofSection.test.tsx
---

## What it does
Shows customer results, screenshots of their original posts, and sourced case studies from other companies. It replaces the placeholder quotes that were on the page. Customer groups stay hidden while they are empty.

## Where in the app
Landing page, just above Pricing.

## Depends on
`src/data/customerProof.json` and post images in `public/landing/customer-proof/`. Get each person's permission before adding them.

## How to test
`npx vitest run components/landing/__tests__/CustomerProofSection.test.tsx`
