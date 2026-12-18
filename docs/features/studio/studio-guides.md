---
name: Public studio guides (/studios)
area: studio
status: beta
added: 2026-12-08
pr: deangilmoreremix/openhiggsbolt#0
route: /studios (hub) and /studios/<studio> (one guide per studio); public, no sign-in
code:
  - app/studios/page.js
  - app/studios/[slug]/page.js
  - src/studioGuides/studioGuides.core.js
  - src/studioGuides/loadGuides.js
  - app/sitemap.js
  - components/landing/LandingPage.js
  - components/landing/landingData.js
  - src/studioGuides/shots.json
  - src/studioGuides/renderGuide.js
  - src/data/askKb/image.json
  - middleware.js
  - tests/studio-guides.vitest.test.ts
---

## What it does
A public guide for each of the 32 studios in the app (Caption Studio is covered inside the AI Clipping guide): what the studio does, every feature with a definition, step-by-step use, inputs and outputs, limits, troubleshooting, FAQs and a glossary. The hub at `/studios` groups them by category and links to each guide. Guides are server-rendered, so search engines read the full text.
Public pages, not in the studio menu: open `/studios` (linked from the landing page header menu as "Studio guides" and from the footer, and listed in `/sitemap.xml`), then pick a studio. Each guide's "Open" button goes to the studio itself (which needs sign-in).
## Where in the app
Public pages, not in the studio menu: open `/studios`, then pick a studio. Each guide's "Open" button goes to the studio itself (which needs sign-in).

## Depends on
- `src/data/askKb/<studio-id>.json`: one knowledge file per studio. The guide text comes only from these files.
- Each file records `sourceFiles` (the code it was checked against), `verification` (what was read and when) and `notConfirmed` (what the code does not settle: prices, server-side limits, plan access). Re-check a file whenever its studio's UI changes.
- `middleware.js`: the protected-route matcher is `/studio(/.*)?`. The older `/studio(.*)` also matched `/studios` and sent visitors to sign-in.
- Videos: every guide except SmartAgentSDR (no walkthrough recorded yet) has a "Watch the tour" section with the studio's own narrated walkthrough from `public/deep-dives/` (via `src/data/studioDeepDives.ts`), and an "Example videos" section with the studio's short promo from `public/demos/` (via `src/data/studioDemos.ts`) where one was made. The AI Clipping guide also carries the Caption Studio promo and walkthrough, since captions open from a clip. The recordings use sample media for results, and the page says so. Hero images are frames of these recordings (`public/deep-dives/*.jpg`, `public/studio-guides/`); a studio screenshot in `public/studio-guides/shots/<studio>.jpg` is the hero where one exists (28 of 31 studios; captured from the app, some with sample data). Per-feature screenshots are listed in `src/studioGuides/shots.json` (14 features in 10 studios, files in `public/studio-guides/shots/<studio>/`); features without one show text only.

- Addresses: every guide has one public address, `https://go.smartvid.app/studios/<slug>/` (hub: `/studios/`). The canonical link, the Open Graph address, the sitemap entry and the structured data all use that full address with the trailing slash (`SITE_ORIGIN` in `src/studioGuides/studioGuides.core.js`).
- Video titles: each promo is titled with the guide's own name ("Recipes: quick demo", not the older demo name "Skills").
- Videos not yet re-recorded: the GO AI Studio tour and promo (`public/deep-dives/muapi-studio.mp4`, `public/demos/muapi-studio.mp4`) show the studio before it was rebuilt, and the SmartDownloader tour (`public/deep-dives/media.mp4`) still shows the old "Media Hub" heading. SmartAgentSDR has no video.
- Feature screenshots: a feature walkthrough shows a screenshot when `src/studioGuides/shots.json` has an entry for it, under the studio's id and the exact feature name. Images live in `public/studio-guides/shots/<studio>/` and are listed in `src/studioGuides/publicImages.json` (regenerate with `node scripts/gen-studio-guide-images.mjs`).
  - Covered: Edit Studio (all 22 features: the 20 tools, Apps and AI Audio & Music), Storyboard (all 5), Zack D Studio (Starter script, Templates, Character sheets, Keyframes), Video Pages (77 landing page designs, Personalize for).
  - Left without a screenshot on purpose: the Zack D features that need a MuAPI key or a paid generation (Motion clips, Final cut, Captions) and Voice and music, whose section is covered by the bottom bar on the demo project; the Video Pages features that need a saved page, a published page or customers (Visual page editor, Image library picker, Publish and share, Personal links).
  - Captured read-only on the QA account: nothing was generated, saved, published or sent.

## How to test
- `npx vitest run tests/studio-guides.vitest.test.ts`: counts, slugs, SEO limits, rendering, "Open" links, and that every `sourceFiles` path exists.
- Open `/studios` signed out and follow a guide: it must not redirect to sign-in.
- View the page source of a guide: the `canonical` link and `og:url` must be the full address ending in a slash.
