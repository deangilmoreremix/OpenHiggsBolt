---
name: Finder Profile Enrichment
area: personalization
status: live
added: 2026-11-14
pr: deangilmoreremix/OpenHiggsBolt#176
route: Personalization modal > selected business / client profile
code:
  - src/shared/personalization/businessEnrichmentToClient.ts
  - src/shared/personalization/businessContentFromResearch.ts
  - src/shared/personalization/SocialIcons.tsx
  - src/shared/personalization/clientProfile.ts
---

## What it does
Found social profiles show as clickable brand icons with a remove button per icon, and contacts found on the business's own website fill empty client-profile fields with their source shown and a remove option.

## Where in the app
Inside the Personalization modal, selected business panel and client profile.

## Depends on
Related PR: #176.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
