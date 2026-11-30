---
name: Landing Page
area: platform
status: live
added: 2026-06-08
pr: TBD
route: /
code:
  - app/page.js
  - components/landing/LandingPageClient.js
  - components/landing/LandingPage.js
  - components/landing/FaqAccordion.tsx
  - components/landing/TestimonialCarousel.tsx
  - components/landing/AIVideoGallery.tsx
---

## What it does
Public marketing page: "SmartVideo GO, Premium AI Video Studio". Presents generating videos, VFX and campaign assets with 200+ models (Flux, Midjourney, Kling, Veo, Seedance and more), with a hero, studio showcase, demo media, an AI video gallery, testimonials and an FAQ. Sign-in controls appear only when a Clerk key is configured.

## Where in the app
Home page `/`.

## Depends on
Clerk (optional in local development); landing data in `components/landing/landingData`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
