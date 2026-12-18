---
name: Video Pages - business galleries, FAQ sections and offer sections (from the approved profile)
area: personalization
status: beta
added: 2026-12-17
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website, and the page editor > Business profile
code:
  - src/lib/landingPages/enhance/extraSections.js
  - src/lib/landingPages/enhance/catalogItems.js
  - src/lib/landingPages/enhance/catalogSections.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/offerWindow.js
  - src/lib/landingPages/puck/profileBlocks.jsx
  - src/lib/landingPages/puck/config.jsx
  - src/styles/landing-pages/puck-pages.css
  - app/p/[slug]/PublicPage.tsx
  - src/apps/video-pages/SectionsPanels.tsx
  - src/apps/video-pages/ProfileFactsReview.tsx
  - src/apps/video-pages/BusinessProfileReview.tsx
  - scripts/e2e-video-pages/features-task07.cjs
---

## What it does
Three more sections that are filled from the approved business profile, using the same picker, the same `autoFilled` marker, the same
apply, undo and "Refresh from approved profile" as the product and service sections. All are deterministic and free (no AI call) and
use only what the owner approved.

**Automatic business galleries (VP-019).** Approved pictures whose rights are "owned" or "licensed" (hero, gallery, product and
service pictures; logos are left out) become a picture gallery section. The owner picks which pictures, orders them with up and down
and chooses grid, carousel or masonry (CSS grid, container queries and scroll-snap; no script is needed to see it). The caption is
the approved alt text or title only; it is never invented. Alt text is always set: when a picture has none it falls back to the
business name and the picture's category. Pictures are lazy loaded with their width and height (or an aspect ratio) so the page does
not jump; one `src` is used because the source offers no `srcset`. A picture that fails to load is hidden. A click or Enter opens a
lightbox (modal dialog, arrow keys, Escape, Tab stays inside, swipe on phones, focus returns). The carousel scrolls instantly when
the visitor asks for reduced motion. A keyword for the prospect puts matching pictures first. At most 24 pictures, with "Showing N
of M". Fewer than two approved pictures: no gallery section is added. Pictures that already sit in a design's own picture slots are
not repeated.

**Automatic FAQ sections (VP-020).** The review step now lists the questions found on the website (question and answer exactly as
published, with the source page). The owner approves, edits (the answer is only shortened by the owner), removes or adds a question;
a repeat of an existing question is refused and a repeat found on the site is merged. Approved questions fill the design's own
question card, or add an accessible accordion section (`details` and `summary`: keyboard operable, readable without script).
Answer markup is reduced to plain text and links, and only `https` links stay. The owner orders and picks them; a keyword puts the
matching question first; "Showing N of M"; at most 20. No approved question: no section. `FAQPage` structured data is written into
the public page only for approved questions that the design shows with the same text (and not once the owner has edited the
section by hand); `<`, `>`, `&` and line separators are escaped so a question cannot close the script. The structured data is
rendered at the top of the page body by the page component, because the App Router cannot put a script into `<head>` from a page;
search engines read it from there.

**Automatic offer sections (VP-021).** Approved offers that are live now (expired and not-yet-started offers are excluded, and the
render-time window of `offerWindow.js` still applies on the public page and the preview) fill a dedicated offers section, added
next to the page's own offer banner. A card has the title, the terms as published, the price or discount as published, "Until
<date>" only when the site published a real end date, the offer picture, and the purchase or booking link only when the owner
approved it (the sender's own button destinations are never changed). A countdown shows only for a real end date, using the existing
countdown. Several offers become cards. When the last offer ends the section disappears at render time and the rest of the page keeps
its layout. Nothing is invented: no price, deadline or scarcity.

**Where the picks happen.** In Create from website, the summary step has a pick for each kind and lists exactly which sections will be
filled and from which items. In the editor, Business profile > "Products, services and descriptions" has the same pick with apply and
undo, and **Refresh from approved profile**, which leaves a section you changed by hand alone (it reports it and asks before
replacing).

Nothing is published automatically. Publishing uses the same quality gate as every other page.

## Where in the app
Video Pages > New page > Create from website (review, summary step, and the editor above the page). Video Pages > open a page >
Business profile.

## Depends on
The reviewed business profile (Tasks 01 to 06). No worker change: the worker already captures questions (FAQPage structured data,
`details` blocks and heading plus answer lists). No new service, login, database table or paid AI.

## How to test
`node scripts/e2e-video-pages/features-task07.cjs` through `scripts/e2e-video-pages/run.sh` with `SPECS="task07"` (Chromium, stand-in
worker and Supabase; no live worker run; Playwright clock for the offer end; axe-core for WCAG 2 A and AA on the three sections).
Unit and dom: `npx vitest run src/lib/landingPages src/apps/video-pages src/shared` (`extraSections.test.js`,
`extraSectionsDom.test.tsx`).
