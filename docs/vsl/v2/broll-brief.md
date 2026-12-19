# VSL v2.6 b-roll brief (for approval, nothing generated yet)

Written with OpenMontage's `skills/creative/broll-planning.md` (stock vs generated matrix, one entry per narration window). Timeline = the current video (v2.5, 847.7 s). Rule: a conceptual line gets a b-roll scene that shows what the line says. App footage is used only where the line is about the product.

## Why
v2.2 put app footage under lines that are not about the app (studio tabs under "one tool for images, another for video" and "tabs everywhere"), and removed the clips that did not match, leaving cards. Details in `docs/vsl/v2/scene-audit.md` and `verification.md`.

## Sources and budget
- Approved by the owner: a mix of stock and MuAPI generation, up to $10 of new MuAPI spend. Balance on 2026-12-19: $18.15. Quote `POST /api/v1/models/{id}/estimate-cost` first; ask before any single run above $2. Every run goes in `docs/vsl/v2/spend.md`.
- Stock: Pexels and Pixabay (free commercial licence) need an API key and none is set here. OpenMontage's keyless `direct_clip_search` works but returned unusable footage in a test (random archive.org uploads, portrait, "verify licence per item"), so it is not used. Until a Pexels key exists, every window below is generated, and a person or place window can be swapped for Pexels footage later.
- Each clip is checked against its line (frame review, and OpenMontage's video-understanding tool if it can run) before it goes in. No faces of real named people, no third-party logos.

## Windows
| # | Time | Narration | B-roll scene | Source |
|---|---|---|---|---|
| 1 | 8.0-15.6 | a local business owner needs content, videos, ads, posts | small-shop owner at the counter with a laptop and phone, looking pressed for time | stock, else generated |
| 2 | 41.6-48.2 | You land a client, great. Now the scramble starts. | freelancer reads a "new client" message and smiles, then the smile fades as the laptop fills with tabs | generated |
| 3 | 48.2-65.8 | one tool for images, another for video... a dozen bills, every month they all renew | overhead desk: laptop with dozens of browser tabs, receipts and bills piling up | generated |
| 4 | 65.8-74.8 | Tabs everywhere, files you can't find. You export, you upload, you export again | person scrolling a cluttered desktop of folders, rubbing eyes | generated |
| 5 | 74.8-85.8 | the restaurant is family run... the realtor only works one neighborhood | two quick shots: family restaurant kitchen, realtor with keys in front of a house | stock, else generated |
| 6 | 85.8-97.2 | generic output, the same glossy look | KEEP the existing glossy throne clip | history clip (already in) |
| 7 | 97.2-102.8 | your client can feel it... you become easy to replace | client frowns at a phone, puts it down | stock, else generated |
| 8 | 102.8-114.8 | more tabs, more late nights, more Sunday night rendering | night desk time-lapse, laptop glow, coffee cups piling up, a progress bar | generated |
| 9 | 118.3-124.2 | handed a bag of tools... what if you threw out the bag? | a bag of tools tipped out, then swept away | generated |
| 10 | 131.4-142.4 | images, video, voices, captions... in one tab | KEEP the app tab-switching footage (the line is about the product) | app (already in) |
| 11 | 161.5-173.4 | New clients in, branded content out, one loop | KEEP the GO AI Studio gallery (shows branded output) unless the owner objects | app (already in) |
| 12 | 322.5-352.0 | sending that to a business with their own name on it before you've even pitched | business owner watches a personalized video on a tablet in a cafe and smiles | stock, else generated |
| 13 | 821.5-829.7 | door one, the dozen tools and tab chaos. door two, one place | two doors in a hallway: one cluttered with cables and boxes, one clean and bright | generated |
| 14 | 835.8-842.2 | your next client is out there right now with a website that needs help | shop owner checks a dated website on a phone, frowns | stock, else generated |

Cards stay for the 0:24 "REAL SOFTWARE" stat card, the family title cards and the closing call to action.

## Cost estimate
Generated windows (about 9 to 12 clips, 4 to 5 s each) on cheap models. The earlier Seedance Lite 5 s 720p clip cost $0.18, so about $2 to $4 in total, well under the $10 cap.

## How OpenMontage is used
`broll-planning` (this brief), `stock-sourcing-usage` and `video-gen-prompting` (sourcing and prompts), `video-understand-usage` (clip vs line check, if it runs here), `video-stitching` and `video-editing` (trim and overlay), `reviewer` (final pass).
