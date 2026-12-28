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
| Exports used only by tests | 25, now 20 | 2 connected earlier; the 5 real disconnected features (`parseVtt`, `activeTranscriptIndex`, `qualityOptions`, `videoPreload`, `observeNear`) are now connected (section 8 to 10); the rest are test hooks/utilities |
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

### 8. Connected: interactive transcript (VP-062) in the Puck video player
`parseVtt` / `activeTranscriptIndex` only served the legacy renderer. Now every Puck block that has a video slot (Hero and the design heroes) has two fields:
"Clickable transcript under the video: Yes/No" and "Transcript (paste WebVTT or upload a .vtt file)" (`puck/transcriptField.jsx`: paste box, "Upload a .vtt file", a count of the lines understood).
`VideoPlayer` (`puck/components.jsx`) parses the text (or, when the owner chose Yes and pasted nothing, the subtitles file it already fetches) and renders `Transcript`
(`puck/interactiveLayer.jsx`): one button per line, the spoken line gets `aria-current` and a highlight (from `timeupdate`), click or tap seeks (and plays), ArrowUp/ArrowDown/Home/End move between
lines with one tab stop, lines are at least 44 px tall, the box scrolls on its own and is as wide as the video. Pages that never set it render byte for byte as before
(`connectedGolden.test.jsx`: 44 hashes of forms and starter pages written with the previous commit). A click on a line is also counted as a `seek` (`componentId: transcript`).
Same component in the editor preview and on `/p/[slug]` (the transcript text is in the server HTML). In the editor preview the lines cannot be clicked (Puck's editing overlay covers every block).

### 9. Connected: lazy video loading (VP-127) and quality choices (VP-068)
`videoPreload` / `observeNear` are now used by `VideoPlayer`: the first player of a page (render order, `VideoRegistry` next to `ImageScope`) keeps `preload=metadata`; every later one renders `preload=none`
(also in the server HTML) and switches to metadata when `IntersectionObserver` reports it within 300 px of the screen, or when it is played; without `IntersectionObserver` it loads at once.
Measured in Chromium (`connected-features.cjs`): a video 700 px below the screen made no request to its file, and the request fired when it came near (desktop and phone). The poster is only what the page provides
(the spec's far video has one). Limit: the first video on a page loads its metadata even if a long page pushes it far down.
Speed and Picture in Picture already had a control ("Speed menu and Picture-in-Picture button", `viewerExtras`). `qualityOptions` had none: a new "Quality choices" field takes extra renditions of the same video
(`720p | https://...`, one per line), the player shows a Quality menu (Original first) and switching keeps the position and play state. There is no adaptive streaming (no HLS levels), so a single MP4 shows no menu.

### 10. Connected: "Form and scoring" questions reach the public form (was open finding A)
Least risky way: `app/p/[slug]/page.tsx` hands the browser only `publicQualification(cfg.qualification)` (the questions: `fields` plus any `presets`, scoring rules removed; checked: the rule text is not in the page HTML).
`LeadFormBody` appends the enabled questions after the form's own boxes unless the form already asks the same key (`withQualification`); the form's own boxes are never changed. Constraint checks are the existing ones
(`validateAnswers`: required, choice must be one of the options, email, phone), the select stores the option VALUE (what the scoring rules compare against), checkbox questions render as a checkbox. The personalizer form is left alone.
The editor preview reads the same questions from the page's saved config. Existing forms without qualification config are identical (golden hashes). Browser proof: question asked on desktop and phone, answers stored and scored in the Leads tab (55 = 30 + 25).

### 11. Real bug found and fixed while connecting 10: answers to a question with punctuation in its label were silently dropped
The lead route (`server/pages.js` `FIELD_KEY`) only keeps keys of letters, digits, space, `_ . -`. The form saves answers under the upper-cased label, so "When do you want to start?" (a preset) was dropped with no error:
the timeframe answer never reached the database, so a scoring rule on it never matched (the unit test of finding 5 used the `?` key, which the real route would have rejected; the same loss existed for the older per-form
qualification option and any custom box labelled like "Company's size"). `tokenAnswers` now stores the key through `storableKey` (other characters become a space: `WHEN DO YOU WANT TO START`); labels that already fit are unchanged;
`answersByRuleKey` looks for the stored form first. Found by the browser spec (the stored lead had no timeframe). Tests: `connectedFeatures.test.jsx`, `QualificationLeads.test.tsx`.

### 12. `businessProfile.publishable`: not dead, now also enforced at publish
`publishable` is the first line of `approvedView`, which every non-test caller of `buildProposals` and `applySiteProfile` goes through (BusinessProfilePanel x3, `applySiteProfile`); `profileGate.test.js` scans the sources to keep it so,
and shows the unconfirmed quote and the third-party picture never get written. The old sweep line "used by tests only" was out of date (the scanner no longer lists it). The gap that remained: text typed or pasted onto a page was never compared with the profile.
`checkPage` (`enhance/qualityGate.js`, run by the editor's Publish and by the server's `assertPublishable`, which now passes `config.businessProfile`) raises a CRITICAL `unconfirmed-quote` when a customer quote from the
website that `publishable` does not release (not approved, or no explicit permission) appears word for word (10+ characters) on the page: the server answers 422 `PUBLISH_BLOCKED`. Pictures were already covered there
(`rejected-asset` critical, `unreviewed-rights` warning, by design the owner may use a picture and confirm it later). Tests: `profileGate.test.js`. Not browser-tested.

## Open findings (not fixed, with reason)

### A. (closed) "Form and scoring" panel questions never reached the public form: see 10 and 11.

### B. (closed) Disconnected features: transcript, lazy video, quality choices and `publishable`: see 8, 9 and 12.
`scripts/video-pages-features.mjs`: VP-062 was `existing` ("existing transcript with click-to-seek", which was true only for the legacy renderer, not for Puck pages) and VP-127 `partial`; both are now `implemented`
with the stand-in limitation text; VP-068 and VP-072 got their new evidence. Evidence: `docs/video-pages/browser-results/results-scenarios-connected-features.json` (53 checks) and the vitest files named above.
Stand-ins (same as every other spec): in-memory Supabase REST server, signed-out Clerk, owner routes answered in the browser, 6 second test clip, touch emulation in desktop Chromium. Not covered: real phones, Safari/Firefox,
production, the real database, a real signed-in editor save.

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
