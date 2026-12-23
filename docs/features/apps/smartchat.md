---
name: SmartChat (studio)
area: apps
status: planned
added: 2026-12-17
pr: deangilmoreremix/OpenHiggsBolt
route: Studio > Finish > Edit > SmartChat (/studio/smartchat)
code:
  - components/SmartChatStudio.jsx
  - components/SmartChatStudio.test.jsx
  - components/StandaloneShell.js
  - components/studioMenuGroups.js
  - middleware.js
  - apps/openchatcut/SMARTVIDEO-CHANGES.md
  - apps/openchatcut/src/skins.ts
  - apps/openchatcut/src/smartchat-buttons.css
  - apps/openchatcut/beam.yaml
  - apps/openchatcut/BEAM_DEPLOY.md
---

## What it does
SmartChat is a chat-driven video editor (upstream: OpenChatCut, AGPL-3.0-or-later). The user describes the edit, the agent works on a
timeline, and the user can also cut, trim, caption and export by hand. It sits in the Edit section of the Finish menu.

## Where in the app
Studio > Finish > Edit > SmartChat. The tab frames the editor; the editor itself is `apps/openchatcut`.

## Look and feel
`apps/openchatcut` is the upstream app with SmartVideo GO's look: near-black surfaces, zinc text and the electric cyan `#22d3ee` accent
(the `smartchat` skin in `src/skins.ts`, the default). Buttons are outline-only, like the rest of the app: transparent surface, thin border,
cyan text and a 2px cyan left edge on the primary action, a neutral border that brightens on hover, 10px radius, faint glow, 0.98 press and a
focus ring (`src/smartchat-buttons.css`). Every edit to the vendored app is listed in `apps/openchatcut/SMARTVIDEO-CHANGES.md` and must be
re-applied when upstream is updated. The tab's own buttons (`components/SmartChatStudio.jsx`) follow the same design.

## Status: not hosted yet
The editor is a Vite app with a Node server (project store, agent, export) and root-relative URLs for its models and fonts, so it cannot be
served under a path of this app. It needs its own origin, like SmartAgentSDR and SmartSales AI. Until `NEXT_PUBLIC_SMARTCHAT_URL` is set, the
tab says "SmartChat is not available yet" and loads nothing. Hosting on Beam is prepared but not deployed: `apps/openchatcut/BEAM_DEPLOY.md` has the exact commands and
`apps/openchatcut/beam.yaml` records the settings. Not decided yet: whether SmartChat is gated by an entitlement, and how a signed-in customer reaches their own workspace there.

## Depends on
- `NEXT_PUBLIC_SMARTCHAT_URL`: https origin of the hosted editor (http only for localhost). `middleware.js` adds it to the CSP `frame-src`.
- The editor's own server for projects and the agent (Beam, later). The agent needs the customer's own model key inside the editor.
- Node 24 to build `apps/openchatcut` (`package.json` engines); checks so far ran on Node 22. `npm install --replace-registry-host=always`
  where `registry.npmmirror.com` (28 lockfile URLs) is not reachable.

## Known gaps
- Fonts missing from the vendored tree: `IoskeleyMono-*.woff2` and nine Chinese caption display fonts (they fall back to defaults).
- About 100 dictionary strings still say "OpenChatCut" in body copy.
- Not tested with a live backend: agent chat, real export, media upload.

## How to test
1. `cd apps/openchatcut && npm install --ignore-scripts --replace-registry-host=always && npx tsc -b && npx tsx src/skins.verify.ts && npx vite build -c config/vite.config.ts`
2. `npx vitest run components/SmartChatStudio.test.jsx tests/studio-menu-groups.vitest.test.ts`
3. With no `NEXT_PUBLIC_SMARTCHAT_URL`, open Studio > Finish > Edit > SmartChat: the "not available yet" message shows.

## Upstream sync (December 2026)

The editor was brought up to upstream OpenChatCut `bc6aaaf`, 37 commits after 0.2.18. New in SmartChat: a product library
(reusable selling points and photos), planar tracking with four-corner screen replacement, multicamera waveform sync,
music fitting to the last shot, network and cloud media import, and parallel specialist reviews. The Product library
dialog was opened and checked in a browser; the others pass their code checks but were not exercised in a browser.
The sync also fixed a hosting problem: upstream now requires the request Origin to match the socket's protocol, which
would have refused saves behind Beam's proxy, so the configured editor URL's protocol is expected instead. Every edited
file is listed in `apps/openchatcut/SMARTVIDEO-CHANGES.md`.

## Help tooltips

Hover or keyboard-focus any control in the SmartChat editor to see a small card that says what it does and how to use it,
for example the timeline tools, Properties sliders, the Library tabs, Settings sections and the Product library fields.
The card is an outline in the SmartVideo GO cyan, like the buttons. Press Escape to dismiss it.

- **Where the words live:** `apps/openchatcut/src/help/entries/`, one `what` and one `how` per control. To add help for a
  new control, add an entry under its lower-case label. Details are in `apps/openchatcut/SMARTVIDEO-CHANGES.md`.
- **Language:** the cards are English. In another interface language the controls keep their labels but show no card yet.
- **Checked:** every visible control on the dashboard, the editor panels, Properties and the main dialogs was hovered in a
  real browser and showed a card. Controls on screens I could not reach (for example the new screen-replacement and
  multicamera dialogs) were not checked individually.
