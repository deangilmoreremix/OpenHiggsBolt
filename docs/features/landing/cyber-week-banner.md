---
name: Cyber Week sale banner (landing page)
area: landing
status: live
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Landing page, very top above the nav
code:
  - components/landing/CyberWeekBanner.tsx
  - components/landing/LandingPage.js
  - app/globals.css
---

## What it does
A scrolling strip that reads "CYBER WEEK SALE · 50% OFF", in the page's cyan-to-purple gradient. It has no date because the offer is sent by email. It pauses on hover and is static for reduced-motion visitors.

## Where in the app
Top of the landing page, above the sticky nav (it scrolls away with the page; the nav stays sticky).

## Depends on
Pure CSS marquee (`.cyber-marquee*` in `app/globals.css`). To take the sale down, remove `<CyberWeekBanner />` from `LandingPage.js`.

## How to test
Open the landing page: the strip scrolls left continuously, pauses on hover, and is readable on a phone. Unit test: `components/landing/__tests__/CyberWeekBanner.test.tsx`.
