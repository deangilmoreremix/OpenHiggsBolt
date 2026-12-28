# Video metadata audit

Built by `node scripts/build-video-metadata.mjs`. Full records (title, description, tags, page, tool, size) are in `video-metadata.json`.

| Video type | Videos | MB | Description needed | No poster | No audio track | Voiceover | Title inside file |
|---|---|---|---|---|---|---|---|
| Studio walkthroughs | 39 | 56.0 | 0 | 0 | 1 | 36 | 39 |
| Studio deep dives | 33 | 356.4 | 0 | 0 | 0 | 33 | 33 |
| Sales video | 1 | 40.0 | 0 | 0 | 0 | 1 | 1 |
| White Label page | 8 | 22.0 | 0 | 1 | 7 | 1 | 8 |
| Landing page | 4 | 3.0 | 0 | 4 | 4 | 0 | 4 |
| Brand | 1 | 0.2 | 0 | 0 | 1 | 0 | 1 |
| Internal demo recordings | 11 | 25.4 | 0 | 11 | 11 | 0 | 11 |
| **Total** | 97 | 503.0 | 0 | 16 | 24 | 71 | 97 |

Tracked video files: 945. In scope: 97.

## Left out

- Made in the remix-new-editor repo and copied here: `public/landing/design-clips/`, `public/landing/library-clips/`.
- Imported demos: `public/media/`, `public/academy/`, `public/zackd/`, `public/motion-studio/`, `apps/`, `vendor/`, `docs/assets/`.
- Personalization output: `public/landing/personalized*/`, `public/landing/before-after-personalize.mp4`, `public/landing/style-clips/`, `public/landing/caption-looks/`, `public/landing/design-looks/`.
- Test fixtures and evidence clips: `docs/remotion-upgrade/`, `docs/motion-*/`, `scripts/`, `src/`, `.claude/`, `video/`.

## Has sound but no voiceover

- `public/demos/agentsdr-promo.mp4`
- `public/demos/video-outreach.mp4`

## No written description

None.

## No poster image

- `public/white-label/smartvideo-go-white-label.mp4`
- `public/landing/hero-bg-abstract.mp4`
- `public/landing/hero-bg-sm.mp4`
- `public/landing/hero-bg.mp4`
- `public/landing/hero-converge.mp4`
