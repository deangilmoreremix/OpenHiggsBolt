# Video metadata audit

Built by `node scripts/build-video-metadata.mjs`. Full records (title, description, tags, page, tool, size) are in `video-metadata.json`.

| Video type | Videos | MB | Description needed | No poster | No audio track | Title inside file |
|---|---|---|---|---|---|---|
| Studio walkthroughs | 39 | 56.0 | 0 | 0 | 1 | 39 |
| Studio deep dives | 33 | 356.4 | 0 | 0 | 0 | 33 |
| Sales video | 1 | 40.0 | 0 | 0 | 0 | 1 |
| White Label page | 8 | 22.0 | 0 | 1 | 7 | 8 |
| Landing page | 4 | 3.0 | 0 | 4 | 4 | 4 |
| Brand | 1 | 0.2 | 0 | 0 | 1 | 1 |
| Timeline Editor designs | 97 | 42.2 | 0 | 0 | 97 | 97 |
| Timeline Editor library | 219 | 22.3 | 2 | 0 | 219 | 219 |
| Scenes and transitions | 49 | 16.6 | 0 | 0 | 49 | 49 |
| Caption styles | 32 | 16.0 | 0 | 0 | 32 | 32 |
| Colour looks, photo styles and layouts | 34 | 16.8 | 0 | 0 | 34 | 34 |
| Internal demo recordings | 11 | 25.4 | 0 | 11 | 11 | 11 |
| **Total** | 528 | 617.0 | 2 | 16 | 455 | 528 |

Tracked video files: 945. In scope: 528.

## Left out

- Imported demos: `public/media/`, `public/academy/`, `public/zackd/`, `public/motion-studio/`, `apps/`, `vendor/`, `docs/assets/`.
- Personalization output: `public/landing/personalized*/`, `public/landing/before-after-personalize.mp4`.
- Test fixtures and evidence clips: `docs/remotion-upgrade/`, `docs/motion-*/`, `scripts/`, `src/`, `.claude/`, `video/`.

## No written description

- `public/landing/library-clips/mg-34151422-9674-4a31-a2a7-ade3932e0aef.mp4`
- `public/landing/library-clips/mg-82cf935e-d02a-496b-bad3-12a3876328a9.mp4`

## No poster image

- `public/white-label/smartvideo-go-white-label.mp4`
- `public/landing/hero-bg-abstract.mp4`
- `public/landing/hero-bg-sm.mp4`
- `public/landing/hero-bg.mp4`
- `public/landing/hero-converge.mp4`
