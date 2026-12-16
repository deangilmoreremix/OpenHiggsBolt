# Asset intelligence, brand reuse and publishing quality: audit (Phases 4, 5, 24)

Scope: what already existed, what was missing, what was added. Status key: **exists** (works as the spec asks), **partial** (some of it, or only in another app), **missing** (nothing), and, after this change, **added**.

Verification honesty: everything below is verified with vitest (node and jsdom, mocked `createImageBitmap`, canvas and `PerformanceObserver`). Nothing was run in a real browser, against a live site, or in production. Where a result depends on a real browser it says so.

## 1. Audit (before this change)

Places read: `src/lib/landingPages/enhance/` (brand, businessProfile, profilePatch, savedProfile, qualityGate, performance, interactive), `src/lib/landingPages/puck/` (fontChoices, components), `src/apps/video-pages/` (QualityPanel, BusinessProfileReview, BusinessProfilePanel), `apps/video-outreach/src/lib/outreach/` (research/pictures.js, thumb/fonts.js, thumb/cropMath.js, thumb/quality.js), `src/shared/personalization/backgroundRemoval/` (BG0), `netlify/functions/_personalizationAssets.js`.

### Phase 4: shared asset intelligence

| Item | Status | Where / note |
| --- | --- | --- |
| Logo variants | exists | `workerProfile.js` reads `logo_variants`; `businessProfile.js` adds them as `category: 'logo'` assets; `brand.rankLogoVariants(variants, mode)` ranks on `hasTransparency`, `meanLuminance`, width. |
| Logo transparency detection | partial | Video Pages only ranks if someone supplies `hasTransparency` / `meanLuminance`; **nothing measured them**. Outreach `research/pictures.logoFormat` guesses from the file extension only. The BG0 cut-out path (`toolExecutor.ts`, `editedAssetPersistence.ts`) verifies alpha for its own output, not for imported logos. |
| Ranking by relevance / confidence | partial | Outreach `pictures.picturesFor` sums `relevanceScore + qualityScore` per category. Video Pages `dedupeAssets` keeps the "richer" entry; `profilePatch` took assets in profile order. |
| Ranking by source context, product/service association | partial | Outreach `itemForPicture` / `pictureForItem` (same source page). Not available to Video Pages. |
| Ranking by resolution, aspect ratio, required placement role | missing | No scoring on size or shape anywhere; no role concept. Outreach `thumb/quality.js` + `cropMath.js` check thumbnail source size and upscale, thumbnails only. |
| Near-duplicate detection (perceptual) | missing | Only URL-level: `businessProfile.assetKey` (strips tracking params and `-300x200` size suffixes) and `importDedupe.normalizeImageAddress`. `hash-wasm` is in `package.json` but is a cryptographic hasher used by `apps/openthorn`; it cannot say "looks the same". |
| Crop / resize / compress / format convert | partial | `performance.optimiseImage` (createImageBitmap + canvas, max edge, WebP/PNG/JPEG, only if smaller) and `fitWithin`, `outputType`, `canEncodeWebp` exist and are wired to QualityPanel. Crop to a placement shape: Puck `imageLook` sets focal point and CSS aspect only; no crop rectangle maths in Video Pages (Outreach has `cropMath.fitRects`, which is not importable from `src/` without crossing the app boundary). |
| Background removal | exists (other studio) | BG0 on-device in `src/shared/personalization/backgroundRemoval/` (Asset Finder). Not part of Video Pages and not needed for this scope. |
| Rights / approval gate before public use | exists | `RIGHTS`, `approved`, `rejected`, `broken` per asset; `publishable()` only passes approved + `owned`/`licensed`; `profilePatch` blocks gallery proposals without rights; `qualityGate` has `rejected-asset` (critical) and `unreviewed-rights`. UI in `BusinessProfileReview` Pictures. No change needed. |

### Phase 5: brand intelligence reuse

| Item | Status | Where / note |
| --- | --- | --- |
| Brand palette from the site | exists | Worker `primary_color`, `accent_color`, `palette` -> `profile.brand.colors`; `brand.pickPalette` keeps only colours with 3:1 contrast. |
| Palette from logo / images (pixels) | missing | Colours only come from the worker's CSS reading. Nothing reads pixels in Video Pages. (`brandStudio/pipeline.pickPalette` just filters hex strings.) |
| Font matching to Fontsource | partial | `brand.mapFonts` maps to this editor's `FONT_OPTIONS` (all Fontsource, SIL OFL) with ~25 aliases. The Outreach `thumb/fonts.js` table (`LOOKALIKES`, `HINTS`) is larger and says "similar to"; Video Pages did not reuse it and misses many common names (Oswald, Futura, Avenir, Rubik, Merriweather...). |
| Reusable brand kit | partial | `brandKitFrom` / `applyBrandKitToRoot` exist and are saved on the page; reuse on a *new* page is not wired (already recorded in the matrix for VP-031; not changed here). |

### Phase 24: publishing quality and accessibility

| Item | Status | Where / note |
| --- | --- | --- |
| Broken media | exists | `performance.probeAll/probeAsset` (loads the file in the visitor's way, https only, no server fetch) + `auditDocument` `img-broken`; QualityPanel "Pictures and videos". |
| Broken links | partial | `checkPage` `dangerous-link`, `bad-link` (format only). Reachability of an external URL cannot be tested from a browser (CORS) and the server deliberately never fetches author URLs (SSRF). **Added:** in-page `#anchor` targets that do not exist (`anchor-missing`). |
| Missing variables | exists | `broken-token` (critical), `unknown-token`, `token-no-fallback`. |
| Text overflow | partial | `horizontal-overflow`, `element-overflow` (past the viewport). **Added:** `text-clipped` (box with overflow hidden smaller than its text; needs real layout). |
| Contrast | exists | `checkPage` root colours; `auditDocument` `text-contrast` (WCAG thresholds, large text). |
| Alt text | exists | `missing-alt` (data), `img-alt-missing` (rendered). |
| Keyboard access | missing | No rule for tabindex, click-only elements, removed outlines, video controls, iframe titles. **Added** (`a11yAudit.auditKeyboard`). |
| Form accessibility | partial | `form-label`, `form-consent` existed. **Added:** no send button, unnamed radio group, placeholder-only label, missing autocomplete, required not shown. |
| Reduced motion | partial | `prefersReducedMotion()` helper and `puck-enhance.css` cover the new interactive layer only. **Added:** `moving-content`, `autoplay-with-sound`, `reduced-motion-missing` (animation CSS and no `prefers-reduced-motion` rule). The older design animations are still not changed. |
| Page performance (web vitals) | partial | `measureDiagnostics` read `getEntriesByType('largest-contentful-paint')` and `'layout-shift'`; browsers do not keep those buffered for `getEntriesByType`, so LCP/CLS were usually null, and CLS was a plain sum. No INP. **Added:** `observeVitals` (PerformanceObserver, `buffered: true`) with LCP, session-window CLS, INP and good/needs-improvement/poor ratings. |

## 2. What was added (and where it is wired)

No new tabs, no new dependencies, no new panels. Every new control sits inside an existing panel and uses `ui.ghost` / `ui.panel`.

| Module | Contents | Wired into |
| --- | --- | --- |
| `src/lib/landingPages/enhance/assetIntel.js` (new, pure + one browser helper) | `dHash`, `hamming`, `groupNearDuplicates`; `analysePixels` (transparency, cut-out corners, mean luminance, palette, hash, aspect); `rankAssetsForRole` with roles hero / gallery / product / service / team / logo (category, scan confidence, same-page product or service, resolution, aspect, rights bonus, rejected and broken last, near-duplicates behind the best copy); `cropToAspect`; `suggestBrandColours`; `measureImage` / `measureAssets` / `withMeasurements` (fetch CORS + `createImageBitmap` + `OffscreenCanvas` or canvas, 64px copy, https only, never throws) | `profilePatch.js` gallery order (so "Apply selected" fills the best pictures first); `QualityPanel` imports (hash and size); `AssetChecks.tsx` |
| `src/lib/landingPages/enhance/a11yAudit.js` (new) | `auditKeyboard`, `auditAnchors`, `auditForms`, `auditMotion`, `auditClippedText`; each takes the `add()` of `auditDocument`; never critical | called from `qualityGate.auditDocument`; hints in `QualityPanel.FIX_HINTS` |
| `qualityGate.checkPage` | `low-resolution` (warning), `duplicate-picture` (info) from measured imports | existing QualityPanel and PageEditor publish gate (server enforcement unchanged, still only critical rules) |
| `performance.js` | `observeVitals`, `lcpFrom`, `clsFrom`, `inpFrom`, `rateVital`, `VITAL_THRESHOLDS` | QualityPanel "Speed measured in this browser": same **Measure** button, extra INP row and ratings |
| `brand.js` | ~45 more font aliases to this editor's own font keys | `mapFonts` (picker, `recommendTheme`, `brandKitFrom`) |
| `src/apps/video-pages/AssetChecks.tsx` (new) | `useAssetAnalysis`, `AssetCheckBar`, `ColourSuggestions` | `BusinessProfileReview` Pictures box (**Check pictures**: size, shape, see-through logo, best logo for light/dark pages, "looks the same", small/too small, unreadable) and the Brand kit box in `BusinessProfilePanel` (**Find colours in logo and pictures**: swatches the owner can add to the brand colours) |

Design choices worth knowing:

- Rights stay the only gate. Ranking never approves anything; a picture still needs the owner's tick and an `owned`/`licensed` choice.
- Measurements are session-only (kept in a module cache by address). They are **not** saved in the profile, so `savedProfile` sanitising, the profile bridge and the server schema are unchanged. Consequence: the duplicate / low-resolution quality warnings appear only after **Check pictures** has run in the same editor session.
- Pictures on another site that does not allow CORS cannot be read in a browser. They are reported as "could not read" and nothing is guessed. Uploads and CORS-enabled hosts (for example the app's own storage) work.
- The 64-bit difference hash is hand written (about 25 lines). Threshold 6 bits; the unit tests use synthetic images at several sizes and a brightness shift. It is not tuned on real photo sets.
- Not reused from Outreach on purpose: `cropMath`, `thumb/fonts.js` and `pictures.js` live in a separate app bundle (`apps/video-outreach`); importing them from `src/` would couple the bundles. Only the *idea* (font look-alikes, same-page association, category scoring) was carried over, kept to this editor's font keys.

## 3. Libraries evaluated (not added)

| Candidate | Missing capability it would cover | Existing related code | Licence | Bundle impact | Benefit vs cost | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| `axe-core` | broad rendered-page accessibility rules | `auditDocument` (alt, names, labels, contrast, headings, overflow) + `a11yAudit.js` | MPL-2.0 (file-level copyleft) | roughly 500 KB minified, loaded on demand in the editor | Large rule set, but much of it needs a real browser to be accurate, many rules duplicate ours, results need re-wording into the plain-language style of QualityPanel, and MPL needs care with modified files | Not added. The handful of rules the spec lists are native checks. Revisit if a manual audit finds gaps (a one-off dev-time axe run in Playwright e2e would not add runtime weight). |
| `web-vitals` | LCP, CLS, INP with attribution | `measureDiagnostics` (navigation, paint) | Apache-2.0 | about 2 KB brotli (small) | Mainly handles cross-browser quirks and back/forward cache edge cases | Not added. The editor panel is a one-off, user-triggered measure on the editor page, not field monitoring; native `PerformanceObserver` with `buffered: true` is enough. Safari reports no LCP/INP and the panel says so. Would be worth adding if vitals are ever sent from published pages. |
| `hash-wasm` (already a dependency) | cryptographic hashes (MD5, SHA, xxHash...) | used by `apps/openthorn` | MIT | wasm, already in the lockfile | Cannot compute a perceptual hash | Not used for this; dHash hand written. |
| a perceptual-hash / colour-thief library | dHash, palette | none | various | each adds a dependency for ~40 lines | none | Not added. |

## 4. Known gaps left on purpose

- Measurements are not persisted with the saved profile or shared across pages (VP-027 stays partial).
- Quality checks for duplicate and small pictures depend on **Check pictures** having been run in the session.
- External link reachability (404 on someone else's site) is not tested; there is no safe way to do it from the browser, and the server must not fetch author URLs.
- The older design animations still lack `prefers-reduced-motion` rules; the check now warns when it sees that.
- Text clipping, element overflow and contrast on the rendered page need a real layout engine; they are verified here with faked sizes only.
- INP appears only after a click or key press on the editor page.
- Nothing here was exercised in a real browser or on production.
