# Video Outreach integration tracker

Statuses: NOT STARTED, INVESTIGATING, IMPLEMENTED, UNIT VERIFIED, BROWSER VERIFIED, PRODUCTION VERIFIED, BLOCKED.
"BROWSER VERIFIED" here means real Chromium against the **built studio bundle in the iframe harness with a stand-in host/network**
(`scripts/e2e-outreach`), not the deployed site. Nothing below is PRODUCTION VERIFIED for the fixes: they are not deployed.
Evidence files: `docs/outreach/browser-results/{templates30,pages}.json`, `tests/outreach/{studio-host,host-pages}.vitest.test.ts`.

| ID | Requirement | Status | Evidence / gap |
|---|---|---|---|
| VO-FIX-001 | Pages button opens the correct modal | UNIT VERIFIED | Bridge to the host picker is unit-tested (14 tests). Studio side browser-verified with a **stand-in** host (`pages` 24/24). Real host window not run. |
| VO-FIX-002 | Complete landing page template library loads | IMPLEMENTED | Host library is 77 templates (studio's old picker had 37). Not opened in a browser. |
| VO-FIX-003 | Page previews render | IMPLEMENTED | Host `DesignPreview`; not run. |
| VO-FIX-004 | Puck editor opens | IMPLEMENTED | Host `LandingPagePickerModal` uses Puck; not run through the bridge. |
| VO-FIX-005 | Page edits save and reopen | INVESTIGATING | The page id survives a refresh (browser, stand-in). Editing and saving in Puck not run. |
| VO-FIX-006 | Campaign video loads automatically | BROWSER VERIFIED | Request carries the campaign video file (not the watch-page link; a bug caught by this test). Stand-in host; the host's receipt is unit-tested. |
| VO-FIX-007 | Personalized Images modal opens | UNIT VERIFIED | Bridge unit-tested; studio tool and request browser-verified with a stand-in host. Real modal not run. |
| VO-FIX-008 | Existing image templates load | IMPLEMENTED | Host modal has 146 design templates; not opened. |
| VO-FIX-009 | Personalized image exports | NOT STARTED | Needs the real modal. |
| VO-FIX-010 | Thumbnail Designer opens | BROWSER VERIFIED | Local build. Also observed opening on go.smartvid.app **before** the fix (QA account, one-off run). |
| VO-FIX-011 | All 30 thumbnail templates appear | BROWSER VERIFIED | `templates30`: 30 styles numbered 1-30 (+ classic). |
| VO-FIX-012 | All 30 previews render | BROWSER VERIFIED | Each draws a non-blank picture, different from classic and from every other style. Screenshots `template-*.png`. |
| VO-FIX-013 | Static thumbnail generates | BROWSER VERIFIED | Real JPEG downloaded (59 KB, JPEG signature). |
| VO-FIX-014 | Animated GIF generates | BROWSER VERIFIED | Real GIF downloaded (871 KB, GIF signature). |
| VO-FIX-015 | Contact data resolves correctly | INVESTIGATING | Prospect name used for the file name and drawing; text content of the picture not asserted. |
| VO-FIX-016 | Business assets load | NOT STARTED | Only a stand-in logo/site picture was used. |
| VO-FIX-017 | Fonts load successfully | INVESTIGATING | Engine awaits the template fonts before drawing; no separate assertion. |
| VO-FIX-018 | Personalized assets transfer to Video Pages | NOT STARTED | Images are kept per prospect; not yet inserted into the Puck page (see repair doc, limitation 2). |
| VO-FIX-019 | Saved pages associate with correct prospects | IMPLEMENTED | Page → campaign (`masterPageId`) browser-verified (stand-in); per-prospect personal links use the existing flow, untested here. |
| VO-FIX-020 | Bulk generation works | NOT STARTED | Not run for this work (existing bulk specs are in the regression run below). |
| VO-FIX-021 | Campaign state survives modal changes | BROWSER VERIFIED | Cancel/error leave the saved page (stand-in). |
| VO-FIX-022 | Campaign state survives refresh | BROWSER VERIFIED | Saved page id remains after reload (stand-in). |
| VO-FIX-023 | Existing buyer permissions work | NOT STARTED | A buyer QA account opened the studio on production (observation only). |
| VO-FIX-024 | Unauthorized access remains restricted | NOT STARTED | Gate unchanged; not tested. |
| VO-FIX-025 | No unexpected AI credit consumption | NOT STARTED | New code paths make no paid calls (bridge + canvas), but the real modal was not run and spend was not measured. |
| VO-FIX-026 | Production-built iframe works | BROWSER VERIFIED | Production-config `vite build` bundle in the harness iframe. Not the deployed site. |
| VO-FIX-027 | Native remix-new-editor integration works | NOT STARTED | `remix-new-editor` untouched. |
| VO-FIX-028 | Mobile layout works | BROWSER VERIFIED | `pages` on a 390x844 phone viewport. The 30-style spec ran on desktop only. |
| VO-FIX-029 | No unhandled JavaScript errors | BROWSER VERIFIED | Zero page errors in `templates30` and `pages`. |
| VO-FIX-030 | No unrelated feature regressions | BROWSER VERIFIED | The four existing Video Outreach suites re-run on the final build, stand-in harness: `prospects` 80/80, `insights` 98/98, `thumbnails` 62/62, `recorder` 24/24. Wider app regressions (rest of the Next app) not run. |
