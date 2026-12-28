---
name: SmartChat (studio)
area: apps
status: planned
added: 2026-12-17
pr: deangilmoreremix/OpenHiggsBolt
route: Studio > Finish > Edit > SmartChat (/studio/smartchat), /smartchat-demo (public demo)
code:
  - components/SmartChatStudio.jsx
  - components/SmartChatStudio.test.jsx
  - components/SmartCutSignOut.jsx
  - app/api/smartcut/session/route.ts
  - app/layout.js
  - src/lib/smartcutSession.js
  - apps/openchatcut/hosted/gate.mjs
  - tests/smartcut-session-route.vitest.test.ts
  - tests/smartcut-studio.vitest.test.tsx
  - components/StandaloneShell.js
  - components/studioMenuGroups.js
  - middleware.js
  - apps/openchatcut/SMARTVIDEO-CHANGES.md
  - apps/openchatcut/src/skins.ts
  - apps/openchatcut/src/smartchat-buttons.css
  - apps/openchatcut/beam.yaml
  - apps/openchatcut/BEAM_DEPLOY.md
  - app/smartchat-demo/page.tsx
  - public/smartchat/header.webp
  - src/smartchat/SmartChatDemo.tsx
  - tests/smartchat-demo.vitest.test.tsx
  - supabase/migrations/20261224000000_reserve_smartchat_demo_slug.sql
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

## Sign-in, privacy and pause
The editor is a Vite app with a Node server and root-relative URLs, so it cannot be served under a path of this app. It runs on its own
origin, behind a sign-in gate (`apps/openchatcut/hosted/`) that starts one editor per user, so each customer sees only their own projects,
media, keys and jobs.

- The tab asks `POST /api/smartcut/session` for the sign-in address and a one-use token, only when it is opened. It frames the address
  (`/_gate/exchange`) and gives the token to that page by postMessage. The token is never in an address, because whoever can choose the
  address of a frame on the site could then sign their own editor in there. Published pages (`/p/...`) may not frame the editor at all. Paid users only: the super user, or a purchase row
  whose status is `active` or `lifetime` with at least one entitlement. Base SmartVideo GO access (every free account) is not enough.
  401 asks the viewer to sign in, 403 shows the upgrade window (it sells SmartVideo GO), 503 says it is not available yet.
- The editor is taken out of the page after 5 minutes hidden or 15 minutes without input (not while an export or upload runs), and the tab
  shows `SmartCut is paused` with `Resume`. This lets the Beam server scale to zero.
- One person can use the editor at a time; a second one is told that it is busy. Each has 1 GB, and an editor that writes past it is
  stopped. Outside coding agents (MCP) cannot connect.
- The editor opens only in the tab's frame. As a browser tab of its own it is refused: all customers' editors share one address, and a
  tab could reach into another customer's frame. So links in the editor that open a result in a new tab show the refusal.
- Signing out, or changing account, ends the editor's session even when SmartChat is closed (`components/SmartCutSignOut.jsx`).

Hosting: `apps/openchatcut/BEAM_DEPLOY.md` has the exact commands and `apps/openchatcut/beam.yaml` records the settings. The gate has not
been deployed yet.

## Depends on
- `SMARTCUT_URL`: https address of the hosted editor, server only. `middleware.js` adds it to the CSP `frame-src`.
- `SMARTCUT_SSO_SECRET`: at least 32 characters, server only, the same value as the Beam secret.
- `NEXT_PUBLIC_SMARTCHAT_URL`: local development only (the editor framed directly, without sign-in; default `http://localhost:5199`).
- The agent needs the customer's own model key, saved inside the editor.
- Node 24 to build `apps/openchatcut` (`package.json` engines); checks so far ran on Node 22. `npm install --replace-registry-host=always`
  where `registry.npmmirror.com` (28 lockfile URLs) is not reachable.

## Known gaps
- Fonts missing from the vendored tree: `IoskeleyMono-*.woff2` and nine Chinese caption display fonts (they fall back to defaults).
- About 100 dictionary strings still say "OpenChatCut" in body copy.
- Not tested with a live backend: agent chat, real export, media upload.

## How to test
1. `cd apps/openchatcut && npm install --ignore-scripts --replace-registry-host=always && npx tsc -b && npx tsx src/skins.verify.ts && npx vite build -c config/vite.config.ts`
2. `npx vitest run components/SmartChatStudio.test.jsx tests/smartcut-studio.vitest.test.tsx tests/smartcut-session-route.vitest.test.ts tests/studio-menu-groups.vitest.test.ts`
3. With no `SMARTCUT_URL`, open Studio > Finish > Edit > SmartChat signed in: the "not available yet" message shows.
4. `cd apps/openchatcut && node --test "hosted/*.nodetest.mjs"`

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

## Public demo (/smartchat-demo)

A public, no-sign-in demo page designed like the SmartSocial demo (`/smartsocial-demo`): the same page layout, scoped CSS, tabs, banner and "Open / About"
buttons, in this app's cyan with outline-only buttons. It has four working samples on made-up data: **Chat to edit** (nine messages build a short
video step by step on a sample timeline), **Cut the silences** (choose the shortest pause to cut and remove the silences), **Review team** (tick the
edits you want and apply them in one step) and **Product library** (tick selling points and see the message the agent would receive). Nothing is
uploaded, edited, generated or exported, and it makes no network call.

The chat replies, tool names and numbers come from real runs of the editor with an OpenAI model on a 24 s talking clip with two 2.5 s pauses and a
6 s b-roll clip (silences 24.0 s to 18.97 s, b-roll at 2x 6 s to 3 s, a 9:16 1080 by 1920 project and an MP4 export of about 22 s).
`src/smartchat/SmartChatDemo.tsx` is identical to `remix-new-editor/src/components/smartchat-demo/SmartChatDemo.tsx` (a test compares them when both
checkouts sit side by side). `smartchat-demo` is a reserved landing-page slug (migration `20261224000000_reserve_smartchat_demo_slug.sql`, not applied by the code
change) and the page is listed in the sitemap.

The page opens with an AI-generated header image (`public/smartchat/header.webp`, cyan, made with ElevenLabs `gpt-image-2.5-sunburst`, no text in the picture; the title is written in the page, over the picture). It is shown top-aligned so the preview frame at the top of the artwork is not cut off. HB's studio cards are text and icons, so the picture is used only on this page.

The recorded walkthrough at `/demos/smartchat` shows `apps/openchatcut` run locally with scripted sample replies in place of a model
(`e2e/marketing-demos/studios/smart-captures.cjs`, `smart-fake-model.cjs`). Re-record it once the editor is hosted and run with a live model.

Test: `npx vitest run tests/smartchat-demo.vitest.test.tsx src/lib/landingPages/__tests__/serverPublish.test.js`.
