---
name: Video Pages - website to page flow (template matching, summary, headline ideas)
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website
code:
  - src/lib/landingPages/enhance/templateRecommend.js
  - src/lib/landingPages/enhance/templateMatch.js
  - src/lib/landingPages/enhance/creationSummary.js
  - src/lib/landingPages/enhance/pageHeadlines.js
  - src/lib/landingPages/enhance/applySiteProfile.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/WebsiteFlowPanels.tsx
  - src/apps/video-pages/SavedProfileBridge.tsx
  - scripts/e2e-video-pages/features-task05.cjs
  - scripts/e2e-video-pages/harness-task05.tsx
---

## What it does
One continuous path from a website address to a page in the editor, in the Video Pages picker.

1. Enter the website and choose how deeply to read it (Quick, Deep or Complete), or use a profile you already saved for that
   website (no new read).
2. Review and approve the facts found: products, services, pictures, videos, offers, contacts, locations and quotes. Only what you
   approve is used anywhere later.
3. See the three best designs for the business. Each has a live preview, the reasons it fits, the data it would still need, and a
   "Why this one" text. You can change the goal (get leads, bookings, introduce the business, sell) and pick any of the 77 designs.
   The ranking is deterministic and free (no AI call): trade words, what you have (products, services, a live offer, approved
   quotes, locations, a video, few or many pictures), the goal, and whether your brand colour stays readable on the design.
   With no approved details it falls back to flexible general designs and says why.
4. Before anything is created, a summary lists which sections will be filled and from which approved items, what stays as the
   design's own text (and which of those hold sample names, numbers or quotes), what you have not approved and so is not used.
5. Choose the video or picture, including an approved video found on the website (an embed is kept as an embed).
6. The page opens as a draft in the usual Puck editor, branded with the approved colours, logo and fonts, and saved with the
   reviewed business profile. Back to the designs keeps your edit ("Continue editing"); closing with unsaved changes asks first.
7. Headline ideas: 3 to 5 candidates each for the headline, subheadline and button text, written by fixed formulas from approved
   facts only. Each shows where its words came from and the formula; you can edit it, review the change (now and new text) and
   apply it. One tap undoes it. Text you typed is never replaced without asking. No rankings, superlatives, guarantees, invented
   numbers or scarcity; such text is left out and listed with the reason. Names are cleaned (markup, tokens, ALL-CAPS Latin names,
   very long names); non-Latin names are never recased. Candidates fit the length of the design's own text box.

Nothing is published automatically. Publishing uses the same quality gate as every other page.

## Where in the app
Video Pages > New page > Create from website. The editor and My pages are unchanged.

## Depends on
The discovery worker for new reads (not needed when a saved profile is used). No new service, login, database table or paid AI.

## How to test
`node scripts/e2e-video-pages/features-task05.cjs` through `scripts/e2e-video-pages/run.sh` with `SPECS="task05"` (Chromium,
stand-in worker and Supabase; no live worker run). Unit: `npx vitest run src/lib/landingPages src/apps/video-pages`.
