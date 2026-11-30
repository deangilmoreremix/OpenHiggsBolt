---
name: Brand DNA
area: brand-studio
status: live
added: 2026-10-09
pr: TBD
route: /brand/[id]
code:
  - app/(brand-studio)/brand/[id]/page.tsx
  - app/api/brands
---

## What it does
View and edit a brand's extracted DNA: Core Identity, Voice & Personality, Colors and logo. From here you can start a campaign for the brand, and the page offers the shared Personalize action.

## Where in the app
Opened from the Brand Studio after a brand is analyzed.

## Depends on
`/api/brands`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
