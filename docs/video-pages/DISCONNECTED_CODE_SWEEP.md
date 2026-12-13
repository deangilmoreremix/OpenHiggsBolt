# Video Pages disconnected-code sweep

Tool: `node scripts/find-disconnected.mjs` (add `--json` for machine output). It is a static, regex-based scan (about 9 seconds). A guard test,
`src/lib/landingPages/__tests__/findDisconnected.test.js`, fails if any of the hard categories below becomes non-empty again.

Scanned: `src/apps/video-pages`, `src/lib/landingPages` (including `enhance/`, `optin/`, `server/`), `app/api/landing-pages`, `app/p`.
Callers are searched in `src`, `app`, `components`, `lib`, `hooks`, `scripts`, `netlify` and `middleware.js`. Test files, `tests/`,
`scripts/e2e-video-pages/` and `harness-*.tsx` do not count as callers.

It is a heuristic: names are matched as words, so it can miss an unused export that shares a name with a used one, and it cannot see
dynamic access (`obj[name]`). Every finding was therefore read and triaged by hand.

## Result summary (final run)

| Check | Findings | After triage |
|---|---|---|
| Exports never imported anywhere | 55 | 1 deleted earlier (`setPagePublished`), the rest kept with a reason (below) |
| Exports used only by tests | 25 | 2 connected, 5 are real disconnected features inside files another agent owns (reported), rest are test hooks/utilities |
| Files nothing imports | 0 | none |
| React components never rendered | 0 | none |
| Hooks never called | 0 | none |
| API routes with no caller | 0 (was 1) | `frame-policy` was a false positive (called by `middleware.js` through `lib/pageCsp.js`; the scanner now sees `${origin}/api/...` templates) |
| `/api/landing-pages/...` calls to routes that do not exist | 0 | none |
| Config keys written by `sanitizeConfig` that nothing reads | 5 | kept: legacy-template keys, round-trip only |
| Config keys read only in the editor / server (not on the public page) | 12 | by design, listed below |
| Buttons without a handler (`onClick`, `type=submit`, `href="#"`, empty arrow) | 0 | none |
| `export` keyword only (used inside the file, never imported) | 205 | informational, not touched |

## Real findings and what was done

### 1. Connected: deleting a saved version had a route but no button
`DELETE /api/landing-pages/[id]/versions/[versionId]` was only reachable from `deleteVersionRemote` in `api.js`, which no UI called.
Now: `useVersions.ts` returns `remove(version)` (server delete then refresh, or a device-only drop; never throws, returns a boolean),
`draftSync.ts` wires `deleteVersionRemote`, `VersionHistory.tsx` has a Delete button with a "Yes, delete / Cancel" confirm (existing `ui.danger` style),
`PageEditor.tsx` passes it and shows "Could not delete that version. Try again." on failure.
Tests: `src/apps/video-pages/__tests__/autosaveVersions.test.tsx`.

### 2. Connected: `compareDiagnostics` (quality panel) was only in tests
`QualityPanel.tsx` now keeps the previous measurement and shows "Changes since the last measurement" (`data-testid=diagnostics-changes`),
listing only measured values that moved. Test: `assetChecks.test.tsx`.

### 3. Deleted: `setPagePublished` in `api.js`
Unused export, replaced long ago by `updatePage({ published })`. The only mention left is as a forbidden pattern string in `tests/outreach`.

### 4. Real bug found by the acceptance run and fixed: made-up `?c=` contact ids were stored
The visit/lead SQL functions only check the id format, so `?c=anyIdOfTheRightShape` recorded events and "personal link" leads under a contact that
does not exist (phantom unique people, wrong lead attribution). New `server/knownContact.js` (`knownContactId`, cached 5 min found / 1 min missing,
fail-open when the lookup errors so tracking never breaks) is used by `recordEvent` and `submitLead` in `server/pages.js` and by `recordInteractions`
in `server/interactions.js`. Tests: `serverPages.test.js`, `interactionsServer.test.js`. Browser proof: scenarios-b-isolation, check
"a visit with a made-up contact id is not recorded under that id".

### 5. Real bug found and fixed: lead scoring never matched the answers the public form stores
`LeadsTab` scored with `answers[rule.key]`, but the public form saves answers under the label token (`NAME`, `WHEN DO YOU WANT TO START?`),
so any rule on a box key (`name`, `timeframe`) scored 0 for every lead ("No scoring rule matched"). Found by scenarios D (a 55-point lead scored 0).
Fix: `answersByRuleKey` in `LeadsTab.tsx` aliases each rule key to its answer (label token of the preset/panel field, or the upper-cased key); used by the
table and the CSV. Test: `QualificationLeads.test.tsx`. Browser proof: scenarios-de-leads-analytics ("scoring rules score each lead").

### 6. Real bug found and fixed: "Button clicks" in the Analytics totals missed ordinary button clicks
Only the video button called `recordPageEvent('cta_click')`; clicks on the page's own buttons went to the per-button interaction data only, so the
"Button clicks" card and the funnel total in `pageStats` stayed at 0 although the per-button table showed clicks. `app/p/[slug]/PublicPage.tsx` now records
one `cta_click` page event for a click on `a.pk-btn` (video buttons excluded, they already count). Browser proof: scenarios-de-leads-analytics
("the page totals counted the same visits ... button clicks 2" and "dashboard shows button clicks 2").

### 7. Real bug found and fixed: the editor crashed on pages saved without Puck data
A page with an empty config or an old shape (no `config.puck`) opened to "Something went wrong" (`Cannot read properties of undefined (reading 'content')` in Puck)
while the public page rendered it (the public route completes the config). `PageEditor.tsx` now starts from `startingPuck(config)` (saved data, else the same complete
starter content the public page uses). Test: `startingPuck.test.ts`. Browser proof: scenarios-i-compat ("editor: Old shape no puck / Old empty config opens").

## Open findings (not fixed, with reason)

### A. "Form and scoring" panel questions never reach the public form
`QualificationPanel` writes `config.qualification.fields` / `presets` ("Choose the questions on your form"). The public form reads its boxes from the Puck form
component props (`fields`, `formFields`, `formOptions.qualification`), so only `qualification.rules` (scoring, shown in the Leads tab) is consumed.
Connecting the questions needs a product decision (which Puck form receives them, answer value = option value or label) and touches `src/lib/landingPages/puck/**`,
which another agent is editing. Scoring was made to work with the answers the form really stores (finding 5). Needs an owner decision.

### B. Real disconnected features that live in files I must not edit (reported to the other agent)
- `parseVtt`, `activeTranscriptIndex` (`enhance/interactive.js`): transcript with highlighted line (VP-062) is implemented only for the legacy renderer; no Puck block reads it.
- `qualityOptions` (`enhance/interactive.js`): quality selector options; no player UI.
- `videoPreload`, `observeNear` (`enhance/performance.js`): lazy video loading (VP-127) is tested but not wired into the Puck Hero/video component.
- `publishable` (`enhance/businessProfile.js`): used by tests only.
`scripts/video-pages-features.mjs` status values were not changed; the evidence above is the report.

### C. Kept on purpose (not dead)
- `templates.js` legacy renderer helpers (`applyTemplate`, `parseTranscript`, `formatTranscript`, `moveItem`, `formatDuration`, `tokensUsed`, `blend`) and `siteIcons.icon`: mirror of the
  legacy `apps/video-outreach` studio and referenced by evidence entries (VP-062). Deleting them would break that mirror.
- `optin/*` (`leadClient`, `listBuilder`, `addonOverlay`, `pointerDesigns`): vendored from the timeline/personalization editor and only partly used here.
- `server/leadDelivery/logic.ts` e-mail and ESP functions (`espRequests`, `encryptSecret`, `buildLeadEmail`, `savedEsp`, `leadConfigFor`, ...): not connected by design. The Leads tab says
  "E-mail notifications and Kit / MailerLite list delivery are available for pages managed in the timeline editor app; here webhooks are supported." Real e-mail/ESP delivery is not testable here.
- Test-only utilities: `clearDiscoveryCache`, `clearBatches`, `clearKnownContactCache`, `_clearMeasureCache`, `resetSlugColumnState`, `WORKER_FACT_LISTS`, `SUBMISSION_ID_RE`, `isDuplicateSubmission`,
  `visitorSummary`, `watchedIntervals`, `categorizeAll`, `availableMedia`, `publicVariant`, `deviceFor`, `safeLeadKind`, `emailOf`, `applyDraft`, `restoreVersion`, `defaultFormSettings`.
- `explainMatch`: the template picker repeats its logic inline; a possible tidy-up, not a defect.

### D. Config keys
Never read anywhere: `badge`, `overlay`, `likes`, `transcript`, `countdown` (legacy-template keys, kept so older pages round-trip; scenarios-i-compat opens a page carrying all of them).
Read only by the editor/server, by design: `sender`, `sections`, `testimonial`, `ctas`, `consent`, `autoplay` (quality gate / profile / audit), `qualification` (scoring in the Leads tab),
`brandKit`. Page-level `packages`, `calculator`, `afterSubmit`, `interactive` have no writer or reader except the template-keeps list in `enhance/library.js`
(the Puck blocks carry their own props): reserved, harmless.

### E. False positives
`frame-policy` route (middleware), `inferTone` (used by `suggestTone` for the tone field; the older BROWSER_TEST_REPORT note is out of date), `explainMatch` (above).
