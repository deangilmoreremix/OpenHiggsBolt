---
name: Animated header logo
area: landing
status: beta
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#264
route: Landing page (/) > top bar, left
code:
  - components/landing/LandingNav.tsx
  - components/landing/useReducedMotion.ts
  - public/brand/logo-header.mp4
  - public/brand/logo-header.png
---

## What it does
The landing page's top bar shows the SmartVideo GO logo as a short animation that plays once and ends on the full "SmartVideo GO" lockup. Visitors who have reduced motion turned on see the still logo instead. Clicking it goes to the home page.

## Where in the app
The landing page (`/`), top bar, left side.

## Depends on
Static files only: `public/brand/logo-header.mp4` (the animation) and `public/brand/logo-header.png` (its poster and the reduced-motion image).

## How to test
Open `/`: the logo animates and finishes on "SmartVideo GO". With the operating system's reduce-motion setting on, only the still logo shows and no video element renders.
