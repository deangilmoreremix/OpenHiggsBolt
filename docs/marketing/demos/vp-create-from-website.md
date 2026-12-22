# Create from website: review before anything is added

**STAND-IN DATA, NOT PRODUCTION.** A real Chromium session (Playwright `recordVideo`, 1280x720 WebM, about 26 seconds) against a local stand-in setup: the stand-in Supabase (`scripts/e2e-video-pages/fake-supabase.cjs`), the app served locally from a production build, Clerk with dummy keys (signed out), a generated test clip, made-up `.example` businesses. Discovery is answered by a fixed in-browser response (name "Example Bistro", a phone number, two pictures that do not exist), not by the real discovery worker.
Every frame carries the yellow "STAND-IN DATA, NOT PRODUCTION" label. It shows the screens working; it is not evidence of production behaviour, a real business, a real send or a real publish.

What it shows:
1. New page, then Create from website with a made-up address.
2. The review screen: facts and pictures start unticked and the screen says nothing is added until approved.
3. Ticking business name and phone; pictures that cannot be loaded stay unapproved (they need a rights choice and an explicit Approve).
4. The "Approve and see designs" button at the end.

Recorded by `scripts/e2e-demos/vp-more.cjs create`. Not shown: a real site read, picture rights approval of a real picture, saving the page.
