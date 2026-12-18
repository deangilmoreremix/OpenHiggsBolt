# Outreach prospect to personal page

**STAND-IN DATA, NOT PRODUCTION.** A real Chromium session (Playwright `recordVideo`, 1280x720 WebM, about 16 seconds) against a local stand-in setup: the Video Outreach studio build served by `scripts/e2e-outreach/serve.cjs`, the in-page host stand-in (`harness.html`), a stand-in research service, canned Supabase answers, a 3-second test-pattern video and made-up `.example` prospects.
Every frame carries the yellow "STAND-IN DATA, NOT PRODUCTION" label. It shows the screens working; it is not evidence of production behaviour, a real business, a real send or a real publish.

What it shows:
Research Ann, type her business name and approve her facts in the Review card; the Personal pages card keeps the other prospects locked ("Facts not approved"); Create personal page returns a draft page link that is explicitly not published.

Recorded by `scripts/e2e-demos/outreach-more.cjs page`. Not shown: a real Video Pages page being created, the page opened by a visitor.
