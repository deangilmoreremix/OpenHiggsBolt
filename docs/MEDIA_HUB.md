# Smartvid Downloader (Smartvid Downloader desktop app, run as a web app)

Smartvid Downloader is **upstream's Smartvid Downloader desktop app** ([nexmoe/VidBee](https://github.com/nexmoe/VidBee), MIT) vendored in `apps/smartvid` and served to the browser, with upstream's layout and features, branded for SmartVideo GO. Every screen and feature is upstream's own code: downloads queue, transcript viewer with speaker labels, the AI skills
(Overview, Bullet Points, Mindmap, FAQ, translate, …), the AI Chat agent, RSS subscriptions and Settings.

**Fidelity check** (byte-for-byte against the upstream repo at commit `6542ebd`, measured before the app was renamed to Smartvid Downloader; the rename changed the name in text, package scopes and paths, nothing else): 520 of the 521 source files in the desktop app's `main`, `renderer` and `shared` folders are identical,
and `packages/`, `skills/` and `patches/` have zero differences. The one changed file is `src/renderer/src/lib/local-file-src.ts` (browsers can't load `file://` URLs, so media goes through the host's `/media` route).
Everything else added is in `apps/smartvid/apps/desktop/host/` (see `apps/smartvid/UPSTREAM.md`). Mounted at the **Smartvid Downloader** studio tab, as an iframe of `/smartvid`.


## Branding and Help
Users see **Smartvid Downloader** with the SmartVideo GO favicon (purple play mark). Links that pointed at vidbee.org (docs, the RSS guide, tools, supported sites) open the original **Smartvid Downloader Help** site at `/smartviddownloader-help/`
(sources `apps/smartvid/brand/help/*.md`, built by `apps/smartvid/brand/build-help.mjs` into the gitignored `public/smartviddownloader-help/` by `prebuild`; routed by `next.config.mjs` and `netlify.toml`). Upstream's promo cards, share buttons, GitHub and update buttons and the VidBee Cloud sign-in are removed; support is support@smartvid.app.
The About page keeps the MIT credit to nexmoe/VidBee. Edits are made directly in `apps/smartvid` (listed in `apps/smartvid/UPSTREAM.md`).

## Screenshots
`docs/media-hub-screenshots/media-hub/`: `{dark,light}-{home,transcript,subscribe,chat,settings,about}.png` and `downloads-live.png` (a live progress row). Titles, people, thumbnails and text are **invented demo data**
`docs/media-hub-screenshots/web-edition/`: `web-{home,transcripts,subscribe,tools,guide,settings,about}.png`, the web edition (`apps/smartvid/apps/web`) with its own API service (`SMARTVID_API_URL_INTERNAL` pointing at `apps/smartvid/apps/api`) and no downloaded media. Nothing in them is seeded.
(`apps/smartvid/apps/desktop/host/demo/`: seeded downloads and transcript, a throttled local download, local RSS feeds, a stand-in AI provider); server paths are masked.
Regenerate: `demo.sh . <data dir> 3301`, then `capture-set.cjs http://localhost:3301/smartvid/ <out dir>` (set `PLAYWRIGHT_MODULE` to a Playwright that matches your browser).

## Run it
Needs yt-dlp, ffmpeg/ffprobe and node on the server, and pnpm 11.
```bash
npm run smartvid:install     # pnpm install (Electron binary download skipped)
npm run smartvid:setup       # links the server's yt-dlp / ffmpeg / ffprobe / node into apps/smartvid/apps/desktop/resources
npm run smartvid:build       # esbuild (main process + workers) + Vite (renderer), base path /smartvid
npm run smartvid:start       # SMARTVID_PORT=3300 SMARTVID_DATA_DIR=… SMARTVID_DOWNLOAD_DIR=…  (optional: SMARTVID_HOST, SMARTVID_BASE_PATH)
# Next.js app: SMARTVID_WEB_URL=http://127.0.0.1:3300 SMARTVID_ALLOWED_USERS="<clerk user id or email>,…"
```

## Access control (important)
Upstream Smartvid Downloader is single-user and has no login; it can browse server folders, change its download directory and run an AI agent with tools.
The host server is therefore only reachable through `app/smartvid/[[...path]]/route.ts` → `lib/smartvid/gate.mjs` (Clerk). Everything except the built static assets requires a signed-in, allow-listed user
(`SMARTVID_ALLOWED_USERS`, user id or email; unset = every signed-in user when `SMARTVID_PER_USER=1`, nobody otherwise). With `SMARTVID_PER_USER=1` each user has a private library; otherwise all allowed users share one library, queue, AI provider key and agent history.
The bridge binds to 127.0.0.1 by default; expose it only through the gate.

## What differs from the Electron app
No window chrome, tray, dock, auto-update or OS protocol handlers; local-path drag-and-drop becomes browser file drop (uploaded to the server); Smartvid Downloader Cloud sign-in, analytics and crash reporting are removed.
Upstream's custom `smartvid://` / `agent-artifact://` URLs (cached thumbnails, chat artifacts) are served through the host's `/protocol/…` route using the handlers upstream registered.
Upstream's Content-Security-Policy is kept as shipped (`SMARTVID_CSP_IMG_SRC` can extend its image sources, used only for the demo). Needs a long-running Node host (not serverless).
Transcription models and yt-dlp updates download from the internet on first use.

## Tested
In a real browser through the access gate: add URL → download → transcript with speakers → AI skill via upstream's runner; Chat, Subscribe, Settings and About load without errors.
Real speech models and a real AI provider were not available in the sandbox (upstream's fake transcription backend and a stand-in provider were used). `npm run test:smartvid-gate` covers the gate.

## Everything upstream ships is vendored
`apps/smartvid/apps/` now holds all of upstream's apps, unmodified: `desktop` (served here), `api` (REST/Nitro), `web` (the upstream web edition), `cli` and `extension` (browser extension), plus
upstream's `docker-compose.yml` and `biome.json`. Root scripts: `build:api|web|cli|extension`, `start:api|web`. All of them build with zero errors. The `dist/`, `.output/`, `.wxt/` build folders are gitignored.

## Browser backend (round trips the desktop app does natively)
The host bridges Electron-only calls to the browser instead of stubbing them:
- **File / folder pickers**: `dialog.showOpenDialog` opens a browser file picker; the file is uploaded and the server path is returned to upstream's code. Folder picking uses a server-side folder browser.
- **Drag and drop**: dropped `File`s are uploaded when an IPC call uses them.
- **Exports** (transcripts, subtitles, …): `showSaveDialog` writes under the data dir and the browser downloads the file.
- **Open file/URL, clipboard, notifications, message boxes**: routed to browser equivalents (new tab, Clipboard API, Notification API, modal).
- **CLI**: upstream's CLI connects to the host through upstream's automation descriptor and creates tasks.

## Standalone use and Docker
`SMARTVID_ACCESS_TOKEN` gates the bridge when it is run without the Next/Express gate (`?token=` once, then a cookie; Bearer also works). The server refuses to listen on a non-loopback address
without a token (or `SMARTVID_ALLOW_OPEN=1`). `apps/desktop/host/docker/` has a Dockerfile and compose file; **they have not been built or run**.

## Not ported
**PDF export** of chat responses (printing a document to PDF needs a real browser engine on the server, which the host does not ship): choosing it fails with a clear message; export Markdown instead, or use the browser's Print, then Save as PDF.
Share-image / diagram capture (`main/lib/share-capture-window.ts`) needs Electron's offscreen rendering and is not available. Not exercised here (no internet in the sandbox): real speech models, a real AI provider,
real video sites, Docker.

## Colour scheme and light / dark mode
Upstream's layout and components are unchanged; only its design tokens are re-coloured with this app's palette (cyan #22d3ee on dark, #0e7490 on light), in **both** a light and a dark mode, and its buttons are outlined like the rest of this app's studios
(`host-theme.css`, the button patches and the title-bar toggle `host-theme-toggle.tsx`, all listed in `apps/smartvid/UPSTREAM.md`). Modes follow upstream's own *Settings → Theme* (Light / Dark / System), and Smartvid Downloader's own title bar has a button that cycles Light → Dark → System (top right, next to the page's actions; it saves the same `theme` setting, which is shared by everyone using the same library). Default: dark. The host pages (Smartvid Downloader tab) carry no theme controls of their own.
Screenshots: `docs/media-hub-screenshots/media-hub/{dark,light}-*.png`. Regenerate the vendored copy with: `HOST_THEME=1 PRIMARY='#22d3ee' PRIMARY_SOFT='rgb(34 211 238 / 0.12)' PRIMARY_LIGHT='#0e7490' PRIMARY_SOFT_LIGHT='rgb(14 116 144 / 0.10)' python3 vendor.py apps/smartvid`


## OpenGrab downloader (optional, replaces the iframe when enabled)
Set `MEDIA_DOWNLOADER=opengrab` (with `MEDIA_WORKER_SECRET`; the worker's address comes from the Supabase `service_endpoints` registry, not an env var) and the tab shows a native downloader (Quick Download, Clip, History) backed by the shared
`opengrab-worker` instead of the vendored iframe above. The routes are `app/api/media-download/*` (Clerk session, per-user rate limits, a fixed allow-list of calls); the worker is only ever
called server to server. With the variable unset nothing changes. See `docs/features/studio/media-downloader-opengrab.md`.

## Subscribing to YouTube channels
Tested with a real channel (in the sandbox, through its proxy): the feed address `https://www.youtube.com/feeds/videos.xml?channel_id=UC…` works, and `youtube.com/channel/UC…` is turned into it by `packages/subscriptions-core/src/feed-resolver.ts`. Upstream turned `@name` links into `?user=name`, which YouTube does not accept for handles, so those subscriptions stayed empty. This copy is fixed directly: `upgradeYouTubeHandleFeed` (feed-resolver.ts), called from `SubscriptionsApi.add` (api.ts), looks the channel up once and stores the `channel_id` feed (falling back to the handle feed if the lookup fails). Checked with `@Menace_Sports` -> `UCOO3enk-E3sOUrsKU3td7tA`. Subscriptions created before the fix stay empty: remove and add them again. A listed video can still be refused with "Sign in to confirm you're not a bot"; a cookies file (Settings -> Cookies) is the usual fix.
