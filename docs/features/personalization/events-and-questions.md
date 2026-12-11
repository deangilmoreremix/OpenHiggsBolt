---
name: Upcoming events, website questions and font weights
area: personalization
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Personalize > Suggested for this video
code:
  - src/shared/personalization/personalizationPlan.ts
  - src/shared/personalization/beamProfileContent.ts
---

## What it does
When the business website publishes events or a questions-and-answers section, the suggestions list shows them as text you can review. Each has a link to the page it came from.

Events that have not finished are shown soonest first, up to two. An event the page gave no date for is kept and marked "check it is still on", never guessed. If the video has a promotional message slot, nothing else is proposed for it, and it is empty, the first event can fill it. Otherwise the event is text to copy. Events are never ticked by default.

Questions the website answers (up to three) appear as one "Questions the website answers" row. An answer is cut at a sentence end and never reworded. The row is copy-only, for a script, captions or the landing page. Nothing is spoken or generated from it.

## Font weight and style
The worker also reads the weight (100 to 900) and italic style the site's own CSS states for headings and body text, and the Found tab and business overview show them next to the font name, for example "Oswald 700 italic". A weight is reported only when a rule gives it as a number in steps of 100 or as normal or bold; relative values and variables are left out. The editor draws the nearest embedded font, and the plan's Brand fonts row applies the weight and style to it where that font has them (see Brand fonts and tone for the rules).

## Depends on
The deployed discovery worker returning `faqs` and `events`. The worker running today is the older build without those fields, so these rows stay empty until it is redeployed.

## Limits
Built and unit-tested (8 tests in `personalizationPlan.test.ts`); not yet run on real websites.
