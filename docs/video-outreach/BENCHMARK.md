# Benchmark: incomplete

The spec asks for a 100-site benchmark with cost and scale-to-zero evidence, and says to report the work incomplete if that is blocked. It is blocked, so **no benchmark result exists** and none is claimed.

## Why it was not run

- This build environment cannot reach the deployed discovery worker or Beam, and has no worker credentials. Deploying and running against 100 real sites needs your approval and your credentials.
- The worker in `services/scrapling-worker` was exercised only by its unit tests (profile extraction, authentication, cancel). It was not run against live sites here.
- The contract fixtures used by the app tests are shaped like the documented worker output. They are not real worker output.

## What exists instead (not a substitute)

- Unit and component tests for the app side, run with a fake client.
- A static-HTML extraction test for the worker.

## What a real run must record

100 distinct business sites across at least the eight verticals in the spec, run at each of quick, deep and complete depth, with: success rate, time per site, pages read, cost per site and per 100, worker idle shutdown time (scale to zero), cancel latency, and the number of facts with a source versus without. Until those are measured, the app shows no cost figure to the user.
