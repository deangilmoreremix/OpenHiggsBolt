# Parity: OpenHiggsBolt and remix-new-editor

| Item | OpenHiggsBolt (`main`, PR #401) | remix-new-editor (`develop`, PR #564) |
|---|---|---|
| Outreach opens the real Video Pages / Puck | Done, verified on a stand-in host (38/38) | **Not done**: the two studio copies have diverged; its native studio was not run in a browser |
| Personalization window from Outreach | Done (bridge), stand-in verified | Not done |
| 30-style thumbnail gallery with previews, QR card | Done, verified (50/50) | Ported; unit tests and build only |
| Thumbnail engine parity check | `npm run check:outreach-engine` (30 templates, 17 shared files identical) | Same script with `REMIX_NEW_EDITOR=<path>`; ids match |
| Openverse and Wikimedia stock | Personalized Images picker | Stock media browser |
| Video reply block | Done, Chromium 48/48 | **Not ported.** remix-new-editor has the same Puck editor (under the alias `@page-editor/core`), but its public pages send leads to the shared Supabase `lead-capture` edge function, which has no upload action. A port means a new upload route, the storage bucket, a playback link for the owner and a Leads-tab button there, and changing the shared edge function needs a redeploy that was not authorised |
| Production | Unverified (not deployed) | Unverified (not deployed) |
