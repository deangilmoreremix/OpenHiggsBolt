# Lead form to the Leads tab

**STAND-IN DATA, NOT PRODUCTION.** A real Chromium session (Playwright `recordVideo`, 1280x720 WebM, about 17 seconds) against a local stand-in setup: the stand-in Supabase (`scripts/e2e-video-pages/fake-supabase.cjs`), the app served locally from a production build, Clerk with dummy keys (signed out), a generated test clip, made-up `.example` businesses. The owner's API routes are answered in the browser from the rows the real public lead route just stored in the stand-in database. Delivery to webhooks, email or an email service is not exercised.
Every frame carries the yellow "STAND-IN DATA, NOT PRODUCTION" label. It shows the screens working; it is not evidence of production behaviour, a real business, a real send or a real publish.

What it shows:
A visitor fills in the lead form on a published page and sends it; the owner opens the page in the studio and its Leads tab, which shows the lead with what was typed and the counters updated.

Recorded by `scripts/e2e-demos/vp-more.cjs leads`. Not shown: real delivery, real sign-in, real database policies.
