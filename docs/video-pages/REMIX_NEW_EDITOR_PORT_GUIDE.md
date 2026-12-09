# Porting the Video Pages enhancements to remix-new-editor

Do not apply until the owner approves. Nothing here has been deployed. Source branch: `ccr-1c391769-xzdge2` in OpenHiggsBolt (baseline `2f01e1197`; the canonical commit is the branch tip at hand-off — run `git log -1`).

## 1. Order
1. Copy `src/lib/landingPages/enhance/` (pure logic, no dependencies beyond existing `templates.js`, `csv.js`, `ids.js`, `sampleContent.js`, `siteIcons.js`, `puck/fontChoices.js`). Export `cell` from `csv.js`.
2. Merge `templates.js` (`sanitizeConfig` now spreads `sanitizeExtras`) and `puck/*` (new `interactiveLayer.jsx`, `visibility.jsx`, `salesBlocks.jsx`, `leadMeta.js`; edits to `components.jsx`, `slotFields.js`, `viewerScope.jsx`, `config.jsx`, `formOptions.jsx`, `context.js`, `designCss.js`) and `src/styles/landing-pages/puck-enhance.css`.
3. Copy the UI under `src/apps/video-pages/` and merge `PageEditor.tsx`, `LandingPagePickerModal.tsx`, `ContactsTab.tsx`, `LeadsTab.tsx`, `AnalyticsTab.tsx`; merge `app/p/[slug]/PublicPage.tsx` and one line in `src/lib/landingPages/api.js` (`submitPageLead` forwards `submissionId`, `attribution`).
4. Tests, then docs. In remix-new-editor, follow its CLAUDE.md: PR against `develop`, run lint and build, update `src/data/askKb/<route>.json` and run `npm run docs:studios`.

## 2. API contracts used
- `POST /api/personalization/discover-assets` `{ websiteUrl }` then `GET .../status?jobId=` (existing). The profile normalizer accepts camelCase and snake_case shapes. remix-new-editor must expose the same routes (or the picker's "Create from website" stays hidden/failing with a friendly message).
- Lead submit gains optional `submissionId` (24 hex) and `attribution` in the body; the existing route ignores unknown fields.

## 3. Database (not written yet — deferred server wiring)
Needed before the `partial` items work end to end: `landing_page_slugs`, `landing_page_drafts`, `landing_page_versions`, `landing_page_interactions` (+ report RPC), `landing_page_leads.submission_id`, `.attribution`. All must be additive and reversible; none exist in this branch.

## 4. Dependencies
None added. Uses existing `qrcode`, `@puckeditor/core`, `@clerk/nextjs`, `lucide-react`.

## 5. Tests
`npx vitest run src/apps/video-pages src/lib/landingPages` (1846+ tests here). Browser: `bash scripts/e2e-video-pages/run.sh`.

## 6. Docs
`scripts/video-pages-features.mjs` (matrix source), `docs/video-pages/*`, `docs/marketing/video-pages/*`, `docs/features/studio/video-pages.md`.

## 7. Deployment / rollback
Ship behind no flag; every new key is additive and old pages render unchanged. Roll back by reverting the merge; stored `publish`/`imports`/`qualification` keys are ignored by older code.

## 8. Changed files (vs baseline, excluding docs)
- M `app/p/[slug]/PublicPage.tsx`
- M `package.json`
- M `scripts/e2e-video-pages/public.cjs`
- M `src/apps/video-pages/AnalyticsTab.tsx`
- A `src/apps/video-pages/BusinessProfilePanel.tsx`
- A `src/apps/video-pages/BusinessProfileReview.tsx`
- A `src/apps/video-pages/CampaignPanel.tsx`
- M `src/apps/video-pages/ContactsTab.tsx`
- A `src/apps/video-pages/InsightsPanel.tsx`
- A `src/apps/video-pages/LibraryPanel.tsx`
- A `src/apps/video-pages/MyTemplates.tsx`
- A `src/apps/video-pages/__tests__/LibraryPanel.test.tsx`
- A `src/lib/landingPages/enhance/library.js`
- A `src/lib/landingPages/__tests__/enhanceLibrary.test.js`
- A `src/lib/landingPages/__tests__/proposalAcceptance.test.jsx`
- A `scripts/e2e-video-pages/library.cjs`, `harness-library.tsx`
- M `src/apps/video-pages/LandingPagePickerModal.tsx` (adds `useUser` from `@clerk/nextjs` for the "My templates" tab: the port needs Clerk in tests, see its `vi.mock('@clerk/nextjs')`)
- M `src/apps/video-pages/LeadsTab.tsx`
- M `src/apps/video-pages/PageEditor.tsx`
- A `src/apps/video-pages/PublishPanel.tsx`
- A `src/apps/video-pages/QualificationPanel.tsx`
- A `src/apps/video-pages/QualityPanel.tsx`
- A `src/apps/video-pages/VersionHistory.tsx`
- A `src/apps/video-pages/__tests__/CampaignPanel.test.tsx`
- A `src/apps/video-pages/__tests__/InsightsPanel.test.tsx`
- A `src/apps/video-pages/__tests__/QualificationLeads.test.tsx`
- A `src/apps/video-pages/__tests__/autosaveVersions.test.tsx`
- A `src/apps/video-pages/__tests__/businessProfile.test.tsx`
- A `src/apps/video-pages/__tests__/qualityPublish.test.tsx`
- A `src/apps/video-pages/useAutosave.ts`
- A `src/apps/video-pages/useBusinessDiscovery.ts`
- A `src/lib/landingPages/__tests__/enhanceAnalytics.test.js`
- A `src/lib/landingPages/__tests__/enhanceCampaign.test.js`
- A `src/lib/landingPages/__tests__/enhanceFormsSales.test.js`
- A `src/lib/landingPages/__tests__/enhanceInteractive.test.js`
- A `src/lib/landingPages/__tests__/enhanceProfile.test.js`
- A `src/lib/landingPages/__tests__/enhancePublishing.test.js`
- A `src/lib/landingPages/__tests__/enhanceQuality.test.js`
- A `src/lib/landingPages/__tests__/enhanceVariants.test.js`
- A `src/lib/landingPages/__tests__/videoPagesRender.test.jsx`
- M `src/lib/landingPages/api.js`
- M `src/lib/landingPages/csv.js`
- A `src/lib/landingPages/enhance/analyticsModel.js`
- A `src/lib/landingPages/enhance/brand.js`
- A `src/lib/landingPages/enhance/businessProfile.js`
- A `src/lib/landingPages/enhance/campaign.js`
- A `src/lib/landingPages/enhance/configExtras.js`
- A `src/lib/landingPages/enhance/drafts.js`
- A `src/lib/landingPages/enhance/formRules.js`
- A `src/lib/landingPages/enhance/interactive.js`
- A `src/lib/landingPages/enhance/performance.js`
- A `src/lib/landingPages/enhance/profilePatch.js`
- A `src/lib/landingPages/enhance/publishing.js`
- A `src/lib/landingPages/enhance/qualityGate.js`
- A `src/lib/landingPages/enhance/sales.js`
- A `src/lib/landingPages/enhance/variants.js`
- M `src/lib/landingPages/puck/components.jsx`
- M `src/lib/landingPages/puck/config.jsx`
- M `src/lib/landingPages/puck/context.js`
- M `src/lib/landingPages/puck/designCss.js`
- M `src/lib/landingPages/puck/formOptions.jsx`
- A `src/lib/landingPages/puck/interactiveLayer.jsx`
- A `src/lib/landingPages/puck/leadMeta.js`
- A `src/lib/landingPages/puck/salesBlocks.jsx`
- M `src/lib/landingPages/puck/slotFields.js`
- M `src/lib/landingPages/puck/viewerScope.jsx`
- A `src/lib/landingPages/puck/visibility.jsx`
- M `src/lib/landingPages/templates.js`
- A `src/styles/landing-pages/puck-enhance.css`
