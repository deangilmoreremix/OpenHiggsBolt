# SmartDownloader feature audit (production, QA account, 2026-12-17)

Read-only walk of https://go.smartvid.app/studio/smartdownloader. Nothing was downloaded, transcribed, subscribed to or saved, and no key was entered.
The studio is called **SmartDownloader** in the menu. The VSL narration (S32_01) and the old tour still say "Media Hub". On production the tab shows the embedded downloader app (`/vidbee`), not the built-in OpenGrab panel (that one is off unless `MEDIA_DOWNLOADER=opengrab`).

| Area | What it does (seen on production) | Cost / key | Shown in the VSL today |
|---|---|---|---|
| Home > Add URL > Fetch | Paste one or more links. Fetch lists title, thumbnail, channel, length, and every format with size (checked with a CC-licensed video: 2160p to 1080p, Video and Audio tabs). One-Click Download toggle. | free | cut in v2.4 (was Fetch only) |
| Home > download queue | Start Download, progress rows. Files are stored on the SmartVid server. "Set up cookies" banner. | free (server storage) | no. Not run in this audit |
| Transcripts > From a file | Transcribe an audio or video file in the browser (model and language choice, optional WebGPU). The file stays on the computer. | free | no |
| Transcripts > server transcribe | Press Transcribe on a finished download (Whisper models on the server, first use downloads the model). Transcript page: player, speakers bar, info, searchable transcript, export TXT, MD, SRT, VTT, video with subtitles. | free | no. Needs a download first, not run |
| Transcripts > AI summary, Chat, Translate | Overview, Chapters, FAQ, mindmap, Bullet Points, Key moments, Quiz, Show notes, Social posts, Fact-check (web), Chat, Translate. | **needs the user's own OpenAI key** (billed by OpenAI), kept in the browser only | no. Not run |
| Subscribe | RSS subscriptions that auto-download new videos. Needs RSSHub set up. Empty on the QA account. | free, needs RSSHub | no |
| Tools | Video and audio tools that run in the browser, files not uploaded. | free | no |
| Settings | General (theme, language, One-Click Download), Metadata (filename styles, subtitles), Cookies (upload cookies.txt), Transcription (auto-transcribe, models, Whisper Tiny), Advanced (max downloads, proxy, notifications). | free | no |
| Docs and About | In-app user guide. About: engine yt-dlp 2026.12.12, "1000+ sites". | free | no |

Bare `.mp4` link (our own VSL file) returned "Failed to fetch video information"; a video-site link worked. Not retried.
Not checked: an actual download, server transcribe, AI tabs (all need a saved file or a key), subscriptions.
