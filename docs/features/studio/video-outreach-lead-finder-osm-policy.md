---
name: Video Outreach - Lead Finder follows the OpenStreetMap services' usage policies (Overpass, Nominatim, attribution)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt
route: Lead Finder (Personalization Modal and the guided Find a business step; the Outreach map background uses the same geocoder)
code:
  - src/server/businessDiscovery/overpassProvider.ts
  - src/server/businessDiscovery/nominatimClient.ts
  - src/server/businessDiscovery/nominatimRateGate.ts
  - src/server/businessDiscovery/startGate.ts
  - src/server/businessDiscovery/osmPolicy.ts
  - src/server/businessDiscovery/nominatimProvider.ts
  - src/server/businessDiscovery/nominatimSearchProvider.ts
  - app/api/personalization/find-businesses/route.ts
  - app/api/outreach/site-shot/route.ts
  - src/shared/personalization/OsmAttribution.tsx
  - src/shared/personalization/leadInsights.ts
  - src/server/businessDiscovery/__tests__/zz-osm-usage-policy.test.ts
  - netlify/functions/_personalization/tests/osmSharedGeocoder.vitest.test.ts
  - src/shared/personalization/__tests__/osmAttribution.test.tsx
---

## What it does
The Lead Finder gets its businesses from two free public services run by volunteers: the Overpass API (map data) and Nominatim (place lookup). It now uses them the way their usage policies ask, and says where the data comes from.

- **Overpass**: one endpoint at a time, in a fixed order (overpass-api.de, overpass.kumi.systems, lz4.overpass-api.de), the next one only when the previous failed, timed out or answered 429/503. No five-way parallel burst and no retry loop on one endpoint. maps.mail.ru (a third party, not an OSM Foundation instance) and z.overpass-api.de (a second name for the same cluster as lz4) were dropped. A `Retry-After` closes that endpoint until it passes. Request starts are at least 1 second apart (one shared gate), answers are cached in memory by normalised query (100 entries, 10 minutes), every request has a 6 second timeout inside a 9 second stage budget, the result cap is the named constant `OVERPASS_RESULT_LIMIT` (50, unchanged), results are de-duplicated by OSM object and by name and place, and requests carry an app User-Agent.
- **Nominatim**: ONE client (`nominatimClient.ts`) now serves the Lead Finder geocoder, the Lead Finder business-list search and the Outreach site-shot map background (it had its own second client with its own timer). One gate keeps request starts at least 1.1 seconds apart, answers are cached (300 entries, 6 hours), a 429/503 `Retry-After` stops every caller from sending anything until it passes, one lookup per user action (no autocomplete, no bulk), and the User-Agent names the app only (no person, email or account detail).
- **Attribution**: "© OpenStreetMap contributors (ODbL)" with a link to openstreetmap.org/copyright is shown under the results list (Personalization Modal and the guided step), carried in the find-businesses answer (`attribution`), and added to the CSV export as one separate single-cell row after a blank line (only when the export has OpenStreetMap businesses; the header, columns and rows are unchanged, and the default `leadsToCsv` output is identical to before). The footer also says the details are open map data and are not verified. Nothing in the finder claims a business is verified.
- **When the services are busy**: if the services asked us to slow down, the search answers 502 with code `OSM_RATE_LIMITED`, a plain message with the wait ("rate-limited right now ... try again in about N seconds, or enter a business website manually") and `retryAfterSeconds`; the located place is kept (`partial.geocode`). Businesses already on screen are never wiped by a failed follow-up, and pressing Search again retries. Nothing polls or searches on its own.

## Where in the app
Lead Finder search in the Personalization Modal and the guided Find a business step; the Outreach map background (site-shot) shares the geocoder.

## Depends on
Nothing new: no dependency, paid API, table or migration. The caches and the rate-limit memory are per server instance (in memory), so on a serverless host each warm instance has its own; the public services' limits are per client IP, so a busy deployment can still be limited (the failure message covers it).

## How to test
`npx vitest run src/server/businessDiscovery src/server/__tests__ src/shared/personalization/__tests__/osmAttribution.test.tsx src/shared/personalization/__tests__/leadInsights.test.ts`. These are mocked-service tests (fetch is stubbed; the real services are not called). The Netlify copy under `netlify/functions/_personalization` is mirrored and its site-shot / shared-geocoder tests run with a config that includes that folder.

## Review follow-ups
Cached find-businesses answers carry `attribution` too; a rate limit with no wait (Retry-After 0) is still a 502 upstream failure; a back-off learned while queued at a gate is rechecked before sending (Nominatim and Overpass) and the longest Overpass back-off is kept; the Nominatim lookup deadline includes gate queueing; a search refused locally by the shared back-off does not trip the search circuit and the longest wait of any failed query is reported; Overpass reading the body stays inside the request timeout and stage budget, rejects runtime-error remarks even with partial elements and treats a 200 without `elements` as a failed endpoint; the contact importer (`buildContacts`) skips the OpenStreetMap credit row of an exported lead CSV.

A later round: only the exact credit row (a row whose one non-empty cell is the credit) is skipped on import, with the reason `attribution note`; a server Retry-After is obeyed up to a 24 hour ceiling (was 5 minutes); the reported wait is the REMAINING shared back-off, and for Overpass the soonest any endpoint is eligible again (Retry-After deadlines and circuit cooldowns), kept whatever the last error was.
