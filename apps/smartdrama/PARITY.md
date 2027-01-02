# SmartDrama parity with AID Studio

Upstream: `shijue-aid/aid-studio` at `bef4539` (no newer commits when checked). "Works" means it was run against a
fake MuAPI and fake Clerk; no real key or paid call has ever been used, so real MuAPI behaviour is unproven.

Status: **works** (run), **broken** (run or known to fail), **removed** (on purpose), **unverified** (present, not run).

Evidence: *E2E* = clicked in the browser for this document; *prior* = the named commit ran it; *test* = unit test only.

## Accounts

| Feature | Status | Evidence |
| --- | --- | --- |
| Clerk sign-in (the only sign-in) | works | E2E, fake Clerk; `8903c1250` |
| Password, SMS, email, WeChat sign-in, register, forgot password, bind/unbind | removed | `ClerkModeInterceptor` closes the endpoints |
| Per-user MuAPI key | works | E2E |
| Account deletion | works | E2E: account, sign-in link and MuAPI key removed. The Clerk login is kept |
| Devices and sessions, login history | unverified | menu entries present |
| Admin sign-in | unverified | not run this time |

## Creator pages

| Feature | Status | Evidence |
| --- | --- | --- |
| Home, My works, Canvas list, About, Invite page | works (page loads) | E2E load only, no actions |
| Asset library | broken | loads, but category names are Chinese (database content) and sample style images are 404 until the sample media is installed |
| Model picker (the studios' own) with the MuAPI catalogue | works | E2E: assistant, canvas image node, generation settings, asset image, chat drawing and upscale, storyboard video, video dubbing. Run console, plan and skill model menus were not clicked (see below) |
| Billing / model price list | broken | loads, mostly Chinese (database content) |
| FAQ | unverified | loads |
| Showcase and discovery (submit, review, detail) | unverified | empty showcase loads; `/case` and `/discovery` need an ID |
| Invite rebates, buying credits, payment callbacks | unverified | no payment provider |
| Notices, notifications, WeChat notify | unverified | |
| Mobile pages | works (home, examples) | E2E at 390px: phones get the gallery home and `/examples`; every other page sends them to "open on a computer", by design |
| Examples page with starter scripts | works | E2E: the 38 starter scripts are listed with View script and Use This Template |
| Example idea buttons on home | works | E2E: a click fills the prompt box; nothing is sent |
| One-click "Make my drama" | not built | the older built-in Micro Drama studio has it. Here it would chain several paid steps that cannot be verified without a real key |

## Script to film

| Feature | Status | Evidence |
| --- | --- | --- |
| Series script upload, episode list | unverified | pages load |
| Script extraction of characters, scenes, props; storyboard script | unverified | pools use MuAPI Claude first; not run end to end here |
| AI scriptwriter / story assistant | works | E2E: message sent, MuAPI Claude answered on the user's key. The retired `screenplay` history no longer shows a load error |
| Character, scene and prop images; image edit | works | chat drawing with and without a reference picture (API E2E; without one the editor offers only text-to-image models). Storyboard image editor: API E2E, it needs one reference picture |
| Storyboard video (image to video, multi-reference video and audio) | works | prior `08552dbbc` |
| Dubbing (TTS) and lip sync | works | prior `08552dbbc`, `16ba74402` |
| Image upscale, video upscale | works | prior `08552dbbc` |
| Voice list and previews | works | prior `16ba74402`; Chinese-recorded voices are off |
| Soundtrack and audio generation | works | music and speech earlier; video dubbing runs `heygen-video-translate` on the user's key (language choice, source up to 120s; API E2E, picker shown in the storyboard window). Canvas audio-node dubbing not clicked |
| Preview and full export | works | E2E: 1080p MP4 with sound composed by the server's FFmpeg. Needs the "Resource access URL" (from `AID_PUBLIC_URL`). Segment ZIP not run |
| Subtitle download (SRT) | works | E2E: the timeline's subtitle track, with its times |
| Cost before generating | partly | MuAPI's own estimate for single-model media quotes and per-picture business quotes; "MuAPI price unknown" for text, upscalers, batches and other business quotes. Never shown as free. Estimate tested against the fake provider only |

## Text agents

| Feature | Status | Evidence |
| --- | --- | --- |
| Canvas all-round assistant with tool calls | works | E2E: message sent, tool call parsed and validated, answer shown |
| Multi-step tool runs (read canvas, plan, write nodes, generate) | unverified | call and result round trip is unit tested only; depends on the real model following the JSON instruction |
| Previz and spatial-previs assistants, skills | unverified | previz AI is off unless `AID_PREVIZ_RUNTIME_ENABLED` and its local worker are set up; spatial previs not run. The run console and plan menus list published runtime agents only; a fresh install has none |
| Streaming | works, no token streaming | MuAPI returns the whole reply at once |
| Vision (image, video or file input to a text model) | broken | impossible: no MuAPI text model in `packages/studio/src/models.js` or `apps/microdrama` takes media. The request is refused. Affects "describe image" and image references given to assistants |
| Reasoning display, native JSON schema | removed for MuAPI | the endpoint takes only `prompt` and `system_prompt` |

The bundled agents name DeepSeek models. `sql/zz-agents-muapi.sql` moves those model codes to MuAPI Claude where
DeepSeek has no platform key. Existing installations run it by hand. It removes those rows' DeepSeek protocol bindings.

## Canvas, director desk, 3D previz

| Feature | Status | Evidence |
| --- | --- | --- |
| Canvas create, open, live connection | works | E2E |
| Canvas image and video nodes | works | prior `08552dbbc` |
| Sharing, invites, members, publishing | unverified | |
| Director desk, virtual camera | unverified | virtual camera needs a paired phone link |
| 3D previz / scene editor, recording | unverified | |
| Music generation | works | E2E: canvas audio node "MuAPI music", generated on the user's key, placed in the node, kept after reload. Also in the storyboard soundtrack window |
| Canvas erase, masked redraw, expand | works | API E2E. `qwen2-1-image-to-image` with its `mask_url`; the server also composites, so only the masked area changes. Expand sends a padded canvas and mask |
| Canvas element edit, lighting, multi-angle, emotion, portrait, style, whole redraw | works | API E2E for element edit, lighting, angle, emotion, redraw. General instruction-edit models (Qwen 2.1, Nano Banana 2 / Pro, Seedream 4.5, GPT Image 2, Flux Kontext) given the tool's own prompt, not dedicated tool models. Picture quality unproven |
| Canvas layer split | works | API E2E. Dedicated Seedream layer models; that the first output is the background is unverified |
| Canvas HD | works | API E2E with `ai-image-upscaler`; SeedVR2 and Topaz are listed |
| Depth, portrait cut-out, subtitle erase, voice separation, video continue / reshoot / subject edit, canvas audio generate pool | broken | no MuAPI model connected, so their lists are empty. The video menu now marks them "(no model connected)" and disables them (type check only, menu not clicked) |

## Admin console

The console builds. None of its screens were run for this document, so all are **unverified**: dashboard; users,
roles, menus, departments, posts, dictionaries, config; projects, episodes, scripts, storyboards, assets; models,
providers, function pools, model monitor and request logs; runtime agents, assistants, skills, prompts; generation
records, task anomalies, extract tasks; voices, voice tags, audio; compute, balances, recharge packages, orders,
invite relations and rebates; showcase review, banners, notices, FAQ, SEO; audits, login and operation logs,
online users, jobs, server and Druid monitors.

| Feature | Status | Evidence |
| --- | --- | --- |
| Online upgrade and Nginx panel | unverified, not enabled | the installer leaves the update address empty |
| Upstream promotions | removed | `8cf27e816` |
| Upstream paid relay | present in code, not enabled | needs a relay key; nothing here sets one |

## Model lists and addresses

Lists show only models that can run: MuAPI, providers that have a platform key, and the user's own custom key.
"Resource access URL" is filled at start from `AID_PUBLIC_URL` when it is blank (`deploy/aid.sh` sets it from the
server's address). MuAPI must be able to fetch that address, and reference pictures are refused when it resolves
to a private or loopback address, so a real public address is needed.

## Export engine

`sql/zz-muapi.sql` switches the untouched upstream default (Tencent MPS, off, no key) to the local FFmpeg. An install
where an admin chose or enabled an engine is left alone. Existing installations run the file again.

## Other gaps

- Upscale and grid split of an asset picture refuse a local or seeded picture address; not verified with a public address here.
- Installations that ran an earlier `zz-muapi-catalog.sql` keep the layer models in the general image-edit lists.

- Some assistant step titles and errors still show in Chinese.
- SmartDrama credits are never charged for MuAPI models; the user pays MuAPI.
- A submission MuAPI did not confirm is never resent.

## MuAPI model catalogue

`node tools/generate-muapi-catalog.mjs` turns `packages/studio/src/models.js` into `sql/zz-muapi-catalog.sql`, the
server's parameter list and the picker's list (`--check` fails when they are stale). 488 models are listed: 90 text to
image, 73 image to image, 113 text to video, 191 image to video, 7 video enhance, 6 lip sync, 8 audio (music and speech).
145 are left out because SmartDrama cannot supply what they need: 1 text to image, 21 image to image, 8 text to video,
8 image to video, 72 video editing, 10 picture lip sync, 3 recast, 4 motion, 18 audio. The script prints each reason.

New installs load the SQL automatically. An existing install runs `sql/zz-muapi-catalog.sql` by hand, after
`zz-muapi.sql` and `zz-video-muapi.sql`; running it again changes nothing.
