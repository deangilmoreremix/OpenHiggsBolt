---
name: Video Outreach - batch reliability (approved-only generation, per-prospect progress, retry, regenerate, pause and resume)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Generate & share step (Generate button, progress rows, Needs attention, prospect menu)
code:
  - apps/video-outreach/src/components/OutreachStudio.js
  - apps/video-outreach/src/lib/outreach/batchRun.js
  - apps/video-outreach/src/lib/outreach/prospectRetry.js
  - apps/video-outreach/src/lib/outreach/lipsync.js
  - tests/video-outreach/outreach/batchRun.vitest.test.js
  - scripts/e2e-outreach-vo10/batch.cjs
---

## What it does
Generating a campaign for many prospects is now steady and repeatable. Each prospect has its own progress row (website background, greeting voice, lip-sync when it is on, thumbnail; then ready, reused, failed or skipped). A prospect that fails (including one whose greeting could not be voiced) is listed with a Try again button that redoes only that prospect. Any prospect, even one that worked, can be regenerated on its own. Pause finishes the prospect it is on and holds; Resume continues, also after a closed tab. Nothing is ever sent from here: publishing the campaign makes the links, sharing them stays a separate step you do.

## Controls (Generate & share step)
- **Generate / Regenerate and republish**: when some prospects are approved in the Review card, only those are generated (the page says "Generating the N approved prospects; M skipped (why)"); the others keep the link they had. With nothing approved yet it generates everyone and says so. **Generate everyone instead** overrides the approved-only rule.
- **Pause / Resume** (`data-outreach-pause`, `data-outreach-resume`): Pause finishes the prospect being worked on, then holds; Resume continues. **Stop** (`data-outreach-stop`) still ends the run.
- **Resume banner** (`data-outreach-resume-banner`, `data-outreach-resume-run`, `data-outreach-discard-run`): after a reload, a paused or interrupted run is offered back; finished work is reused, nothing is made twice. Discard forgets the saved run.
- **Progress rows** (`data-outreach-progress-row`): one per prospect, during and after a run. Rows offer **Try again** (`data-outreach-retry-prospect`) for a failed prospect and **Regenerate** (`data-outreach-regenerate`) for any other.
- **Needs attention** (`data-outreach-attention-row`): lists failed website captures, failed greeting voices and failed lip-syncs, one row per prospect, each with **Try again**; **Try all the failed ones again** redoes only the failed prospects (the same path as Try again on a row, one cost question for all of them); every other prospect keeps their row, link, thumbnail and page tick.
- **Regenerate this video** in each prospect's menu in the Generated videos table.

- **A prospect that cannot be redone alone** (a regenerated greeting changes the lip-sync window every prospect shares, or the campaign was published before greetings were recorded): the run stops in plain words before anything more is paid. For a changed window, if every other prospect's published greeting is on record the studio asks first whether to remake everyone's lip-sync now (one paid lip-sync request per distinct greeting, no new speech); otherwise, or if you say no, a **Regenerate everyone** card (`data-outreach-regen-offer`, `data-outreach-regenerate-everyone`) shows the cost and runs the whole campaign through the caches. Nothing is published partly.

## Where in the app
Video Outreach > Generate & share. Needs the `video_outreach` purchase to generate; others see a read-only sample.

## Depends on
Nothing new: the same speech service, lip-sync request and storage the full run uses. Saved greetings (`draft.voiceCache`) and lip-sync clips (`draft.lipsyncCache`) are reused, so a retry, a regenerate or a resume only pays for what is genuinely new. A paid request (a speech request that is not saved yet and not the free local voice, or a lip-sync clip that is not saved) is asked first; a reused one is free. The run record is kept in this browser only (`outreach-batch-run:<owner>:<campaign>`): prospect ids, step states and short messages, no media or links. No database table, migration or entitlement change.

## How to test
`npx vitest run tests/video-outreach/outreach/batchRun.vitest.test.js`. Browser: `scripts/e2e-outreach-vo10/batch.cjs` against the built studio (see docs/video-outreach/IMPLEMENTATION.md, VO-10 slice A, for the evidence and its limits).
