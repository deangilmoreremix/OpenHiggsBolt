# Bulk campaign benchmark (SIMULATED)

**This is a synthetic benchmark. Nothing here was run against a real website, Beam, Supabase, a browser or the Video Pages service.**
It times only our own pure code (`apps/video-outreach/src/lib/outreach/bulkCampaign.js`, `prospectPage.js`, `engagement.js`) on
generated prospects with a simulated 2 ms worker step. Real research, thumbnail rendering, video generation and page creation take
seconds per prospect and are NOT measured, so these numbers say the bookkeeping is not the bottleneck and memory stays flat. They
say nothing about how long a real 500-prospect campaign takes, or whether the live services can take that load.

Reproduce: `node scripts/outreach-bulk-benchmark.mjs --write` (about a second, no network).

Environment: node v22.23.5, linux/x64. Settings: chunks of 10, 3 at a time, 250 ms pause between chunks
(the pause is counted, not waited), every 17th prospect fails once and is retried.

| prospects | stage | completed | failed then retried | throttle pauses (simulated, not waited) | run incl. simulated 2 ms steps (ms) | pure compute (ms) | largest saved run (KB) | CSV (KB) | heap growth (MB) |
|---|---|---|---|---|---|---|---|---|---|
| 30 | 30 | 30 | 2 | 2 | 26.9 | 2.8 | 3 | 5 | 0.6 |
| 100 | 100 | 100 | 6 | 9 | 82.4 | 2.4 | 11 | 18 | 0.8 |
| 250 | 250 | 250 | 15 | 24 | 204.6 | 6.2 | 27 | 45 | 0.9 |
| 500 | 500 | 500 | 30 | 49 | 425.4 | 12.8 | 54 | 90 | 3.1 |

## Reading the table

- **stage**: the staged limit used (30, 100, 250 or 500). The hard maximum is 500, the same as `MAX_CONTACTS`.
- **throttle pauses**: how many 250 ms pauses a real run would take. At 500 prospects that is about 49 pauses, roughly 12 s of pure throttling before any real work time.
- **largest saved run**: the run record kept in browser storage after each chunk holds ids and statuses only, so it stays small (54 KB at 500).
- **heap growth**: process memory difference around the run, rough and noisy (no forced garbage collection unless node is started with `--expose-gc`).

## What is not proven

- Real per-prospect research, thumbnail and page-creation time, rate limits and failure rates of the live services.
- Browser behaviour (storage limits, tab throttling, main-thread blocking) at 250 or 500 prospects.
- Whether the Video Pages contacts API accepts 500 contacts for one page in practice (the existing bulk page cap there is 200 per batch).
- The staged limits are a safety choice, not a measured capacity: raise a stage only after a real, supervised run at the stage below it succeeds.
