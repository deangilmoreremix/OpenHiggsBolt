# Interactive video

In the video slot's fields:
- `viewerCues`: a list of timed items — buttons, hotspots, a question, a form, chapters, an end screen. The old single timed button keeps working unchanged. In the editor this is a visual timeline (preview, draggable bars, add/duplicate/delete); the same JSON is under "Advanced (JSON)".
- `viewerBranching`: choice buttons that jump to another clip (up to 12 clips, 4 choices; loops are ignored).
- `viewerPlaylist`: several clips with next/previous.
- `viewerExtras`: playback speed menu and picture-in-picture (only where the browser supports it).

Questions: a `question` cue shows a short answer box by default. Add `"choices":["Service","Product"]` (up to 6) for answer buttons, `"consent":"You may contact me about my answer"` for a tick box that must be ticked before sending, or `"answer":"none"` for the old text plus Continue. The answer is saved as a lead on the page (key = the question's words, answer up to 500 characters, plus the consent and the question text).
At the end of a branching path the last clip shows an end screen with Watch again (back to the first clip) and any end-screen button you set.
On narrow screens the timed button and questions sit under the picture, so they never cover a hotspot.

Accessibility: every hotspot is also a real button in a labelled list, so keyboard and screen-reader users reach the same actions; motion is reduced when the visitor prefers it.
Interaction events are emitted to the page's `onInteraction` handler when one exists; none is connected yet.
