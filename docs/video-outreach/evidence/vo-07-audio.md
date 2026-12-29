# VO-07 evidence: audio library, music, sound effects, ducking

Levels used: **unit** (vitest), **build** (studio `vite build`), **browser (synthetic)** (real headless Chromium through the built studio UI; stand-in host page, user, Supabase storage, FFmpeg core served from disk, and **stand-in audio providers**), **live-provider** (a real call to the provider), **production** (the deployed site). Live-provider and production: **none**.

## Live providers: not verified

From the build sandbox, on the day of the run:

| Call | Result |
|---|---|
| `api.openverse.org/v1/audio/` (anonymous) | HTTP 429, "Request was throttled ... Expected available in 44368 seconds" |
| `commons.wikimedia.org/w/api.php` | HTTP 429 (HTML error page) |
| `upload.wikimedia.org` | refused by the sandbox proxy (403, connect rejected) |

So neither provider has been called successfully from this work. What exists instead:

- Openverse: the only real recorded response is `src/shared/personalization/__tests__/fixtures/openverse-audio.real.json` (2 records, both Freesound-sourced, CC BY 4.0, duration in milliseconds). The normaliser and the Freesound exclusion are tested against it (unit).
- Wikimedia Commons audio: the normaliser follows the MediaWiki `imageinfo` documentation. The `duration` field requested with `iiprop=size` is **not confirmed against a live response**. If it is absent the item shows no length and is kept (length filters then skip it).
- The browser run answers `/api/openverse/audio/search` and `/api/wikimedia/audio/search` with canned records (the Openverse record layout is the recorded one) and serves one synthetic MP3 from `audio.standin.test`. This proves the studio, the filters, the download-and-copy path, the saved licence data and the export. It does not prove either provider works.

## Browser (synthetic) run: 40 of 40 checks

Spec `scripts/e2e-outreach-vo07/audio.cjs` (assets from `make-assets.sh`: a 12 s 1280x720 30 fps clip whose speech stand-in is a 300 to 550 Hz glide during 0.5 to 3.5 s and 7 to 10 s, exact silence elsewhere). Full list: `vo-07-audio-chromium.json`. Screenshot: `vo-07-audio-tab.png`.

Library behaviour (browser, stand-in providers):
- Nothing is searched, and no library or generator chunk is requested, until the browser is opened.
- Results show only CC0 / public domain / CC BY. A non-commercial result, a Freesound-hosted result and (until ticked) a share-alike result are not shown; the page says how many were left out because of their licence.
- Request sent: `license_type=commercial,modification&license=cc0,pdm,by&excluded_source=freesound&category=music`.
- Creator, licence name, licence link and source link are shown. Freesound is not offered and nothing was requested from freesound.org.
- Preview streams one file with a media (range) request, nothing is copied until Add. Add uploaded exactly one file whose bytes equal the provider file.
- Saved project keeps title, creator, source URL, licence name and link, credit line and a modification note. "Audio credits" text with a Copy button is shown; a generated sound needs no credit.
- A preview holds one audio object URL while playing and none after Stop or after it plays to its end (the second case was a defect found by this run: fixed in `AudioLibraryPane.js`, unit test added).
- Reload: music, two effects, ducking and licence are all still in the draft.

Exports (real, analysed with ffprobe / ffmpeg; Remotion web renderer in the sandboxed runner, FFmpeg.wasm for E5):

| File | Setup | ffprobe |
|---|---|---|
| E1 MP4 | voice + generated loop (9.6 s bed, volume 0.5, fade out 1.5 s) + notification at 5.0 s + impact at 7.3 s, ducking 35 % | H.264 1280x720 30 fps, AAC 48 kHz, 12.011 s, decodes with exit 0 |
| E2 MP4 | as E1, voice volume 0, ducking on | decodes |
| E3 MP4 | as E2, ducking off | decodes |
| E4 WebM | as E1 | VP9 + Opus 48 kHz, 12.02 s, decodes with exit 0 |
| E5 MP4 | as E1 plus "louder" (FFmpeg.wasm finishing pass) | H.264 + AAC 96 kHz, 12.011 s, decodes; -15.4 LUFS integrated |

Measured:
- Ducking depth (E2 over E3, same music, same speech ranges): **-9.11 dB** in speech 0.9 to 3.1 s, **-8.78 dB** in speech 8.8 to 9.5 s, **+0.01 dB** in the gap 3.9 to 4.9 s. The 35 % setting predicts -9.1 dB.
- Effect positions by normalised cross-correlation against the generator's own samples: notification at **5.000 s** (corr 0.955 in E1, 0.955 in E4, 0.950 in E5), impact at **7.300 s** (corr 0.427, 0.429, 0.447; lower because it sits under speech and music, position unchanged in all three).
- Speech kept: the source speech found in E1 at 0.500 s, corr 0.997.
- Loop: the second tile repeats the start of the track 9.6 s later with correlation 1.000 (unrelated stretch 0.003). Music levels in E3 (RMS dBFS): -21.4 at 0.5 to 1.5 s, -21.0 at 4 to 5 s, -23.4 at 9.8 to 10.5 s, -45.1 in the last 0.3 s (fade out).
- Music, effects, ducking and loudness survive the FFmpeg finishing pass (E5).

## Environment notes (not product defects)

- `apps/video-outreach/node_modules` here had `react` 19.3.1 beside the root `react-dom` 19.3.0, which makes the export runner fail with React error 527 ("Export runner did not start"). The browser run used a scratch build config (outside the repository) that aliases `react` to the root copy. The committed build is unaffected. Not introduced by VO-07.
- Real encoders are software encoders in a headless Chromium.

## Review fixes re-run (browser, synthetic)

After the review fixes (`fix/vo-07-review-findings`): `audio.cjs` 40 of 40 on the rebuilt studio (the check about prospect propagation is now named for what it checks: the draft's exported file name after reload; no prospect is rendered by this harness). New spec `ducking-trim.cjs` with `cont.mp4` (12 s of continuous speech stand-in, no captions, silence scan), kept 3 s to 9 s, voice volume 0, two real MP4 exports (ducking on / off): music level on minus off -9.12 / -9.13 / -9.12 dB at 0.8 to 2.0 s, 2.5 to 3.5 s and 4.0 to 5.4 s. The same spec on the merged code gave 0 dB in all three windows. Same limits as above: stand-in providers, host page and storage; nothing live, nothing production.
