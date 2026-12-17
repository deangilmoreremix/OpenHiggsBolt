---
name: Business intelligence tools
area: studio
status: beta
added: 2026-12-17
pr: deangilmoreremix/OpenHiggsBolt#local
route: Lead Finder / Personalizer, Business overview, Campaign wizard, Video Outreach, SmartAgentSDR
code:
  - src/components/bizintel/discovery/DiscoveryIntelPanel.tsx
  - src/components/bizintel/discovery/ServiceAreaMap.tsx
  - src/components/bizintel/audit/SiteAuditPanel.tsx
  - src/components/bizintel/reputation/ReputationPanel.tsx
  - src/components/bizintel/content/ContentPlanPanel.tsx
  - src/components/bizintel/content/PublicIntelPanel.tsx
  - src/components/bizintel/visual/VisualAssetTools.tsx
  - src/components/emailMarketing/EmailKitPanel.tsx
  - src/components/freeAI/FreeAiPanel.tsx
  - src/apps/video-outreach/OutreachToolsBar.tsx
  - src/apps/agentsdr/AgentToolsDock.tsx
  - app/api/bizintel/site-audit/route.ts
  - app/api/bizintel/public-intel/route.ts
---

## What it does
Adds research and preparation tools inside studios that already exist. No new studio or menu entry.
- **Lead Finder / Personalizer:** Show competitor map and market stats (Leaflet map, density, nearest-neighbour distance, saturation score, each figure tagged Found or Estimate; Markdown, CSV, SVG and PNG downloads); Build profile (.md) from the website and public registries (Wikidata, GLEIF, SEC EDGAR, covered companies only); Audit a prospect's site (SEO checklist, speed plan labelled not measured, accessibility plan, desktop and mobile annotated screenshots, keyword and topic suggestions that are not search volumes, conversion ideas that are not proven causes; export Markdown, CSV or Print / PDF).
- **Business overview:** customer reputation and sentiment (indicative), evidence quotes, pasted or .csv reviews kept in the browser, nine outputs, testimonials only with permission to quote.
- **Campaign wizard:** Content plan (suggestions) with 30, 60 and 90-day plans, promo calendars, seasonal campaigns and post, caption and blog ideas, plus a competitor and social report from public sources.
- **Video Outreach and SmartAgentSDR:** Email kit (nine branded templates, domain health, contact data quality) and Free AI (on this device).

## Where in the app
Lead Finder and the Personalizer's Find a business step; Business overview in the Personalization window; the campaign page in Brand Studio; above the Video Outreach frame; the Email kit and Free AI button on SmartAgentSDR.

## Depends on
- `/api/bizintel/site-audit` and `/api/bizintel/public-intel` need sign-in, respect robots.txt and are rate limited. `/api/bizintel/discovery/registry`, `/discovery/article` and `/domain-check` back the other panels.
- `BIZINTEL_CONTACT_EMAIL` must be set for SEC EDGAR lookups; without it that source is skipped.
- Free AI downloads a small model in the browser only after consent; drafts need review and a rule fallback is used when no model is available.
- Nothing is sent from our servers; Domain health reports readiness (SPF, DKIM, DMARC, MX, certificate, RDAP), not inbox placement.

## Known gaps
- The article and feed reader exists as an endpoint with no button found in the interface.
- The brand palette, image check, marketing graphic and business video tools (`VisualAssetTools`) are mounted as a collapsed section, "Brand colours, image check, graphics and business videos", below the export panel of the Social Publishing thumbnail designer (`components/social-publishing/thumbnail/designer/ThumbnailDesigner.tsx`). No studio guide describes that section yet, because the designer is not tied to one guide file. In this repo the graphics use the Canvas renderer (Konva is not installed) and the video report is off until `mediainfo.js` is added at the root.

## How to test
Run a Lead Finder search with several results and open the map panel; open Audit a prospect's site while signed in; paste reviews in Business overview; open Content plan (suggestions) on a campaign; open Email kit and Free AI in Video Outreach and SmartAgentSDR. Unit tests sit beside each module under `src/lib/bizintel` and `src/lib/emailMarketing`.
