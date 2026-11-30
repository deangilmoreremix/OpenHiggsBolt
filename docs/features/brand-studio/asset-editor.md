---
name: Asset Editor
area: brand-studio
status: live
added: 2026-10-09
pr: TBD
route: /asset/[id]/edit
code:
  - app/(brand-studio)/asset/[id]/edit/page.tsx
---

## What it does
Canvas editor for a generated campaign asset: place the text block in one of the grid positions (for example bottom-left) and edit the headline, body and CTA text, their size and colour, and the background colour and opacity.

## Where in the app
Opened from a campaign asset.

## Depends on
`/api/assets`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
