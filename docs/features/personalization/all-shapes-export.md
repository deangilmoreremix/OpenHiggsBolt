---
name: Export All Shapes and Outreach Draft
area: personalization
status: live
added: 2026-11-15
pr: deangilmoreremix/OpenHiggsBolt#182
route: Personalization modal > Preview/Export
code:
  - src/shared/personalization/exportAllAspects.ts
  - src/shared/personalization/guided/ShapeExportPanel.tsx
  - src/shared/personalization/outreachDraft.ts
---

## What it does
Exports one project in every common video shape (aspect ratio) one after another, keeping layers you edited in place. Also drafts a short outreach message built only from facts found about the business, which you edit before using; nothing is sent from here.

## Where in the app
Inside the Personalization modal, shape export panel and finder insights.

## Depends on
Related PR: #182. No paid service is called for the shape export.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
