# Interactive video guide

How to add timed buttons, hotspots, chapters, questions, in-video forms, end screens, branching clips, playlists, a clickable transcript, speed control and Picture-in-Picture to the video on a published Video Page. Checked against the source files at the end.

**Status:** implemented but **partial in the editor**. The player supports all of it. There is no visual timeline for authoring: cues, branching and playlists are typed as JSON into advanced text boxes in the page editor. Per `docs/video-pages/IMPLEMENTATION_PROGRESS.md`: timed buttons, hotspots, timed forms, chapters, end screens, playlist, Picture-in-Picture and playback controls are "partially working" (run in real Chromium against a stand-in backend); the transcript, questions and branching are "implemented, not verified" (unit and simulated-browser tests only). Nothing was tested on production, Firefox or Safari.

## What it does

The page's video player can show, at times you choose:

| Cue type | What the visitor sees |
|---|---|
| `cta` | A button on the video. A link, mailto:, tel: or a `#anchor` on the page. |
| `hotspot` | A clickable point at an x/y position (0 to 1). Each is also a real button in a labelled list, so keyboard and screen-reader users reach it. |
| `form` | A small form with a single email box that pauses the video, with "Send and keep watching" and "Skip". The lead is saved with the message "Video form: <label>". |
| `question` | A text box, up to 6 answer buttons, and an optional required consent tick box. The answer is saved as a lead. |
| `chapter` | An entry in a chapter list that seeks the video. |
| `end` | Shown when the video ends (an end screen). "Watch again" is always offered. |

Also: a **branching** set of clips (choices jump to another clip), a **playlist** of clips, a **clickable transcript** from WebVTT text, a **speed menu** (0.75, 1, 1.25, 1.5, 2), **Picture-in-Picture**, and optional extra **quality choices** (renditions of the same video). A video with none of these set plays as before; the older single timed button keeps working and becomes a cue automatically.

## Where in the app

Video Pages page editor (open from "Add to Video Page" on any studio result, or Video Pages > My pages), then the video slot's fields on any design with a video card. The fields are labelled: "Interactive moments", "Choose-your-path clips", "Playlist of clips", "Speed menu and Picture-in-Picture", "Clickable transcript", "Transcript (paste WebVTT or upload a .vtt file)", and "Quality choices".

## Steps

1. Create a page with a video and open the video card's fields.
2. For timed items, paste a JSON list into "Interactive moments". Example shape: `[{"type":"cta","start":5,"label":"Book a call","action":{"kind":"link","value":"https://example.com"}}]`. `action.kind` is `link` (https, mailto, tel), `scroll` (a `#anchor`) or `seek` (seconds). A question can add `"choices":["A","B"]`, `"consent":"text"` or `"answer":"none"`.
3. For branching, paste `{"start":"a","nodes":[{"id":"a","title":"...","url":"https://.../a.mp4","choices":[{"label":"...","to":"b"}]}]}`. For a playlist, a list of `{"title","url"}`.
4. For a transcript, paste WebVTT, or upload a `.vtt`, and set "Clickable transcript" to Yes.
5. Set "Speed menu and Picture-in-Picture" to Yes to show those controls under the video.
6. Publish. Items that do not validate are silently dropped by the player, so preview the page and test each cue.

## Limits

- At most 24 cues per video. Label 80 characters.
- Branching: at most 12 clips and 4 choices per clip; every clip must be an https video file (`.mp4`, `.webm`, `.mov`, `.m4v`) and reachable from the first clip; loops are rejected unless the choice is marked `restart` back to the first clip. If the graph is invalid, branching is not shown.
- Playlist: at most 12 clips, https video files only.
- Questions: up to 6 choices (60 characters each), answers up to 500 characters, at most 12 saved keys per lead. Saved through the page's lead route (`lead-form`), so answers appear in the Leads tab. Server-side storage of those answers was **not tested against a real database**.
- Cue times are clamped to the video's length when that length is known. A cue with no `end` stays up once reached; an `end` time removes it.
- Quality choices are a list you type (`720p | https://...`, up to 6 lines); the player does not create renditions for you.
- Hotspots and the timed button stay under the picture on narrow screens so they never cover each other.
- Interaction events (cue shown, answer, branch, chapter use) are sent to the page's tracker. Whether they appear in Analytics depends on the interactions migration; see `ANALYTICS_GUIDE.md`.

## Browser support

- Picture-in-Picture is detected and the button is shown only where the browser and the video allow it. It must be started from a click.
- **HLS (`.m3u8`):** Safari and iOS play it natively; elsewhere the player loads hls.js (Apache-2.0) on demand, only for pages that really have an HLS video, with one retry and one recovery before showing "This video could not be played." Verified in Chromium with the hls.js path forced (28/28). Not verified in Safari or Firefox.
- Reduced motion is honoured when the visitor prefers it.
- Tested: Chromium. Not tested: Firefox, Safari.

## Free APIs and AI credits

- No AI credits. Cues, branching, transcripts, speed and Picture-in-Picture run in the visitor's browser (HTMLVideoElement, TextTrack, Picture-in-Picture API).
- Subtitle files must come from the app's own uploads or origin; other hosts are blocked by the Content Security Policy.
- Saving answers and forms uses the Video Pages lead route and your storage.

## Source

`src/lib/landingPages/enhance/interactive.js` (cue model, limits, branching validation, playlists, transcript parsing, Picture-in-Picture helpers), `src/lib/landingPages/puck/interactiveLayer.jsx`, `src/lib/landingPages/puck/components.jsx` (video player), `src/lib/landingPages/puck/slotFields.js` (editor fields), `src/lib/landingPages/puck/hlsSource.js`, `docs/video-pages/IMPLEMENTATION_PROGRESS.md` (VP-057 to VP-068 status), `docs/smartvideo/SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md` (section K).
