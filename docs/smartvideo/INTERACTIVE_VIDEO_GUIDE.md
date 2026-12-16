# Interactive video guide

How to add timed buttons, hotspots, chapters, questions, in-video forms, end screens, branching clips, playlists, a clickable transcript, speed control and Picture-in-Picture to the video on a published Video Page. Checked against the source files at the end.

**Status:** implemented, with a **visual editor for timed moments** (cues) and **JSON boxes for branching and playlists**. The player supports all of it. Timed moments are authored on a timeline inside the video section's fields; the same JSON stays under "Advanced (JSON)". Branching clips and the playlist are still typed as JSON in advanced text boxes. Per `docs/video-pages/IMPLEMENTATION_PROGRESS.md`: timed buttons, hotspots, timed forms, chapters, end screens, playlist, Picture-in-Picture and playback controls are "partially working" (run in real Chromium against a stand-in backend); the transcript, questions and branching are "implemented, not verified" (unit and simulated-browser tests only). Nothing was tested on production, Firefox or Safari. `scripts/e2e-video-pages/features-interactive-verify.cjs` (browser verification of questions, branching, playlist and transcript).

## What it does

The page's video player can show, at times you choose:

| Cue type | What the visitor sees |
|---|---|
| `cta` | A button on the video. A link, mailto:, tel: or a `#anchor` on the page. |
| `hotspot` | A clickable point at an x/y position (0 to 1). Each is also a real button in a labelled list, so keyboard and screen-reader users reach it. |
| `form` | A small form with a single email box that pauses the video, with "Send and keep watching" and "Skip". The lead is saved with the message "Video form: <label>". |
| `question` | A text box, or up to 6 answer choices, and an optional required consent tick box. The video **pauses** while the question is open and carries on when the answer is sent. The answer is saved as a lead. |
| `chapter` | An entry in a chapter list that seeks the video. |
| `end` | Shown when the video ends (an end screen). "Watch again" is always offered. |

Also: a **branching** set of clips (choices jump to another clip), a **playlist** of clips, a **clickable transcript** from WebVTT text, a **speed menu** (0.75, 1, 1.25, 1.5, 2), **Picture-in-Picture**, and optional extra **quality choices** (renditions of the same video). A video with none of these set plays as before; the older single timed button keeps working and becomes a cue automatically.

## Where in the app

Video Pages page editor (open from "Add to Video Page" on any studio result, or Video Pages > My pages), then the video slot's fields on any design with a video card. The fields are labelled: "Interactive moments" (the timeline editor), "Choose-your-path clips", "Playlist of clips", "Speed menu and Picture-in-Picture", "Clickable transcript", "Transcript (paste WebVTT or upload a .vtt file)", and "Quality choices".

## Steps

1. Create a page with a video and open the video card's fields.
2. For timed items, use "Interactive moments": click the strip to choose a time, pick a type (button, hotspot, form, question, chapter, end screen) and press "Add at playhead". Select a bar to edit its text, link (`https`, `mailto:`, `tel:`), `#anchor` or seek time, and its start and end seconds. Drag a bar to retime it and its edges to resize; click the preview to place a hotspot; with a bar focused, Arrow Left/Right moves it by 0.1 s (Shift: 1 s, Alt: the end). The text under "Advanced (JSON)" is the same data and can still be edited by hand, for example `[{"type":"cta","start":5,"label":"Book a call","action":{"kind":"link","value":"https://example.com"}}]`. `action.kind` is `link` (https, mailto, tel), `scroll` (a `#anchor`) or `seek` (seconds). A question can add `"choices":["A","B"]`, `"consent":"text"` or `"answer":"none"` (choices are typed as lines in the editor; consent has its own box).
3. For branching, paste `{"start":"a","nodes":[{"id":"a","title":"...","url":"https://.../a.mp4","choices":[{"label":"...","to":"b"}]}]}`. For a playlist, a list of `{"title","url"}`.
4. For a transcript, paste WebVTT, or upload a `.vtt`, and set "Clickable transcript" to Yes. With no pasted text it is built from the subtitles file instead.
5. Set "Speed menu and Picture-in-Picture" to Yes to show those controls under the video.
6. Publish. The player still drops a moment that does not validate (for example a button with no safe link). The editor marks such a bar with "!", says why under its fields, and counts them in the status line, so you see it before publishing. Branching and playlist JSON are not checked in the editor: preview the page and test them.

## What the visitor experiences (checked in Chromium)

- **Questions:** the video pauses when the question appears, and pauses again if the visitor seeks back to it. Sending with no answer, or without a required consent tick, is refused with a message and nothing is saved. A sent answer is saved as one lead (the answer under the question's words, `Consent: Yes` when asked, and the message "Video question: <label>"); the button then reads "Sent" and the video resumes. A question marked `"answer":"none"` (text plus Continue) does not pause. There is no scoring: a "right" and a "wrong" choice are just two different recorded answers, and an answer cannot route to a different clip (use branching for that).
- **Branching:** the first clip plays; at its end the choices and "Watch again" appear. A choice switches the video to that clip and plays it. "Watch again" on a clip that has choices replays that clip; on the last clip of a path it starts again from the first clip. "Start over" (the only way a loop is allowed) returns to the first clip. Choices appear at the end of a clip, not part way through.
- **Playlist:** the clips are listed under the video (current one marked). At the end of a clip the end screen offers "Up next: <title>", which plays the next clip by itself. There is no timer that advances on its own, and no separate previous button: choose an earlier clip in the list. "Watch again" on the last clip starts from clip 1.
- **Transcript:** each line is a button that seeks to its time; the line being spoken is highlighted as the video plays, and the highlight moves back when the visitor seeks back. Arrow keys, Home and End move between lines and Enter seeks. The subtitles file becomes a real captions track (served from a same-origin copy) and, with the transcript switched on, also feeds the transcript.
- **Cues and seeking:** everything is worked out from the playhead, so seeking forward into a window shows a cue, seeking past its end time removes it, and seeking back removes later cues and brings earlier ones back. A cue is counted as shown once per visit however many times it comes back.
- **Replay:** "Watch again" returns to the start, hides the end screen, and re-arms timed buttons and the in-video form (a skipped form opens again).
- **Phone width (390 px):** the timed button and questions sit under the picture, and choices, playlist and transcript fit the screen with no sideways scrolling.

## Limits

- At most 24 cues per video (the editor stops adding at 24). Label 80 characters. Times are rounded to 0.1 s.
- Branching: at most 12 clips and 4 choices per clip; every clip must be an https video file (`.mp4`, `.webm`, `.mov`, `.m4v`) and reachable from the first clip; loops are rejected unless the choice is marked `restart` back to the first clip. If the graph is invalid, branching is not shown.
- Playlist: at most 12 clips, https video files only.
- Questions: up to 6 choices (60 characters each), answers up to 500 characters, at most 12 saved keys per lead. Saved through the page's lead route (`lead-generator`), so answers appear in the Leads tab. Storage was checked against the stand-in database only, **not a real database**; the Leads tab itself was not re-run.
- Cue times are clamped to the video's length when that length is known. A cue with no `end` stays up once reached; an `end` time removes it.
- Quality choices are a list you type (`720p | https://...`, up to 6 lines); the player does not create renditions for you.
- Hotspots and the timed button stay under the picture on narrow screens so they never cover each other.
- Interaction events are sent to the page's tracker as ids only (never the answer text or transcript text): a cue shown (once per visit), a cue click, an answer (`answer-<cue id>`), a chapter click, a transcript click (a `seek` named `transcript`), and one `seek` carrying the clip id for each branching choice or playlist switch. Whether they appear in Analytics depends on the interactions migration; see `ANALYTICS_GUIDE.md`. The stand-in database received them; the Analytics screen was not re-run here.

## Browser support

- Picture-in-Picture is detected and the button is shown only where the browser and the video allow it. It must be started from a click.
- **HLS (`.m3u8`):** Safari and iOS play it natively; elsewhere the player loads hls.js (Apache-2.0) on demand, only for pages that really have an HLS video, with one retry and one recovery before showing "This video could not be played." Verified in Chromium with the hls.js path forced (28/28). Not verified in Safari or Firefox.
- Reduced motion is honoured when the visitor prefers it.
- Tested: Chromium. Not tested: Firefox, Safari. The timeline editor was driven with a mouse in Chromium (desktop and a 390 px emulated phone); real touch dragging, Firefox and Safari are not tested.

## Free APIs and AI credits

- No AI credits. Cues, branching, transcripts, speed and Picture-in-Picture run in the visitor's browser (HTMLVideoElement, TextTrack, Picture-in-Picture API).
- Subtitle files must come from the app's own uploads or origin; other hosts are blocked by the Content Security Policy.
- Saving answers and forms uses the Video Pages lead route and your storage.

## Source

`src/lib/landingPages/enhance/interactive.js` (cue model, limits, branching validation, playlists, transcript parsing, Picture-in-Picture helpers), `src/lib/landingPages/enhance/cueModel.js` (timeline editing helpers), `src/lib/landingPages/puck/cueEditorField.jsx` (the timeline editor), `src/lib/landingPages/puck/interactiveLayer.jsx`, `src/lib/landingPages/puck/components.jsx` (video player), `src/lib/landingPages/puck/slotFields.js` (editor fields), `src/lib/landingPages/puck/hlsSource.js`, `docs/video-pages/IMPLEMENTATION_PROGRESS.md` (VP-057 to VP-068 status), `docs/smartvideo/SMARTVIDEO_OUTREACH_PAGES_IMPLEMENTATION_TRACKER.md` (section K). `scripts/e2e-video-pages/features-interactive-verify.cjs` (browser verification of questions, branching, playlist and transcript).
