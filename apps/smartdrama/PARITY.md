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
| Model picker (the studios' own) with the MuAPI catalogue | works | E2E: assistant, canvas image node and element-edit menu (pool injected in the test), generation settings, asset image and upscale, storyboard video. Used wherever a pool holds a MuAPI model. Story-assistant, run console, plan and skill/previz model menus use it too but were not clicked |
| Billing / model price list | broken | loads, mostly Chinese (database content) |
| FAQ | unverified | loads; seeded test entries |
| Showcase and discovery (submit, review, detail) | unverified | empty showcase loads; `/case` and `/discovery` need an ID |
| Invite rebates, buying credits, payment callbacks | unverified | no payment provider |
| Notices, notifications, WeChat notify | unverified | |
| Mobile pages | unverified | `/mobile` redirected home in a desktop browser |

## Script to film

| Feature | Status | Evidence |
| --- | --- | --- |
| Series script upload, episode list | unverified | pages load |
| Script extraction of characters, scenes, props; storyboard script | unverified | pools use MuAPI Claude first; not run end to end here |
| AI scriptwriter / story assistant | unverified | same agent runtime as the canvas assistant; not clicked |
| Character, scene and prop images; image edit | works | prior `f52fd033e`, test |
| Storyboard video (image to video, multi-reference video and audio) | works | prior `08552dbbc` |
| Dubbing (TTS) and lip sync | works | prior `08552dbbc`, `16ba74402` |
| Image upscale, video upscale | works | prior `08552dbbc` |
| Voice list and previews | works | prior `16ba74402`; Chinese-recorded voices are off |
| Soundtrack and audio generation | unverified | speech prior `16ba74402`; web entry is the storyboard soundtrack window and canvas audio node (upstream has no separate audio page either). Video dubbing needs a platform key |
| Preview and export (server compose, segment ZIP) | unverified | |

## Text agents

| Feature | Status | Evidence |
| --- | --- | --- |
| Canvas all-round assistant with tool calls | works | E2E: message sent, tool call parsed and validated, answer shown |
| Multi-step tool runs (read canvas, plan, write nodes, generate) | unverified | call and result round trip is unit tested only; depends on the real model following the JSON instruction |
| Previz and spatial-previs assistants, skills | unverified | same runtime; model now MuAPI |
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
| Canvas erase, redraw, expand, element edit, layer split, lighting, multi-angle, emotion, HD | broken | their pools hold only platform-key models, so no MuAPI model can be offered |
| Depth, subtitle erase, voice separation and other vendor tools | broken | need platform keys |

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

## Other gaps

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
