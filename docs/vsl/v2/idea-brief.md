# VSL v2: OpenMontage idea brief (Hybrid pipeline, gate 1)

Project: `smartvideo-go-vsl-v2` (OpenMontage, Hybrid). Status: awaiting approval.

## Anchor medium
`screen_recording`: the existing master `public/vsl/smartvideo-go-vsl.mp4` (16:26, 1080p source) stays primary. It is treated as source footage; OpenMontage `edit_decisions.cuts[]` keep its unchanged ranges.

## What changes
| Keep as is | Replace | Cut |
|---|---|---|
| Acts 1-4, 6, 7; Act 5 clips with no generated result (clipping, edit shelf, captions, workflows, social, outreach, warmup, apps) | Act 5 clips whose results were mocked: Image, Audio, Thumbnail, AI Influencer, Cinema, Layers, Video, Lip Sync, re-recorded with real MuAPI generations | Vibe Motion (S05_01/02, retired); "result ready" frames and narration for studios we do not generate (Marketing, Zack D, VFX, Motion Control, Body Swap, Storyboard, Brand Studio, Design Agent, Motion Director) |

Claim fixes from `claims.md` applied to narration only where a line is already being re-cut ("28 studios" instead of "thirty plus"; template count read from the app).

## Support layers (each solves a problem)
- Real recorded clips with real MuAPI output (fixes the fake-content problem).
- Existing narration kept; only trimmed or re-timed lines get a new voiceover in the same Kokoro `am_michael` voice.
- Existing captions/cards unchanged.

## Deliverable
One 16:9 1080p master, chapters re-timed in `src/data/vslChapters.json`, poster unchanged. No vertical cutdowns.

## Budget
MuAPI: $5 cap (`capture-plan.md`, `spend.md`). OpenMontage tooling: free (Piper/FFmpeg/Remotion; no paid keys).

## Missing capabilities / fallbacks
- Finished-video import is supported by the `cuts[].source` schema but untested; fallback is per-act FFmpeg segments.
- If the app's own server ignores the sandbox MuAPI access, a key is stored on the QA account temporarily.

## Decision needed: render runtime
Both runtimes are available in this install.
- **Remotion (recommended):** source footage dominates and the only overlays are existing cards and small badges; it composes clips plus React overlays in one pass, and the repo already has Remotion projects (`video/studio-demos`, `video/hero-converge`).
- **HyperFrames:** better for HTML/GSAP-native kinetic overlays; we are adding almost none.
