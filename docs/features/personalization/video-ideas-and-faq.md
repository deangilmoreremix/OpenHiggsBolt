---
name: Video ideas, FAQs and events in the business profile
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Find business > Found on the website
code:
  - src/shared/personalization/videoIdeas.ts
  - src/shared/personalization/BusinessProfilePanel.tsx
  - services/scrapling-worker/business_extractor.py
---

## What it does
Shows questions the site answers, events it publishes, seasonal labels on offers, and video ideas that name the facts behind them (promotion, showcase, service intro, per-branch, event, customer story, booking). Ideas are suggestions and appear only when the evidence exists.

## Where in the app
Personalization window > Find business > Found on the website.

## Depends on
A saved or discovered business profile. No new service and no AI credits.

## How to test
Run a Deep profile on a site with FAQ markup and an offer: the panel lists them with source links and a matching idea.
