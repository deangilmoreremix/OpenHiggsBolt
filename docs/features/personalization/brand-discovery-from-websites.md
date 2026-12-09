---
name: Brand discovery from business websites (images, colours, page text)
area: personalization
status: live
added: 2026-11-04
pr: deangilmoreremix/OpenHiggsBolt#144
route: Personalize a video > Step 1 Find your business > Find My Brand; Step 3 Personalize > Brand colors
code:
  - src/server/pageSignals.ts
  - src/lib/siteRequestHeaders.ts
  - src/server/discoverAssets.ts
  - src/server/crawleeProvider.ts
  - src/server/fastDiscovery.ts
  - src/server/businessDiscovery/researchProvider.ts
  - src/server/demoDiscovery.ts
  - src/server/discoveryBeamClient.ts
  - services/scrapling-worker/
  - netlify/functions/personalization-browser-discovery.js
  - src/shared/personalization/researchHelpers.ts
  - src/shared/personalization/guided/StepPersonalize.tsx
---

## What it does
"Find My Brand" reads a business's website and brings back its logo, photos, brand colours and homepage text. It also finds images on
sites built with Wix, Squarespace, Shopify or Next.js, which keep their images in page data rather than `<img>` tags. Photos are sorted
by their caption, nearby heading and section, and photos that share one gallery or product grid share a category. The site's colours
theme the preview automatically while the colours are still the defaults. In Step 3 they also appear as swatches: pick Primary, Accent
or Text, then click a colour. The homepage text pre-fills an empty brand description and gives the AI assistant real wording to use.
Pages that are empty app shells go to the browser step.

## Where in the app
Personalize a video > Step 1 (Find your business) > Find My Brand. The swatches are in Step 3 (Personalize) > Brand colors >
"From the website".

## Depends on
- Research route: `/api/personalization/research-business` (signed in), which returns `brandColors` and `pageMarkdown`.
- Anonymous demo: `/api/demo/discover`, which returns primary/accent colours and caches them in `personalization_demo_discovery_cache`.
- Asset discovery: `/api/personalization/discover-assets`, which runs the Netlify worker `personalization-browser-discovery`.
- Deep discovery and Complete Business Profile (any depth other than `quick`) go to the Scrapling worker on Beam when `BEAM_DISCOVERY_URL` and
  `BEAM_DISCOVERY_SECRET` are set on the server (Netlify). Without them, or if Beam is unavailable, the existing worker is used. Quick discovery
  never calls Beam. The URL and secret stay server-side. Details: `docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md`.
- `ENABLE_BROWSER_DISCOVERY=true` (Netlify, deploy-preview and production) lets JS-only sites go to the browser step.
- Every website request sends the honest crawler agent from `src/lib/siteRequestHeaders.ts`. Nothing tries to get past bot protection.
- No paid services.

## How to test
`npx vitest run tests/page-signals.vitest.test.ts tests/fast-discovery-js-shell.vitest.test.ts tests/site-request-headers.vitest.test.ts src/server/businessDiscovery/__tests__/researchProviderBrandColors.test.ts src/shared/personalization/guided/__tests__/sitePaletteSwatches.test.tsx`.
Manual: run Find My Brand on a WordPress or Shopify site (for example sightglasscoffee.com). The preview takes the site's colours,
and Step 3 shows the website swatches. Signed in, a JS-only site (for example joesplumbing.com) should still return images through the
browser step.
