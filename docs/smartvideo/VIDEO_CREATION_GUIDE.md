# Video creation guide

How a Video Outreach campaign video is made after recording: edit it, add captions and graphics, give it a personal greeting for each prospect, and generate one link per prospect. Every statement was checked against the source files at the end.

**Status:** implemented, not production-verified. Most of this flow has unit and simulated-browser tests only. Items the repository trackers mark "runtime-verified against stand-in data" are noted. Nothing was exercised on smartvid.app or go.smartvid.app (`docs/outreach/KNOWN_LIMITATIONS.md`, `docs/smartvideo/SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md`).

## What it does

The studio's steps are **Record, AI intro, Page, Prospects, Generate & share, Videos**. You record or upload one video, optionally edit it, optionally add a spoken greeting that says each prospect's name (an AI voice, optionally with lips synced), choose a landing page, import prospects, and press Generate. Generating publishes one campaign and one personal link per prospect. Nothing is emailed by the app: you copy links, use the mail-merge CSV, or open your own mail program.

## Where in the app

Studio tab bar > Video Outreach (`/studio/video-outreach`). Sold separately: without the purchase you only see a read-only sample, and the server rejects campaign calls with 403 `PAYMENT_REQUIRED`.

## Steps

1. **Record or upload.** See `VIDEO_RECORDING_GUIDE.md`. You can also upload a video file or select a video you made.
2. **Edit (optional).** The editor offers trim and cuts, adding a clip before or after, look controls (aspect: same as recording, 16:9, 1:1, 4:5, 9:16; rotate, flip, zoom, brightness, contrast, saturation, warmth, vignette), audio (volume, "louder", music), captions burned in (five styles), text, logos, animated stickers, a lower third, transitions, a background change (blur, a built-in image or colour), and an output quality (small file, standard, high). Press **Apply edits**. Edits are always rendered from the original recording, so changing one later replaces it.
3. **Captions.** "Make captions" transcribes the video in your browser with Whisper. The model downloads once after you agree and stays in the browser until you remove it. Captions can be corrected word by word and translated in the browser.
4. **Scenes and website backgrounds (optional).** An opening frame, closing frame, product, service and location scenes, and a brand overlay are timeline clips whose picture is filled per prospect. A prospect with no such picture simply does not get that clip. The presenter can also be placed over each prospect's website; website screenshots are captured when you generate.
5. **AI intro (optional).** Pick the kind of dynamic video: a greeting such as "Hi {{firstname}}!" (up to 70 characters), several detail variables, or the same recording for everyone with no AI voice. Choose a cloned voice (you must tick that it is your own voice and record a 10 to 60 second sample) or one of six stock voices. Optional lip-sync makes your mouth say each prospect's name.
6. **Page.** Apply a landing page template, edit the header, message and call-to-action button. The page editor is the Video Pages (Puck) editor.
7. **Prospects.** Import a CSV (columns matched by name: first name, last name, email, company, job title, website, address, background image, LinkedIn URL) or add contacts by hand. Maximum 500 prospects per campaign.
8. **Generate & share.** Confirmation tells you how many paid speech requests will be made (repeated names are voiced once). On success you get a campaign, a link per prospect, and (when enabled) a thumbnail per prospect. Outputs: copy link, mail-merge CSV, share pack zip. See `PERSONALIZED_THUMBNAIL_GUIDE.md` and `BULK_CAMPAIGN_GUIDE.md`.

## Limits

- 500 prospects per campaign (`MAX_CONTACTS`). Greeting 70 characters, page header 120, page message 500, button label 40.
- Lip-sync uses the finished video, so apply your edits first; the studio stops and tells you if edits are unapplied.
- Export uses a sandboxed runner built on Remotion with MP4 output. Remotion has its own company licence (see `FREE_API_LICENSE_MATRIX.md`).
- Unverified: the length and file-size ceiling of recordings that upload and render successfully; real rendering time. Not measured.
- Per-prospect greetings and lips are made at Generate time; the preview cannot show them.
- Optional noise reduction: Recorder > Settings > "Reduce background noise" (off by default) runs RNNoise on the device. In a synthetic test the noise between phrases dropped about 40 dB; noise under speech and real rooms were not measured. If the browser lacks AudioWorklet or WebAssembly the switch is disabled with the reason. "Test my microphone" does not use it.
- The page a prospect sees is drawn by the Video Pages watch page. Its behaviour for Outreach prospects was tested with fakes only.

## Browser support

- Tested: Chromium only.
- Not tested: Firefox, Safari.
- Local rendering and captions need WebAssembly and Web Workers; MP4 export prefers WebCodecs (the capability list says "without it, exports use the slower path or WebM"). Check "What this browser can do" in the editor.

## Free APIs and AI credits

| Step | Cost |
|---|---|
| Recording, trim, cuts, looks, captions (Whisper), caption translation, background change, thumbnails | Free, on your device. Whisper and translation models download once after you agree. |
| "Write with AI" suggestions and AI translation of text | One small text request on **your MuAPI key**. |
| Voice cloning and the per-prospect spoken greeting | Paid speech requests on **your MuAPI key** (Settings > API keys). One per distinct greeting. |
| Lip-sync | One paid MuAPI lip-sync request per distinct greeting, on top of the voice (the app's own text says about $0.05 each). Earlier results are reused. |
| Website screenshots and research | The shared research service and storage keep their own costs. |

Nothing paid starts until you confirm the cost prompt at Generate. Greetings voiced earlier are reused (same voice, language and words), so a retry pays only for new or failed ones.

## Source

`apps/video-outreach/src/components/OutreachStudio.js` (`addVideo`, `applyEdits`, `makeCaptions`, `generateCampaign`, `openRecorder`), `apps/video-outreach/src/lib/outreach/draft.js` (steps, limits, CSV mapping), `editTools.js`, `mediaTools.js`, `scenes.js`, `lipsync.js`, `contactQa.js`, `apps/video-outreach/src/lib/editor/remotion/exportClient.js`, `src/apps/video-outreach/VideoOutreachStudio.tsx`, `src/lib/outreach/gate.ts`, `docs/features/studio/video-outreach.md`, `docs/features/personalization/free-branded-render-and-ai-keys.md`, `docs/outreach/KNOWN_LIMITATIONS.md`, `docs/smartvideo/FREE_API_LICENSE_MATRIX.md`, `docs/smartvideo/LOCAL_AI_MODEL_INVENTORY.md`.

## Related: the Personalization window

A separate Personalization window (the "Personalize a video" modal) builds personalised videos from a business's website. Its "Render branded video" runs in the browser with no account and no paid request; "Generate with AI" uses your own MuAPI key (videos) or OpenAI key (images). Details: `docs/features/personalization/` (not re-verified in this guide).
