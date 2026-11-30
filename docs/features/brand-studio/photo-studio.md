---
name: Photo Studio
area: brand-studio
status: live
added: 2026-10-09
pr: TBD
route: /photo-studio
code:
  - app/(brand-studio)/photo-studio/page.tsx
  - app/api/photo-studio
---

## What it does
AI product photography. Pick a category (E-commerce, Lifestyle, Food & Beverage, Tech & Electronics, Beauty & Fashion, Health & Wellness) and a style, start from a brand or a product URL, and generate. Offers the shared Personalize action.

## Where in the app
Reached from the Brand Studio shell.

## Depends on
`POST /api/photo-studio`; entitlement check.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
