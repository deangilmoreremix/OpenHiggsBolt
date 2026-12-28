---
name: Video Pages - page descriptions, product sections and service sections (from the approved profile)
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website, and the page editor > Business profile
code:
  - src/lib/landingPages/enhance/textFit.js
  - src/lib/landingPages/enhance/catalogItems.js
  - src/lib/landingPages/enhance/catalogSections.js
  - src/lib/landingPages/enhance/pageDescriptions.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/enhance/applySiteProfile.js
  - src/lib/landingPages/enhance/creationSummary.js
  - src/lib/landingPages/enhance/publishing.js
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/lib/landingPages/puck/profileBlocks.jsx
  - src/apps/video-pages/SectionsPanels.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/apps/video-pages/BusinessProfileReview.tsx
  - src/apps/video-pages/PageEditor.tsx
  - scripts/e2e-video-pages/features-task06.cjs
---

## What it does
Three features that put the approved business profile into the page's words and cards. All are deterministic and free (no AI call)
and use only what the owner approved.

**Automatic page descriptions (VP-016).** Candidates for the description boxes the design already has: the hero paragraph, the
about text, the intro of a products or services section, and the search and sharing fields of the page (search title, meta
description, social card title and description). Each candidate shows where it came from ("from: About text of <page>"), its
formula and a length counter; you can edit it, see the current and the new text, apply it and undo it. The text is the approved
description, trimmed on a sentence boundary to the box's length, joined with the approved services, products, place, the years in
business (only if the site published them and you approved them) and a live offer. Text you typed is never replaced without asking.
No superlatives, guarantees, scarcity or numbers that are not in your data; a sentence that sounds like a customer quote is left
out and listed with the reason. Markup is removed; very long, empty and non-Latin text is handled (Japanese is not given spaces).
The meta description has a visible check for 50 to 160 characters and cannot be applied when too short or too long.

**Automatic product sections (VP-017) and service sections (VP-018).** Approved products and services fill the design's feature
cards, or, when the owner picks "cards" (or the design has none left), a new products or services cards section is added before the
contact band. A card has the name, the approved picture (approved and cleared for use), the price as published, a description
excerpt cut on a sentence, and a link only when the owner ticked "Show the link of ... on its card" (off by default). A missing
price, description or picture is simply left out (an icon is used instead of a picture; services get an icon by keyword, a neutral
tick when nothing matches). The owner picks which approved items appear, orders them with up and down, sees "Showing N of M" and
can type a keyword (the prospect's trade) to put the matching item first. At most 12 cards; phones show one column; a picture that
fails to load is hidden. The public page escapes all text.

**Where the picks happen.** In the Create from website flow, the summary step has the picker and lists exactly which sections will
be filled and from which items. In the editor, Business profile > "Products, services and descriptions" has the same picker with
apply and undo, the description ideas, and **Refresh from approved profile**. Refresh re-applies only the sections that are still
exactly as they were filled: each filled section carries an `autoFilled` marker (a fingerprint of what was written), so a section
you changed by hand is reported as kept and only replaced after you confirm. The marker is saved with the page and survives
reload; the search and sharing fields keep a fingerprint too (`publish.autoText`) so typed text is recognised.

Nothing is published automatically. Publishing uses the same quality gate as every other page.

## Where in the app
Video Pages > New page > Create from website (summary step and the editor above the page). Video Pages > open a page > Business
profile > Products, services and descriptions.

## Depends on
The reviewed business profile (Tasks 01 to 05). No new service, login, database table or paid AI. A link on a card needs the new
per-item approval, so cards made before it show no link until approved.

## How to test
`node scripts/e2e-video-pages/features-task06.cjs` through `scripts/e2e-video-pages/run.sh` with `SPECS="task06"` (Chromium, stand-in
worker and Supabase; no live worker run). Unit and dom: `npx vitest run src/lib/landingPages src/apps/video-pages src/shared`
(`catalogSections.test.js`, `pageDescriptions.test.js`, `sectionsPanels.test.tsx`, `catalogFlow.test.tsx`).
