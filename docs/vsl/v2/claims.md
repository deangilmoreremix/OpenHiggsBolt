# VSL v2: claim audit (phase 1)

Checked 2026-12-12 against the live app (go.smartvid.app/studio, QA account) and the repo. Rule for the remake: every number or studio named in the narration or on screen must be in the "Verified" column, and every studio shown must be recorded generating real output.

| Claim in current script | Finding | Action |
|---|---|---|
| "Thirty plus studios" | Live menu lists 28 studios (Plan 4, Images 3, Video & Audio 10, Finish 7, Automate 4) plus Academy and AI Apps. Not 30+. | Say "twenty-eight studios" or "almost thirty"; confirm count again at capture. |
| "Over two hundred models" | Landing page says 230+ video models, 74+ image models, 14 lip-sync models. | Say "over two hundred video models"; read the count off the Video Studio model picker on camera. |
| Vibe Motion studio (S05_01, S05_02) | Not in the live menu; `components/studioMenuGroups.js` says Vibe Motion is retired, Motion Studio is hidden. | Remove both lines; use Motion Director instead. |
| "142 design templates" (A4_13) | `src/data/libraryDesigns.json` has 543 entries; the page also quotes 689 animated designs. 142 is unexplained. | Read the count in the Personalize design library at capture; do not hard-code. |
| 33 studios in Act 5 | Menu has 28; some script studios (Apps with reseller prices) are marked do-not-show. | Rebuild the Act 5 list from the live menu. |
| Studio outputs in Act 5 | Recorded with mocked MuAPI and `demo-fake-muapi-key`. | Re-record with real generations (phase 3). |
| Act 4 render | Render step never recorded. | Record the real in-browser render and download. |
| Act 2 generic tool tiles | Illustrative, not real. | Replace with real footage or drop. |

Live studio list (verified): Brand Studio, Storyboard, Design Agent, GO-Viral, Image, AI Influencer, Layers, Video, Cinema, VFX, Marketing, Zack D, Motion Director, Motion Control, Body Swap (Recast), Lip Sync, Audio, SmartDownloader, AI Clipping, Edit, Thumbnail, SmartWarmupAI, Video Outreach, SmartAgentSDR, Workflows, Agents, GO AI Studio, AI Apps.

Still to verify in the app: model counts per studio, the design library count in Personalize, free vs paid per action, whether Caption Studio and Social Publishing appear as studios or modals.
