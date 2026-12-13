---
name: Batch spoken lines from each business's own facts
area: personalization
status: beta
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#373
route: Personalization window > options > Batch spoken lines
code:
  - src/shared/personalization/localAI/batch/clientRecords.ts
  - src/shared/personalization/guided/BatchSpeechPanel.tsx
---

## What it does
Each saved business becomes one record for the existing batch speech queue, carrying its own saved website facts: product, service, offer, location and call to action. The panel offers ready-made lines (Introduction, Product, Service, Offer, Call to action), each showing how many businesses can speak it ("Offer · 3 of 12"). A line no business can fill is left out, so choosing one never starts a batch that fails on every record. A business missing a value the chosen line uses fails with a plain message and the others still speak.

Speech is made by the free local voice in the browser, one business at a time, and only while the page stays open.

## Depends on
The existing batch queue, local voice and saved business profiles. No AI credits.

Status: built and unit-tested, not live-verified.
