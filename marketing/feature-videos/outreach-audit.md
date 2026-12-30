# Video Outreach feature audit

Tested on production (go.smartvid.app, `/studio/video-outreach`) with a QA test account, 30 December 2026. No paid generation, no email sent, contacts were fictional.

## Bugs found

1. **Personal links are broken on go.smartvid.app.** `go.smartvid.app/watch/<id>` and `/embed/<id>` return 404. The same path on smartvid.app renders the page. The go app has no `/watch` route or redirect; `watchUrl` (`apps/video-outreach/src/lib/editor/publish/publishClient.js`) uses the current origin. Affects per-contact pages, link/QR/embed sharing, links in the CSV, email and share pack, and watch tracking.
2. **Free local voice campaigns fail** for every prospect with "The greeting could not be saved". The site-wide CSP `connect-src` in `netlify.toml` has no `blob:`, so fetching the generated audio is refused; `persistAudio` (`lib/editor/agent/audioGen.js`) swallows the error. The single preview plays.
3. **Website research fails**: "Asset discovery could not be started" (job status `error`), tried twice.
4. `GET /api/outreach/campaigns` returns 404 on go.

## Confirmed, with a video (`videos/outreach-<slug>.mp4`)

| Slug | Feature | Evidence | Recipe card |
|---|---|---|---|
| campaign-types | Three campaign types, greeting guidelines | Dialog opened, campaigns created | picker-carousel-feature-cycle |
| recorder | Camera, screen, screen + camera, audio; take review and trim | Recorded a take with a simulated camera and reached review | bottom-push-stack-wipe |
| camera-effects | Blur, office, studio backgrounds | Each applied in the live preview | cube-navigation |
| teleprompter | Script overlay with speed, size, position | Script shown over the preview | document-typewriter-reveal |
| recording-checks | Sound check and eye contact estimate | 100/100 and 100% on the sample video | gauge-readout-moves |
| page-wording | Header and message with fields, live preview | Preview filled "Mike" and "Acme" | pill-slot-cycle |
| landing-designs | Landing page design gallery and editor | Gallery and editor opened (nothing saved) | deck-deal-flyin |
| thumbnail-designer | Looks, colours, layouts | Panels opened; thumbnails generated in the campaign | card-flip-reveal |
| import-csv | CSV upload with column matching | 6 added, 1 already in the list | canvas-materialize-moves |
| duplicates | Same-business notice: merge, skip, keep | Notice shown for two contacts (the buttons were not pressed) | bezier-source-converge-merge |
| review-approve | Review and approve card | Approve everything: 14 items approved | list-reveal |
| generate | Generate a campaign | 4 fictional contacts: "4 personal videos ready". Links are broken (bug 1), so the video makes no claim about them | hatch-depth |
| email-thumbnails | Animated GIF and Outlook still per prospect | Zip downloaded and checked | orbit-ring-title-open |
| reuse-video | New prospects, same video | Opened an empty prospect step on the same video | paper-plane-messenger |

## No video

| Feature | Result |
|---|---|
| Personal page per prospect, link / QR / embed share, share dialog | Fails (bug 1) |
| Mail-merge CSV, links CSV, share pack, Copy email, Gmail / Outlook / LinkedIn hand-off, Sent status | Downloads and Sent marking work, but carry the broken links (bug 1). Nothing sent |
| Watch tracking, engagement report, follow-up order, campaign results | Cannot confirm (bug 1). Watch depth says it is not available for this account |
| AI intro with free local voice, name card, record-the-name | Preview plays; campaign generation fails (bug 2). Name card not exercised |
| Cloned or stock AI voice, lip-sync, Write with AI, translation | Paid, not run |
| Website research, research-based facts, draft pages | Fails (bug 3) or needs it |
| Captions, transcript, chapters | Speech model download was rate limited (429) from the test machine; unconfirmed |
| Video editing (cut, look, audio, text, B-roll, export) | Panels open; Apply edits ended in a frame extraction timeout on the sample video; unconfirmed (may be the test machine) |
| Download MP4 per prospect | Same timeout; unconfirmed |
| Talk live | Needs the personal page (bug 1) |
| Lead Finder import | No saved leads; not tested |
| Alerts (email / Slack), video backgrounds (website, profile card, maps) | Not exercised |
| On-device writer | Not tested |

## Account cleanup

The one published test campaign and the research approval rows were deleted. Eight test thumbnail files (about 1.5 MB GIFs and JPGs, fictional names) remain in the QA account's upload storage: the delete call was refused by a storage policy.
