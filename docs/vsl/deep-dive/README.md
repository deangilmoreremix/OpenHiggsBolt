# Studio deep-dive recordings (batch 1: Image, Video, Audio)

Each studio is recorded as a user would use it: typing prompts, opening every menu, uploading references, running generation, using the results. Generation is mocked, so no credits are spent and the "results" are sample media from this repo.

- `narration-image-video.json`, `narration-audio.json`: one narration line per recorded section.
- `recording/lib.js`: browser, cursor and the mocked MuAPI responses (varied sample media, VP9 copies of videos because Playwright's Chromium cannot play H.264).
- `recording/image.js`, `video.js`, `audio.js`: the walkthroughs. `ONLY=3,4` runs chosen sections; `REC=1` records; `NAME` sets the recording name.
- `recording/gen_narr.py`: Kokoro `am_michael` voiceover for the narration JSON files.
- `recording/assemble.py`: cuts each section, times it to its narration, adds a label, mixes the voice.

Run the app first:

```bash
E2E_TEST_AUTH_BYPASS=true E2E_DEMO_STUDIO_BYPASS=true NEXT_PUBLIC_E2E_DEMO_ACCESS=true \
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_$(printf 'example.clerk.accounts.dev$' | base64)" CLERK_SECRET_KEY=sk_test_dummy \
npx next dev -H localhost --port 3111 --turbopack
```

Install with `pnpm install --frozen-lockfile --ignore-scripts`.

Seen while recording:
- Audio Studio's model description shows a garbled dash (`ΓÇö`) for the em dash in its text.
- The Face Swap model's second upload is the only file input left after the first image is uploaded.

## Storyboard Studio walkthrough (re-recorded for the remix studio)

`/deep-dives/storyboard.mp4` shows the current Storyboard Studio (the iframe host of the remix studio built from `apps/video-outreach`), recorded in the real local shell. Planning and image generation are mocked (`api.openai.com` is intercepted, the frames are four stock sample pictures), so no credits are spent and Clerk and Supabase are never reached.

- `narration-storyboard.json`: ten sections, one narration line each.
- `recording/storyboard.lib.js`, `recording/storyboard.js`: the recorder and the walkthrough. It sets `window.Clerk` to a loaded, signed-out stand-in inside the studio iframe, so the studio asks the host (`__ovHostAccess`) instead of waiting on Clerk, which this sandbox cannot reach. Build the iframe first (`pnpm run build:video-outreach`; `public/video-outreach-app` is gitignored, so a fresh checkout has no studio to load). Run it from the repo root with Playwright resolvable (`NODE_PATH`), the app on `127.0.0.1:3111`, `DD_WORK=<work dir>` and `SB_IMG_DIR=<folder with alarm/phone/coffee/trail .png>`.
- `recording/gen_narr_storyboard.py`: Kokoro `am_michael` voiceover (`DD_WORK`, `KOKORO_DIR`).
- `recording/assemble.py storyboard`: `DD_WORK=<work dir> DD_SIZE=1280x720 DD_LABEL_Y='h-th-44' python3 docs/vsl/deep-dive/recording/assemble.py storyboard` (from the repo root). It writes CRF 21 segments joined with `-c copy` (about 6 MB). To get the shipped size, re-encode once: `ffmpeg -i "$DD_WORK/deepdive_storyboard.mp4" -c:v libx264 -preset slow -crf 28 -c:a aac -b:a 112k -movflags +faststart storyboard.mp4`. `DD_LABEL_Y` is an ffmpeg drawtext expression (`h-th-44` puts the label bottom-left; the default is the pixel row `86`). Each recorder run first deletes the previous `marks_storyboard*.json` and `vid_storyboard/`, so marks and footage always come from the same take; a run with a failed step writes `marks_storyboard.FAILED.json`, which `assemble.py` does not read. The poster is one frame of the raw recording at 960x540.
- Use `127.0.0.1`, not `localhost`, and set the `__e2e_auth_bypass=1` cookie, or Chromium goes through the proxy and the app redirects to Clerk.
