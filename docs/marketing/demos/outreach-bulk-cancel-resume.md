# Bulk campaign: cancel and continue

**STAND-IN DATA, NOT PRODUCTION.** A real Chromium session (Playwright `recordVideo`, 1280x720 WebM, about 29 seconds) against a local stand-in setup: the Video Outreach studio build served by `scripts/e2e-outreach/serve.cjs`, the in-page host stand-in (`harness.html`), a stand-in research service, canned Supabase answers, a 3-second test-pattern video and made-up `.example` prospects. The host's page maker is a stand-in with an artificial delay so the run can be stopped part-way; it returns DRAFT pages.
Every frame carries the yellow "STAND-IN DATA, NOT PRODUCTION" label. It shows the screens working; it is not evidence of production behaviour, a real business, a real send or a real publish.

What it shows:
Research all, business names typed and facts approved for Ann and Bob only; a bulk run with Make personal pages on; Cancel part-way; Continue finishes what was queued without redoing finished prospects. Cara, Dev and Eli fail on purpose because their facts were never approved, and the card says why.

Recorded by `scripts/e2e-demos/outreach-more.cjs bulk`. Not shown: 500-prospect scale (see `docs/video-pages/PERFORMANCE_BENCHMARKS.md`), a real page service, sending or publishing.
