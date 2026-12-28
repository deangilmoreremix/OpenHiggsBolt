# Narration for the Smartvid Downloader demo (/demos/smartdownloader)

Voice: ElevenLabs "Nader Dabit" (`T8iHhGIWPm2GVYpQD1Am`), the same voice as the other studio demos, model `eleven_v4`, one take per line. Each line starts at its caption (`steps.json` from `record-demo.cjs`), minus 0.3 s, and never overlaps the line before it.

| Caption starts | Line |
|---|---|
| 2.9 s (placed at 2.2 s) | Paste a link to any video, audio file or playlist. |
| 6.5 s | The download starts right away, and shows up in your history. |
| 11.3 s | Open it, and the speech becomes a transcript, with each speaker told apart. |
| 19.3 s | Search the transcript to find exactly what was said. |
| 27.2 s | Give each speaker a name, so it reads like a conversation. |
| 32.5 s | Summaries, mind maps and FAQs run on your own AI provider. |
| 37.5 s | Subscribe to a channel or feed, and new videos can arrive on their own. |
| 46.9 s | Add your AI provider in Settings, and you're set. |
| 53.2 s | Download. Transcribe. Search. |

Mix: `python3 narrate-mux.py <silent.mp4> <out.mp4> '[["1.mp3",2.9,2.2],["2.mp3",6.5,null],...]'` (file, caption start, optional forced start). It delays each clip, mixes them, normalises loudness (-18 LUFS) and copies the video stream untouched.
