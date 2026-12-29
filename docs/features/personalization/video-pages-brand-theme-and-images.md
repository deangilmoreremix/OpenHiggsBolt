---
name: Video Pages brand colours, fonts and reusable pictures
area: personalization
status: beta
added: 2026-12-23
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > Create from website > Review, then the page editor (Business profile panel)
code:
  - src/lib/landingPages/enhance/brand.js
  - src/lib/landingPages/enhance/brandFonts.js
  - src/lib/landingPages/enhance/profileImages.js
  - src/lib/landingPages/enhance/brandKits.js
  - src/lib/landingPages/enhance/applySiteProfile.js
  - src/lib/landingPages/enhance/approvedView.js
  - src/apps/video-pages/AssetChecks.tsx
  - src/apps/video-pages/PageEditor.tsx
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/assetIntel.js
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - src/apps/video-pages/SavedProfileBridge.tsx
  - src/lib/landingPages/__tests__/brandThemeImages.test.js
  - src/lib/landingPages/__tests__/brandApply.test.js
  - scripts/e2e-video-pages/features-brand.cjs
---

## What it does
A page made from an approved business profile gets the business's colour, fonts and pictures without extra steps. The accent colour is the first site colour that is readable on the page (4.5:1, because it is also used as text); if none is, the main colour is darkened (or lightened on a dark page) just enough, and the review says so. Fonts are mapped to the self-hosted licensed fonts and loaded through the browser's FontFace loader, with the stack's system fallback if one is not ready. Approved, rights-cleared pictures are kept in the page's brand kit as a reusable set, so another page for the same business offers them in every picture field.

Task 02 additions: a second site colour becomes the page's secondary colour (small label tint, tick marks, footer rule); a page text colour that does not read on the background is repaired; the Hero and the first text-and-picture (About) section get the best approved, rights-cleared pictures (a picture the site marks as its main one ranks first); a design's own stock sample logo is replaced by the business name when no logo was approved; labels on accent-coloured bands and call-outs use the readable label colour. Apply brand colours and fonts uses only what was approved and never overwrites a colour or font you changed by hand since (it asks first; the page remembers what the brand last wrote in `config.brandKit.applied`). The editor also has "Use a different saved business": search your saved businesses, review one (no website is read), approve it, then choose what to apply; text typed by hand is kept.

## Where in the app
Review screen: "Brand colours for the page" switches (a switched-off colour is never used) and the font mapping line. Editor: pictures from the set appear under "Choose from my library"; saving the page's kit under "Saved sections and templates" stores the set with the owner's kits.

## Depends on
No new storage or service: the brand kit already saved with the page (`config.brandKit`) and the owner's kits in this browser. Nothing unapproved, rejected or without rights is stored or offered. Site fonts are never loaded from the site.

## How to test
`npx vitest run src/lib/landingPages/__tests__/brandThemeImages.test.js src/lib/landingPages/__tests__/brandApply.test.js`. Browser: `SPECS=brand bash scripts/e2e-video-pages/run.sh` (Chromium against stand-in worker and Supabase; not production). The in-editor business switch is covered by a component test only.
