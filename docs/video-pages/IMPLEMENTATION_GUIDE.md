# Video Pages enhancements — implementation guide

Branch `ccr-1c391769-xzdge2`. Status of every item: [FEATURE_MATRIX.md](FEATURE_MATRIX.md) (generated from `scripts/video-pages-features.mjs`).

## Shape of the work
- **Pure logic** lives in `src/lib/landingPages/enhance/` (no React, no network, fully unit-tested): `businessProfile`, `profilePatch`, `brand`, `qualityGate`, `publishing`, `variants`, `interactive`, `formRules`, `sales`, `analyticsModel`, `campaign`, `performance`, `drafts`, `configExtras`.
- **UI** is mounted inside the existing editor and its four tabs; no second app, no new tabs.
  - Picker: "Create from website" (`LandingPagePickerModal.tsx`).
  - Design tab: Business profile, Quality check, Publish settings, Version history, draft-recovery banner (`PageEditor.tsx`).
  - Personal links tab: campaign preparation (`CampaignPanel.tsx`).
  - Leads tab: qualification editor, score and source columns (`QualificationPanel.tsx`, `LeadsTab.tsx`).
  - Analytics tab: funnel, recommendations, detail reports (`InsightsPanel.tsx`).
- **Page rendering** (Puck components): `puck/interactiveLayer.jsx`, `puck/visibility.jsx`, `puck/salesBlocks.jsx`, `puck/leadMeta.js`, plus edits to `puck/components.jsx`.
- **Config**: additive keys accepted by `sanitizeConfig` through `enhance/configExtras.js`: `imports`, `publish`, `experiments`, `packages`, `calculator`, `afterSubmit`, `qualification`, `brandKit`, `interactive`. Unknown keys are still dropped.

## What is deliberately not done yet (server wiring, deferred by the owner)
- Enforcing publish rules at the public route (slug, schedule, expiry, visibility, noindex for personal links).
- Server-side quality gate on publish; server drafts and versions; slug claims.
- Lead de-duplication and attribution storage (the page already sends `submissionId` and `attribution`).
- Interaction-event collection (`onInteraction` has no receiver), A/B arm assignment.
- Per-contact variants applied at render time.
- Reversible Supabase migrations for the above (none written, none applied).

## Rules kept
- Puck remains the editor; saved pages, templates, published links and studio hand-offs are untouched. 77 templates have zero critical quality issues.
- No AI credits are used by any new feature.
- No second discovery backend: discovery reuses `/api/personalization/discover-assets`. The newer discovery service code on `origin/scrapling-upgrade` is not merged here.
- `apps/video-outreach` is a separate, independently maintained copy of the landing-page library and was not modified.
