# Personalized pages for 3 businesses: isolation

**STAND-IN DATA, NOT PRODUCTION.** A real Chromium session (Playwright `recordVideo`, 1280x720 WebM, about 33 seconds) against a local stand-in setup: the stand-in Supabase (`scripts/e2e-video-pages/fake-supabase.cjs`), the app served locally from a production build, Clerk with dummy keys (signed out), a generated test clip, made-up `.example` businesses. Three contacts with approved variants are seeded directly in the stand-in database.
Every frame carries the yellow "STAND-IN DATA, NOT PRODUCTION" label. It shows the screens working; it is not evidence of production behaviour, a real business, a real send or a real publish.

What it shows:
The same published page opened with no personal link, then with the personal link of Brightline Bakery (Maya), Acme Plumbing (Sam) and Evergreen Dental (Ria), then without a link again. Each personal page shows only that business's own headline, subhead and services; the plain page afterwards shows none of them.

Recorded by `scripts/e2e-demos/vp-more.cjs isolation`. Not shown: the owner's approve-and-save screens (covered by `features-variant-authoring.cjs`), real email links.
