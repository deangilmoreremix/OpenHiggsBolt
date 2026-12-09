# Interactive video

In the video slot's fields:
- `viewerCues`: a list of timed items — buttons, hotspots, a question, a form, chapters, an end screen. The old single timed button keeps working unchanged.
- `viewerBranching`: choice buttons that jump to another clip (up to 12 clips, 4 choices; loops are ignored).
- `viewerPlaylist`: several clips with next/previous.
- `viewerExtras`: playback speed menu and picture-in-picture (only where the browser supports it).

Accessibility: every hotspot is also a real button in a labelled list, so keyboard and screen-reader users reach the same actions; motion is reduced when the visitor prefers it.
Interaction events are emitted to the page's `onInteraction` handler when one exists; none is connected yet.
