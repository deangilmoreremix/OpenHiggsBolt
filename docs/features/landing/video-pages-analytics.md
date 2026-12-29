---
name: Video Pages - analytics from stored events
area: landing
status: beta
added: 2026-12-23
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > My pages > a page > Analytics
code:
  - src/lib/landingPages/tracker.js
  - src/lib/landingPages/enhance/analyticsModel.js
  - src/lib/landingPages/enhance/checkoutHosts.js
  - src/lib/landingPages/server/interactions.js
  - src/apps/video-pages/AnalyticsTab.tsx
  - src/apps/video-pages/InsightsPanel.tsx
  - app/api/landing-pages/[id]/events/route.ts
  - app/p/[slug]/PublicPage.tsx
  - src/lib/landingPages/__tests__/enhanceAnalytics.test.js
  - src/lib/landingPages/__tests__/tracker.test.js
  - src/lib/landingPages/__tests__/interactionRoutes.test.ts
  - src/apps/video-pages/__tests__/InteractionsInsightsLeads.test.tsx
  - src/lib/landingPages/enhance/watchProgress.js
  - src/lib/landingPages/server/publicAccess.js
  - src/apps/video-pages/ContactsTab.tsx
  - src/lib/landingPages/__tests__/t07Analytics.test.js
  - scripts/e2e-video-pages/features-t08-analytics.cjs
  - scripts/e2e-video-pages/features-t07-analytics.cjs
---

## What it does
The Analytics tab of a Video Page shows the numbers the page really recorded. Nothing is estimated or random.

- **Views** count every time the page opens. **Unique visitors** count one per visit (a random id kept for that visit; no cookies, no fingerprint), so the same person coming back later counts again. Only visits that recorded a view count.
- **Plays, completed, completion rate** (completed plays / plays) and the **25 / 50 / 75 / 100 percent video milestones** (visits that reached each, and the share of visits that played).
- **Button clicks, booking link clicks and purchase link clicks** are counted apart. A calendar link is a booking click; a hosted checkout link (Stripe, PayPal, Gumroad and the other allow-listed hosts) is a purchase click. Neither is also counted as a button click.
- **Leads** are counted only by the server, after the form submission is stored. **Lead conversion rate** = leads / views. A browser cannot report a lead, a booking confirmation or a purchase confirmation.
- Bookings and sales are **not** reported as conversions: a click only shows interest. They are counted only when a connected calendar or checkout confirms them (`booking_confirmed`, `purchase_confirmed`), which needs an integration that is not part of this feature.
- Per page and per personal link: the People card and the Personal links tab count visits by link; the Sources table counts campaign tags.
- The same event sent twice (a retry, a beacon resend) is stored once (its event id). Do Not Track, Global Privacy Control and the opt-out switch stop all collection. Events leave in batches and when the tab is hidden or closed (`sendBeacon`); scroll depth uses an IntersectionObserver; video watching uses the player's own events.
- **Task 07 rules.** The signed-in owner of a page and the editor preview are never visits (nothing is sent for them and the events route ignores the owner). A video that only loads is not a play, and neither is one that starts by itself: an autoplayed (muted) video records no play, watched seconds or milestones until the visitor interacts with the player (a click, tap or key press on it or its controls, unmuting, fullscreen, a seek by gesture or pressing an embed's play button). The play is then recorded once, and milestones count only from playback after that first interaction. A page without autoplay is unchanged. For YouTube, Vimeo and Wistia the provider cannot say whether a start was user-initiated, so a play counts only after a gesture on the embed (pressing its play button, or focus moving into the provider's frame). The 25 / 50 / 75 percent milestones are credited only for playback that walked over them: a seek or drag straight to 80 percent credits none of them, and a finish counts only after 75 percent was credited. Play and milestones are sent once per visit (kept in the visit's session storage), so a reload or a replay does not count again; time while the tab is hidden is not watched. The video numbers on the cards count visits, not raw events.
- **Video by player.** HTML5 file, YouTube (IFrame API), Vimeo (player messages) and Wistia (embed API) are listed separately. A player that was played but never reported where the playhead was shows "Unavailable" for its milestones (never zero, never estimated); only players that were used are listed.
- **Funnel by visit** is views, plays, half watched, finished, button or booking click, form sent, in that order, each from stored events with its rate. **Personal links** show for each link: opened, video played on this link, how far, button and booking clicks, form sent. It is activity on the link, not proof of who opened it (no names are claimed and nothing identifies a person).
- Only the page's owner can read these numbers (the stats and interactions routes refuse everyone else).

## Where in the app
Video Pages > My pages > open a page > Analytics.

## Depends on
`landing_page_events` (coarse totals) and `landing_page_interactions` (per-visit events, migration `20261210120000_landing_page_interactions.sql`; the live schema read at the start of Task 07 already has it). Without the second table the tab shows totals only and Unique visitors reads a dash.

## How to test
`npx vitest run src/lib/landingPages/__tests__/enhanceAnalytics.test.js src/lib/landingPages/__tests__/tracker.test.js src/lib/landingPages/__tests__/interactionRoutes.test.ts src/apps/video-pages/__tests__/InteractionsInsightsLeads.test.tsx`. Browser: `SPECS=t07-analytics` (workflows C and D) and `SPECS=t08-analytics bash scripts/e2e-video-pages/run.sh` (needs `CLIP`; stand-in backend, see the spec header). This is not production verification.
