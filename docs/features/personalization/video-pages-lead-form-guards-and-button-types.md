---
name: Video Pages - lead form guards, e-mail sign-up boxes and button types (browser pass)
area: personalization
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Published page lead forms, e-mail sign-up band and List Builder form; Video Pages editor > a button's "Button type" (Hero buttons, bottom button bar)
code:
  - src/lib/landingPages/puck/leadGuards.js
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/optinForm.jsx
  - src/lib/landingPages/puck/ctaPresets.js
  - src/lib/landingPages/puck/CtaPresetFields.jsx
  - src/lib/landingPages/templates.js
  - scripts/e2e-video-pages/features-t06-leads.cjs
---

## What it does
Every public sign-up box on a Video Page now behaves like the main lead form: a hidden spam-trap box named `website` that people never see and Tab skips (a bot that fills it gets a normal thank-you but no lead is stored), a consent tick box when the page has a consent notice (the send is blocked until it is ticked), one stable submission id per box so a double click or a retry after a lost connection stores one lead, and plain visitor messages for missing boxes, consent, too many attempts and network trouble. This now covers the e-mail sign-up band and the List Builder form (inline and gate), not only the main form.

Button types: the eight standard buttons (Book a call, Request a consultation, Get a quote, Contact us, Visit website, View offer, Call business, Send email) fill the button text, but only when the text is still a placeholder ("Button" or the bottom bar's starting text); text the owner wrote is kept. A phone number or address typed for Call business or Send email is kept exactly as typed until the box is left and then saved as a `tel:` or `mailto:` link, and the bottom bar shows it as a working link. Unsafe links (such as `javascript:`) show an inline error in the editor and are never drawn on the published page.

Fixed in this pass: the List Builder form's click-demo pointer covered the whole inline form for ever (it now goes away on a tap or after its "Show for" seconds); typing a phone number key by key into a button link produced a broken `tel:` value; the bottom bar's "Call business" with a typed number linked to the form; picking a button type did not replace the bottom bar's starting text.

## Where in the app
Published page > any lead form, e-mail sign-up band, List Builder form. Video Pages editor > select a Hero or the Bottom button bar > Button type.

## Depends on
`POST /api/landing-pages/<id>/lead` (server enforces honeypot, required boxes, consent, rate limit), page `config.consent.notice`. No migration, key or paid service.

## How to test
`SPECS=t06-leads bash scripts/e2e-video-pages/run.sh` (63 checks in Chromium against the real public routes; stand-in database and signed-out Clerk, not production). Unit: `src/lib/landingPages/__tests__/t06ClientWiring.test.jsx`, `optinForm.test.jsx`.
