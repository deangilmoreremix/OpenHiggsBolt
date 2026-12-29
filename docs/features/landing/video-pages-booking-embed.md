---
name: Video Pages - optional inline booking embed
area: landing
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > page editor > Hero / Text and buttons card > Buttons > "Show the booking calendar", and Lead form options > "Also show the booking calendar under the thank-you button"
code:
  - src/lib/landingPages/enhance/bookingEmbed.js
  - src/lib/landingPages/puck/bookingEmbed.jsx
  - src/lib/landingPages/puck/formOptions.jsx
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/config.jsx
  - lib/pageCsp.js
  - src/lib/landingPages/__tests__/bookingEmbed.test.jsx
  - scripts/e2e-video-pages/features-booking-embed.cjs
---

## What it does
A page owner can choose to show their booking calendar right on the page, under a booking button or under the thank-you button after a form is sent. It is off by default: a page that does not opt in keeps its plain button exactly as before.

- **Only three providers.** Calendly, Cal.com and Google Calendar appointment-scheduling links over https (`bookingEmbedUrl`, exact host list: calendly.com, www.calendly.com, cal.com, www.cal.com, app.cal.com, calendar.google.com). Any other address stays a plain button; an arbitrary iframe address is never accepted.
- **Always a plain link.** Under the calendar there is always an "Open the booking page" link (same address, new tab, `noopener noreferrer`). If the frame errors or does not load within 12 seconds, a visible message appears and the frame is removed; the link stays.
- **Light and safe.** The frame loads only when it nears the screen (IntersectionObserver), is sandboxed (`allow-scripts allow-same-origin allow-forms allow-popups`), and fits a 390 px phone.
- **The sender's address is never replaced** by a prospect's contact: the booking address always comes from the page owner's saved button / thank-you option.

## Where in the app
Page editor: Hero or "Text and buttons card" > Buttons > pick "Yes, show it on the page" for a button; or the form's "Lead form options" > After the form is sent > Thank-you button, then "Also show the booking calendar under the thank-you button".

## Depends on
Content-Security-Policy `frame-src` for calendly.com, www.calendly.com, cal.com, www.cal.com, app.cal.com, calendar.google.com, added in `lib/pageCsp.js` (`withEmbedProviders`, used by `middleware.js`) for published pages (/p/) and the Video Pages studio only. No new libraries.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/bookingEmbed.test.jsx`; browser: `SPECS=booking-embed bash scripts/e2e-video-pages/run.sh` (booking hosts stubbed, not production).
