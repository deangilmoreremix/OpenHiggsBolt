---
name: Deep Discovery and Complete Business Profile
area: personalization
status: beta
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#318
route: Personalization > Advanced > Client > Website > Quick / Deep / Complete profile
code:
  - src/shared/personalization/PersonalizationModal.tsx
  - src/shared/personalization/DemoPersonalizeProvider.tsx
  - src/shared/personalization/beamProfileContent.ts
  - src/server/discoveryBeamClient.ts
  - src/server/discoveryBeamPoll.ts
  - app/api/personalization/discover-assets/status/route.ts
  - services/scrapling-worker/crawler.py
  - services/scrapling-worker/business_extractor.py
---

## What it does
Signed-in users can choose Quick (the existing engine, default), Deep (more pages) or Complete profile (deep plus business
facts) before Find Business Assets. Deep and Complete run on the Scrapling worker. Phone, email, socials, address, category and
a description fill the client form only where the user has not typed. Offers and calls to action are found but not auto-filled.
Discovery uses no AI credits; hosting is separate. Anonymous visitors keep the restricted demo and never see the selector.

## Where in the app
Advanced editing > Client > Website, above Find Business Assets. Cancel appears while a deep run is going.

## Depends on
`BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET` (server only). Without them, Deep falls back to the existing worker.

## How to test
`npx vitest run tests/beam-result-normalizer.vitest.test.ts src/shared/personalization/__tests__/beamProfileContent.test.ts`;
`cd services/scrapling-worker && python -m pytest tests`. Live Beam run: not yet verified.
