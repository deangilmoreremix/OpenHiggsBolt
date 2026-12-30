# Freesound API terms: what is published, and what the repo does about it

Read on 2026-12-29 with WebFetch (the tool returns short excerpts from a small model, so quotes are as returned and are not diffed against the pages; the model also capped each quote at about 125 characters). Not legal advice.

## Plain answer

**Commercial use of the Freesound API without an agreement: NO.** Freesound's own API terms say the free API is for non-commercial use only and that commercial use is negotiated case by case with Universitat Pompeu Fabra (UPF). The repo's provider therefore stays **disabled**, and no "safe subset" was implemented, because the published terms do not allow a commercial configuration without that agreement (a CC0-only filter does not change the API terms, which are separate from the licence of each sound).

## What was read

| Page | Text (as returned) |
|---|---|
| https://freesound.org/docs/api/terms_of_use.html | "You can use the Freesound API for free only for non-commercial purposes." / "To use the Freesound API for commercial purposes, please contact us using the Freesound contact form" / "Make reasonable use of the API and respect request limits." / "Do not register multiple API keys to circumvent request limitations." / "Credit Freesound and sound creators in accordance with the sounds' licenses." / "Do not use the API to replicate Freesound on another site or present Freesound data as your own." |
| https://freesound.org/help/tos_api/ | "Terms for commercial use of the API will be negotiated on a case by case basis with UPF" / "The number of Freesound API calls you will be permitted to make during any given period may be limited." / "Do not make full copies of the database." / "Make limited intermediate copies of Content only as necessary to perform an activity permitted under these terms." / "You will be provided with one Access Key per Application." / "the license is temporary and may be withdrawn by Freesound at any time." / no service-bureau/timesharing use for end users not logged on to Freesound; no sublicensing of the API. The page does not mention attribution (Content is used "in accordance with the applicable Content license/s") and does not mention OAuth2. |
| https://freesound.org/docs/api/authentication.html | Token authentication "only requires the developer to request an API credential" (key as `token` parameter or `Authorization: Token` header). OAuth2 lets users log in to Freesound from the app and is required for resources marked "OAuth2 required" (uploading, rating). The page does not say whether previews need OAuth2. |
| https://freesound.org/docs/api/resources_apiv2.html | The sound `license` field values are "Attribution", "Attribution NonCommercial", "Creative Commons 0" (filterable). `previews` holds mp3 (about 128 and 64 kbps) and ogg (about 192 and 80 kbps) URIs. Sound download and pack download are marked "OAuth2 required" and return the original file. Limits are per user, not per client; the Usage endpoint reports "burst" (last minute) and "sustained" (last 24 hours) counts; no numbers are published on that page. |
| https://freesound.org/help/faq/ | Three current licences: CC0, Attribution (by), Attribution Noncommercial (by-nc). CC0: "you can do pretty much what you want with the sound", including selling it, but "you can't claim you are the author". By-NC: "you can't earn any money with the piece of work you create!" Sampling+ is a former licence from the old site (it also barred "commercial advertisement"); the API now lists only the three above. "you should always mention the original creators of the sounds when you use them." "Some sounds you cannot use commercially, and many of the sounds you need to credit the author." A creator "can give you permission to use the sound outside of the original license." The FAQ does not address commercial API use; for large downloads it points to the Freesound Data Packs Portal. |

## Could not read

- https://creativecommons.org/publicdomain/zero/1.0/ , https://creativecommons.org/licenses/by/4.0/ , https://creativecommons.org/licenses/by-nc/4.0/ : the host does not resolve from this session (outside the allowed network domains), so no sentence is quoted from the licence texts. What this document says about CC0 / CC BY / CC BY-NC comes from the Freesound FAQ above and from the licences as generally known (CC0: no conditions; CC BY: commercial use allowed with credit; CC BY-NC: no commercial use). The Creative Commons hosts must be allowed in the session network to check them.
- Numeric request limits: not published on any page read. The repo has no number either.
- Whether previews (not downloads) may be played to end users of a third-party commercial app: no page read says so. The earlier remix-new-editor note `docs/slices/freesound.md` (read 2026-12-16) reached the same gap.
- Whether the agreement would allow users to bring their own key: not stated. "One Access Key per Application" suggests the application, not each end user, registers.

## Licences and commercial use inside a paid product (once the API itself is authorised)

| Licence (Freesound label) | Commercial use in a paid product | Credit needed |
|---|---|---|
| Creative Commons 0 | Yes (FAQ) | Not required by the licence; courtesy credit is suggested |
| Attribution (CC BY) | Yes, with credit (FAQ: mention the creator) | Yes: creator, source, licence |
| Attribution NonCommercial (CC BY-NC) | **No** (FAQ) | Yes, and still not allowed commercially |
| Sampling+ (former) | Restricted ("can't make commercial advertisement"); not offered by the API now | n/a |

Re-hosting: the API terms restrict full copies and replicating Freesound; "limited intermediate copies ... only as necessary" is allowed. Nothing read allows a product to store Freesound files for its own library. Downloading the original file needs OAuth2 as the signed-in Freesound user, so every end user would need a Freesound account; per-end-user API keys are not required by any page read, but the one-key-per-Application wording leaves a bring-your-own-key design unresolved.

## What the repo does (every Freesound path, reviewed 2026-12-29)

One switch, **`FREESOUND_COMMERCIAL_ENABLED`**, default OFF (unset, empty, `0`, `false`, `no` = off; `1`, `true`, `yes`, `on` = on), read from the process environment. Set it only once a written commercial agreement with Freesound exists. A stored `FREESOUND_API_KEY` alone no longer makes any request.

| # | Path | What it does | Before | Now |
|---|---|---|---|---|
| 1 | `apps/video-outreach/src/lib/outreach/audio/audioSearch.js` | Outreach audio picker provider; drops Freesound-hosted Openverse hits | `PROVIDERS.freesound.enabled = false` | Unchanged (its own code constant; the env var does not enable it). `netlify/functions/openverse.mjs` still always excludes `freesound`. |
| 2 | `app/api/motion-studio/sfx/route.ts` + `src/server/freesound.ts` (Motion Director, on by default for every new film) | Reads freesound.org search and sound pages (no API key), copies the HQ preview into the public `uploads` bucket | Ran for any signed-in customer | Gated. Off: after the sign-in check the route answers `403 { error: "Freesound is disabled: no commercial agreement.", code: "FREESOUND_DISABLED" }` with no request to Freesound and no storage access. The film client stops asking after the first refusal, keeps the bundled sounds and says so in the chat. Reading the pages without the API does not change the position for a paid product, so it uses the same switch. On: unchanged (CC0, or CC BY with credit; licence confirmed on the sound page; `pageUrl`, `license`, `licenseUrl` and credit lines kept). |
| 3 | `apps/openchatcut/server/plugins/stock.ts` (`/api/stock-search`, agent tool `search_stock_media`, audio/music) | Freesound API search with the key as `token` | Ran whenever a key was set | Gated: off = no request, the warning `Freesound is disabled: no commercial agreement. ...` and `configured:false` for audio-only searches; Pexels/Pixabay/Unsplash unaffected. On: same request and result fields (creator, sound name). |
| 4 | `apps/openchatcut/server/key-probes.ts` page `stock/freesound` | "Test connection" for the key (one real request) | Ran when a key was entered | Gated (`freesoundProbeBlock`): off = `{ ok:false, message }`, no request. |
| 5 | `.claude/skills/video-shotcraft/assets/scripts/sfx-source.py` (skill script; `search`, `get`) | Scrapes freesound.org pages and downloads previews for a film project | Ran when an agent called it | Gated in `request()`: off = `sfx-source: Freesound is disabled: no commercial agreement. ...`, exit 1, no network. `analyze` (local) unchanged. |
| 6 | Key/capability plumbing (`keystore*.ts`, `settingsSchema.ts`, `capabilities.ts`, vendor icon, tool schema text) and `LibraryPanel.tsx` link | Store a key, show a routing tag, link to a CC0-filtered Freesound website search | n/a | No request from these; left as is. Searches an agent then runs return the disabled message. |

Any credit line written once the switch is on must include the creator, the sound page and a link to the licence's own page (not only the licence name). The desktop app copies the switch from `.env.local` through `PROCESS_ENV_SETTING_NAMES`, outside the keystore.

Openverse (`netlify/functions/openverse.mjs`, `openverseMedia.ts`) and Wikimedia Commons are unchanged. No other provider was added.

Attribution and licence links are unchanged on every path that returns them (path 2 keeps `pageUrl`, `license`, `licenseUrl` and the film credit lines; path 3 returns creator and sound name only, with no licence or page link field, which must be fixed, with CC BY-NC dropped, before the switch is turned on for a paid deployment).

Tests: `tests/motion-studio-sfx.vitest.test.ts` (off by default makes no request, signed-out still 401, switch on restores the sourcing), `src/apps/motion-director/__tests__/freesound.test.ts` (client stops after a refusal), `apps/openchatcut/server/plugins/stock.verify.ts`, `.claude/skills/video-shotcraft/assets/scripts/test_sfx_source.py`. Not run here: `useFilmDirector.test.tsx` (needs workspace aliases absent from the sparse checkout used) and `key-probes.ts` `runProbe` itself (the pure `freesoundProbeBlock` it calls is tested).

## Owner action needed

1. Contact Freesound through https://freesound.org/contact/ (UPF is the party named in the terms) and ask for a written commercial API agreement for smartvid.app covering: search plus preview playback in a paid editor, storing or caching previews/downloads for a customer's finished video, request volume, whether one application key (server side) is acceptable or each user must log in with OAuth2, and the credit format Freesound wants.
2. Until a written yes exists, leave `FREESOUND_COMMERCIAL_ENABLED` unset and `PROVIDERS.freesound.enabled = false`. Do not apply for or use a free key for this product.
3. If approved: set `FREESOUND_COMMERCIAL_ENABLED=1` where the agreement applies, then build a CC0 plus CC BY filter (never CC BY-NC) and a credit line per sound, with tests, behind the existing flag.
