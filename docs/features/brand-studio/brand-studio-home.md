---
name: Brand Studio
area: brand-studio
status: live
added: 2026-10-09
pr: TBD
route: /brand-studio
code:
  - app/(brand-studio)/brand-studio/page.tsx
  - app/(brand-studio)/layout.tsx
  - app/api/brand/analyze
---

## What it does
Entry to the Brand Studio, one application with one shell for the flow: paste a website URL, get a Brand DNA, create campaigns, generate assets, then use the Photo Studio. Every Brand Studio route lives inside one layout, so they share a menu, and the layout mounts the shared Personalization provider once. Access is checked against an entitlement. TBD: confirm which entitlement.

## Where in the app
Studio tab "Brand Studio" (`/studio/brand-studio`), which redirects to `/brand-studio`.

## Depends on
`POST /api/brand/analyze`; Open-Pomelli upstream flow. TBD: a `brand-analyze` Supabase function also exists; confirm whether it is still used.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
