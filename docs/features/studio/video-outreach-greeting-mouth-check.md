---
name: Video Outreach - greeting vs mouth check (Checks)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt (VO-09 gap C, number pending)
route: Video Outreach > Record step > Checks > Eye contact in your recording > Greeting vs mouth
code:
  - apps/video-outreach/src/lib/outreach/mouthCheck.js
  - apps/video-outreach/src/lib/outreach/mouthGreetings.js
  - apps/video-outreach/src/lib/recorder/mouthScan.js
  - apps/video-outreach/src/components/outreach/MouthCheckSection.js
  - apps/video-outreach/src/components/outreach/EyeContactReport.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - tests/video-outreach/outreach/mouthCheck.vitest.test.js
  - tests/video-outreach/components/MouthCheckSection.vitest.test.js
  - tests/video-outreach/outreach/mouthGreetings.vitest.test.js
  - scripts/e2e-outreach/vo09/perf.cjs
  - docs/video-outreach/evidence/vo-09-perf.json
  - scripts/e2e-outreach/recorder-vo09-mouth.cjs
  - docs/video-outreach/IMPLEMENTATION.md
---

## What it does
It checks whether the greeting would play over a moving mouth. A swapped-in synthetic greeting replaces the start of your take; if your mouth is visibly talking there, a different voice over it can look wrong. On request, the Checks card reads only the first few seconds of your recording (as long as the greeting, at most 10 s, about 10 frames a second) in this browser, compares your mouth movement with the loudness of the greeting, and gives an estimated verdict: Looks fine (the mouth is mostly still, or already follows the greeting), May look out of sync (the mouth is moving and not in time with the greeting) or Not sure (face clear in under 40% of the opening, or no face). With a timeline of mouth activity against the greeting. When it is risky it lists the safe options (a name card, a freeze-frame or cutaway cover, re-recording the name, or the existing optional paid lip-sync, information only).

It does not lip-sync and it does not change the video. It does not switch the paid lip-sync on or block it.

## Where in the app
Video Outreach > Record step > Checks > "Eye contact in your recording" card, section "Greeting vs mouth". Needs a recording and a greeting (Voice step). Runs only when you press "Check greeting vs mouth"; it asks the same face-model question as the eye-contact check (one 4 MB download, then kept).

## Depends on
The one Face Landmarker already in the studio (shared and reference counted; released when the scan ends), the greeting audio already made, and the browser's own audio decoder. No server, key, credit, new dependency, model or table. Nothing is uploaded. No overlay is drawn on recordings.

## What it cannot tell
It is a guide. The numbers come from the face model's jawOpen, mouthClose, mouthFunnel and mouthPucker scores, scaled per take (the model's jawOpen peaks only about 0.18 when talking). The thresholds are starting points and **have not been tried on real talking faces**. A beard, glasses, a turned head or a hand near the mouth can hide or fake movement; 10 frames a second can miss quick closures; "Looks fine" means no visible talking was found. It cannot tell what you said, only that the mouth moved. With the face clear in under 40% of the opening it says "Not sure" and scores nothing. Each prospect's own greeting is compared (the ones already voiced; a prospect without one is checked with the Voice-step fallback greeting, or not at all). At most 12 different greetings are compared in one check and the card says how many were left out; the mouth itself is read once. The summary is the worst prospect ("May look out of sync for 4 of 12 checked greetings") with the first few affected names. The scan runs on the page's main thread: it yields after every frame, shows progress and can be cancelled; in a software-rendering headless browser a 10 s window took about 7.7 s, each face read blocked the page for about 27 ms (worst about 100 ms), building the model once about 150 to 190 ms (see docs/video-outreach/IMPLEMENTATION.md, VO-09 follow-up). On a drawn, artificial mouth (a photograph with a modulated ellipse) the face model's jawOpen did not move, so the "May look out of sync" result has never been produced from a real face model.

## How to test
`npx vitest run tests/video-outreach/outreach/mouthCheck.vitest.test.js tests/video-outreach/outreach/mouthGreetings.vitest.test.js tests/video-outreach/components/MouthCheckSection.vitest.test.js`. Timing and the synthetic mouth clips: `scripts/e2e-outreach/vo09/perf.cjs`. Browser (a still portrait, no talking person): `scripts/e2e-outreach/recorder-vo09-mouth.cjs`. A person with real footage should check: does jawOpen follow speech on their face, with a beard, glasses and a side-on pose; do the thresholds (see IMPLEMENTATION.md, VO-09) give a sensible verdict on takes where they talk through the opening and takes where they stay silent.

## Used together (VO-09 integration)
Prospects whose own recorded name clip plays are not checked (not ok, not risky); the summary says how many were skipped. The advice buttons are wired in the studio: name card on, cover = hold a still (their picture on a website background), and open "Record the name yourself"; the paid lip-sync never has a button. The face-model consent is the one shared with the eye check and the still scan.
See `docs/video-outreach/IMPLEMENTATION.md`, section "VO-09 integration (A + B + C together)"; tests in `tests/video-outreach/outreach/vo09Integration.vitest.test.js`, browser proof `scripts/e2e-outreach-vo09/integration.cjs` (synthetic).

## Changing the recording or the greeting mid-check
A check belongs to the recording and the greetings it started on. If either changes while it runs, the outdated run is stopped (the face model is released), its state is cleared and the button is free for a new check; an old result never replaces a newer one. The check is advisory: it never blocks recording, generating or publishing.
