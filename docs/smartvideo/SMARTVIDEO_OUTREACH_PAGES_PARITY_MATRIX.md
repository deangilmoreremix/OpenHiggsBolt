# Parity: OpenHiggsBolt and remix-new-editor

| Item | OpenHiggsBolt (`main`, PR #401) | remix-new-editor (`develop`, PR #564) |
|---|---|---|
| Outreach opens the real Video Pages / Puck | Done, verified on a stand-in host (38/38) | **Not done**: the two studio copies have diverged; its native studio was not run in a browser |
| Personalization window from Outreach | Done (bridge), stand-in verified | Not done |
| 30-style thumbnail gallery with previews, QR card | Done, verified (50/50) | Ported; unit tests and build only |
| Thumbnail engine parity check | `npm run check:outreach-engine` (30 templates, 17 shared files identical) | Same script with `REMIX_NEW_EDITOR=<path>`; ids match |
| Openverse and Wikimedia stock | Personalized Images picker | Stock media browser |
| Video reply block | Done, Chromium 48/48 | **Not ported**: remix serves Video Pages through Netlify functions, so the route, storage bucket and lead hand-off must be re-written there |
| Production | Unverified (not deployed) | Unverified (not deployed) |
