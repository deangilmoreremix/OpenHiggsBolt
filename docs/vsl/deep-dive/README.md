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
