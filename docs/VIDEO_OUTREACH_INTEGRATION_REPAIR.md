# Video Outreach integration repair (SmartVideo GO / OpenHiggsBolt)

Status: **partly done, partly open.** Read "Remaining blockers" before relying on this. Nothing here is deployed.

## Executive summary

Video Outreach runs as a separate Vite bundle in a same-origin iframe (`apps/video-outreach`). That bundle carries **older copies** of
the Video Pages picker, the thumbnail designer and the thumbnail template engine. It had no way to open the host's completed Video
Pages (Puck) window or the host's Personalization Modal. This change connects the studio to the host's finished windows through a
validated bridge, brings the embedded thumbnail engine back in line with the host, shows all 30 thumbnail styles, stops the designer
from hiding template failures, and adds an automated parity check so the copies cannot drift silently again.

## Original reported issues → what was found

| Reported | Confirmed root cause (evidence) |
|---|---|
| Pages / Video Pages modal and template library | The studio opened its **own embedded picker** (`apps/video-outreach/src/lib/landingPages/pickerModal.js`) with no Puck editor. Its template library has **37** entries; the host's Video Pages library has **77** (measured by importing both `templates.js`). The host exposed only `__ovCreatePersonalPage` and `__ovPageInteractions`, so there was no way to reach the host window. |
| Personalized Images modal | The studio's "Personalize" tool is a small per-prospect **overlay panel** (`PersonalizedPanel.js`), not the host's Personalization Modal (146 design templates in the host registry). No hook existed to open the modal. |
| Personalized thumbnail templates | The embedded engine copy was stale: 10 of 29 shared files differed or were missing (`quality`, `savedDesigns`, `data` (`brandToThumbData`), `tips`, `safeUrl`, `cloudDesigns`, `useTemplateFonts`, ...). The Look list **excluded template 28 (QR code card)** by design, so 29 of 30 showed. `ThumbnailDesigner.js` swallowed a failed template load (`.catch(() => { lookSel.disabled = true })`) and a failed draw (`catch { /* fall back to the classic look */ }`), so a broken engine looked like "templates not loading". |

Not reproduced: on production (go.smartvid.app, QA account) the studio and the thumbnail designer **did open** and listed styles 1-20+
(observed, pre-fix). A 401 on `/api/personalization/business-profiles` was seen on the host frame; it is **not** confirmed as a cause (see blockers).
Every claim above about the embedded copies is from source comparison; the production observation is from a real signed-in Chromium run.

## Architecture

- **Host bridge** `src/lib/outreach/studioHost.ts` (typed, validated), installed by `src/apps/video-outreach/VideoOutreachStudio.tsx`:
  - `window.__ovOpenVideoPages(req)` → the host's existing `LandingPagePickerProvider.open` (Puck editor, whole library, saved pages, media chooser, personal links). Returns `{status:'saved'|'cancelled', campaignId, prospectId, page:{id,url,published}|null}`.
  - `window.__ovOpenPersonalization(req)` → the host's existing `useStudioPersonalize().open` (one Personalization Modal, entitlement gate kept). Returns `{status, campaignId, prospectId, images[], videos[], projectId}`. The saved design is keyed `outreach-<campaign>-<prospect>` so it reopens.
  - Rules enforced and unit-tested: https-only media, capped/trimmed text, id allow-list, ≤200 prospects, one window at a time, unmount cleanup, a refused open (not entitled) frees the caller after 2.5 s, no credentials cross the bridge, results are plain objects.
- **Studio side** `apps/video-outreach/src/lib/outreach/{hostBridge,hostPages}.js` + `OutreachStudio.js`: "Apply template…", "Edit page" use the host window when present and keep the studio's own chooser otherwise (so `remix-new-editor`'s native behaviour is unchanged). A saved page becomes `draft.personalPages.masterPageId` (the existing field the personal-link flow already uses) and `draft.hostPage`; it stays a **draft**. A new **Personalized images** tool (host only) sits beside the unchanged Personalize overlay. Errors are shown in the studio notice, never swallowed.
- **Thumbnails**: all 30 styles are offered. The QR style draws a real QR of each prospect's own link once links exist; before that the designer says why. A style that cannot draw now shows its error in the designer.

## Authoritative sources and keeping the copies in step

| Feature | Authoritative | Copy |
|---|---|---|
| 30-template thumbnail engine (`model`, `render`, `measure`, `personalized/*`) | `components/social-publishing/thumbnail/designer/` | `apps/video-outreach/src/features/personalization/components/social-publishing/thumbnail/designer/` |

- `npm run check:outreach-parity` (also the first step of `prebuild`) fails when a copy differs from its host file, when a file exists on only one side, when the library is not exactly 30 templates numbered 1..30, or when template ids differ. Allowed differences are only the build-time recolour and the declared import-path `ADAPTATIONS` in the script; `videoFrames.ts` is diverged by design (no MediaPipe model in the bundle) and only its exports are compared.
- Update process: edit the **host** file, run `node scripts/check-outreach-parity.mjs --write`, commit both.
- **Not covered by the check (open):** the studio's own sources (`OutreachStudio.js`, the picker, the landing-page templates) are copies of `remix-new-editor`, which is *ahead* in places. Measured file differences, remix `src/` vs this embedded copy: `components/outreach` 4 differ / 5 remix-only; `lib/outreach` 14 / 20; `lib/landingPages` 8 / 10 remix-only. The thumbnail engine also differs between the two repos (remix has `websiteDiscovery.ts`, `cloudClient.ts` and newer `tips.ts`; the host has the newer `quality`/QR bridge). Which repo is authoritative for the engine is **undecided** and needs an owner decision; `templates.ts` (the 30 ids) is byte-identical in both.

## Files modified (OpenHiggsBolt)

New: `src/lib/outreach/studioHost.ts`, `apps/video-outreach/src/lib/outreach/hostPages.js`, `scripts/check-outreach-parity.mjs`, `scripts/e2e-outreach/{templates30,pages}.cjs`, `tests/outreach/{studio-host,host-pages}.vitest.test.ts`, 4 synced engine files.
Changed: `VideoOutreachStudio.tsx`, `studioEntry.ts` (adds the `video-outreach` origin type), host + embedded `outreachBridge.ts`, `hostBridge.js`, `OutreachStudio.js`, `ThumbnailDesigner.js`, `thumbnail.js`, 6 synced engine files, `package.json`, harness + run script.

## Template counts

Landing pages: host **77**, studio's old picker **37**. Personalization Modal design templates: **146**. Personalized thumbnail styles: **30** (all offered in Video Outreach now).

## Database changes

None.

## Build and test results (this session)

- `vitest`: `studio-host` 14/14 and `host-pages` 10/10 (real `normalizeCustomer`); the host thumbnail suite 81/81 (`components/social-publishing/thumbnail`).
- `tsc --noEmit`: no errors in the changed files. `next lint`: the one error I added was fixed; the host already has many `no-explicit-any` errors in untouched files.
- Studio production bundle (`vite build -c apps/video-outreach/vite.config.mjs`): builds. The full Next.js build was **not** run (see blockers).
- Real Chromium against the built bundle in the iframe harness (stand-in host page, user, network and a 3 s test-pattern video; see `scripts/e2e-outreach/README.md`):
  - `templates30`: 18/18. All 30 styles listed and numbered, each draws a non-blank picture different from the classic look and from every other style; QR style message before links and real QR after; a real JPEG (59 KB) and a real GIF (871 KB) downloaded and checked by file signature.
  - `pages`: 24/24 on desktop and phone. Hand-off request contents, saved page kept as a draft master page, survives a refresh, cancel keeps it, a host error is shown, Personalized images request/response; no unhandled JS errors.
  - Existing suites re-run on the final build: prospects 80/80, insights 98/98, thumbnails 62/62, recorder 24/24.
- Screenshots: `docs/outreach/screenshots/template-*.png` (one per style), `pages-host-saved-*.png`. Results JSON: `docs/outreach/browser-results/`. No screen recordings were made.

## Known limitations and remaining blockers

1. **The host side was not exercised in a real browser.** The Puck window and the Personalization Modal opening from the bridge are covered by unit tests of the bridge and by browser tests with a **stand-in** host. They were not run against the real host (needs Clerk/Supabase credentials for a local Next server, and the changes are not deployed). VO-FIX-001/002/003/004/007/008/009 are therefore not browser-verified against the real windows.
2. **Personalized assets are not yet inserted into the Puck page.** The studio keeps the finished images per prospect (`draft.personalizedImages`) and the page is tied to the campaign, but the personalized video/image/thumbnail are not pushed into the page's sections.
3. `remix-new-editor` has no changes in this session. Its native Video Outreach has its own thumbnail designer (ahead of the embedded copy). Native verification (VO-FIX-027) is not started.
4. Not tested: 1/10/30/100-prospect bulk runs of this work, permissions and entitlement checks (VO-FIX-023/024), AI-credit consumption (VO-FIX-025), fonts as a separate assertion, website-screenshot/logo assets in the 30 styles with real pictures.
5. The 401 from `/api/personalization/business-profiles` on the production host frame was observed once with the QA session and not investigated further.
6. No pull request was opened and nothing was deployed.
