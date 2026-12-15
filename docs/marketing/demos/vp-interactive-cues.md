# Interactive video: cues and seeking

**STAND-IN DATA, NOT PRODUCTION.** A real Chromium session (Playwright `recordVideo`, 1280x720 WebM, about 16 seconds) against a local stand-in setup: the stand-in Supabase (`scripts/e2e-video-pages/fake-supabase.cjs`), the app served locally from a production build, Clerk with dummy keys (signed out), a generated test clip, made-up `.example` businesses. The video is a generated test pattern, not a real video.
Every frame carries the yellow "STAND-IN DATA, NOT PRODUCTION" label. It shows the screens working; it is not evidence of production behaviour, a real business, a real send or a real publish.

What it shows:
Chapters listed and the timed button hidden; playing shows the "Book a call" button and a hotspot; clicking the chapter Details seeks the video; seeking back to 1.0 s; seeking to the end shows the end screen.

Recorded by `scripts/e2e-demos/vp-more.cjs cues`. Not shown: a real recording, mobile touch seeking.
