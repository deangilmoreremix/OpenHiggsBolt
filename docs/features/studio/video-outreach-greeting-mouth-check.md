---
name: Video Outreach - greeting vs mouth check (Checks)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt (VO-09 gap C, number pending)
route: Video Outreach > Record step > Checks > Eye contact in your recording > Greeting vs mouth
code:
  - apps/video-outreach/src/lib/outreach/mouthCheck.js
  - apps/video-outreach/src/lib/recorder/mouthScan.js
  - apps/video-outreach/src/components/outreach/MouthCheckSection.js
  - apps/video-outreach/src/components/outreach/EyeContactReport.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - tests/video-outreach/outreach/mouthCheck.vitest.test.js
  - tests/video-outreach/components/MouthCheckSection.vitest.test.js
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
It is a guide. The numbers come from the face model's jawOpen, mouthClose, mouthFunnel and mouthPucker scores, scaled per take (the model's jawOpen peaks only about 0.18 when talking). The thresholds are starting points and **have not been tried on real talking faces**. A beard, glasses, a turned head or a hand near the mouth can hide or fake movement; 10 frames a second can miss quick closures; "Looks fine" means no visible talking was found. It cannot tell what you said, only that the mouth moved. With the face clear in under 40% of the opening it says "Not sure" and scores nothing. The greeting used is the one made on the Voice step; prospects with a longer or shorter name are not each checked.

## How to test
`npx vitest run tests/video-outreach/outreach/mouthCheck.vitest.test.js tests/video-outreach/components/MouthCheckSection.vitest.test.js`. Browser (a still portrait, no talking person): `scripts/e2e-outreach/recorder-vo09-mouth.cjs`. A person with real footage should check: does jawOpen follow speech on their face, with a beard, glasses and a side-on pose; do the thresholds (see IMPLEMENTATION.md, VO-09) give a sensible verdict on takes where they talk through the opening and takes where they stay silent.
