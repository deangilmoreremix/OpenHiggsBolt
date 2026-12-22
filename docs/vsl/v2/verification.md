# VSL v2 verification (Dec 13, 2026)

- `ffprobe` of `public/vsl/smartvideo-go-vsl.mp4`: duration 861.73 s (after the studio-scene fix below), h264 1280x720 30 fps, aac mono 44.1 kHz. `src/data/vslChapters.json` `seconds` is 862.
- Chapter starts were checked against a speech transcript of the finished file (faster-whisper base.en):
  - 0, 41, 123, 177 are unchanged (before the first edit).
  - "Studio highlights" 350: unchanged ("Part one" is spoken at 327 s, as in the previous version).
  - "Recap and straight answers" 748: "So let's recap." is spoken at 748.5 s.
  - "What to do next" 834: "So here's where you stand." is spoken at 834.5 s.
- Joins: 8 of the 15 cut points sit in silence (about -91 dB for 0.2 s on both sides); the others are inside replaced picture-only sections. The cut near 10:10 (old Design Agent section) is next to speech and still needs a listen.
- Not verified: a full start-to-finish watch, and in-browser chapter seeking.

## Studio-scene fix (Dec 16, 2026)

A frame review of the whole video (one frame every 8 s, then every 2 to 4 s through the studio section) found scenes that showed only a full-screen clip, not the app: the thumbnail result, the Lip Sync outputs, the recast demo, and the Motion Control and VFX clips.

- Fixed: each of those scenes now opens its studio (Lip Sync, Motion Control, Body Swap, VFX Studio) and then shows the finished run inside GO AI Studio's history, with its model name and COMPLETED status. Recorded with `history.real.js` and `studios_open.real.js` against the local app; no generation, no spend.
- The segments were joined with OpenMontage's `video_stitch` tool (concat demuxer, cut transitions); the b-roll overlay and final encode used ffmpeg. The narration audio is unchanged.
- Checked again by frame sampling over the studio section: no blank frames, and every scene from the Thumbnail Studio to the VFX clips shows the app, except 4 s of the recast side-by-side (source clip, portrait, result), which is full screen.
- Still full screen, not the app: the Acts 1 to 3 cards and b-roll, the personalized video playing at the end of Act 4 (about 5:04 to 5:44), the recast side-by-side, and the cards at the end.
- Open question: the Motion Control and VFX clips come from history records whose output files sit on a different host (`webassets/videomodels/...` for the balloon effect), so they may be platform example clips, not the account's own generations. The AI Influencer result shown is a smiling bald character; it is not confirmed to be the friendly re-run in `spend.md` row 12.

## B-roll audit (Dec 16, 2026)

An audit of the 12 b-roll overlays against the spoken lines found most did not match what was being said (a mukbang stream over "local business owner", a neon street over the list of tools, subway interviews over "tabs everywhere", "sunday night rendering", "door one / door two", and others).

- Removed 9 overlays: the 0:09 mukbang stream, 0:17 crystal splash, 1:51 subway interview, 2:41 lanterns, 5:12, 12:34 and 13:59 subway clips, plus the two subway/neon clips replaced below.
- Kept 2 that fit their line: the glossy throne at 1:28 ("the same glossy look everyone else gets") and the chrome Apple logo at 2:30 ("their logo").
- Replaced 4 with real app footage from the recordings (no new MuAPI spend): the studio tab switching at 0:49, 1:06 and 2:11 for the "one tool for each thing / tabs everywhere / one tab" lines, and the GO AI Studio history gallery at 2:41.
- Result: 6 overlays total (2 b-roll, 4 app). The narration audio is unchanged. Length 861.73 s. Frames at all 12 former b-roll windows were checked.
- Still open for the owner: the 0:24 card says "REAL SOFTWARE. NOT MOCKUPS." while the closing card says "REAL SOFTWARE. SAMPLE RESULTS." Pick one wording.

## v2.3 (real results for the mismatched scenes)
- Audit: `docs/vsl/v2/scene-audit.md`. Frame sheets checked for every replaced window (Thumbnail 416.5, Lip Sync 438.5, Motion Control 455.5, AI Influencer 476.5, VFX 495.5, Muapi Studio 667.5 s): inputs set in the studio, then the finished real run.
- Narration audio is the same stream as v2.2; duration unchanged at 861.73 s; chapter times unchanged.
- Still open for the owner: listen at the cut near 10:10, watch the full video, test chapter chips in a browser.
- Not fixed: AI Clipping, Layers, Media Hub, Storyboard, Photo Studio, Workflows, Agents still show sample content (disclosed in the player note).

## v2.4 (remaining sample scenes made real or cut)
- Real runs recorded in the local app: AI Clipping (two runs: clips gallery, Coordinates Only timeline), Layers (own picture, layer carousel) plus client-side color grading, Photo Studio (Beauty / Water splash), Workflows (template duplicated, Run workflow, $0.97), Video Pages and Social Publishing (opened from a real AI Clipping clip; Social stopped at the Destinations step and never published).
- Cut with their narration: Caption Studio (the in-browser transcription step was not reached in two attempts), Media Hub (production returns `media_downloader_disabled`), Storyboard (needs Supabase env), Agents (private `ai-agent` submodule missing).
- Known mismatches kept on purpose: the Workflows narration says "Product Launch Kit" but the recorded template is Product Photoshoot and Video; the AI Clipping timeline click is not shown; the Social narration mentions Review and Publish but the recording stops at Destinations; the burned-in `STUDIO n/33` badge numbers now skip around the cut studios; the closing cards "REAL SOFTWARE. SAMPLE RESULTS." and "SAMPLES SHOW HOW IT WORKS. NO PROMISES." are read aloud in the narration and were left as they are (they describe the personalization sample business).
- Two workflow copies made by the Duplicate button were deleted from the account afterwards.
- Still open for the owner: listen at every cut join, watch the whole video, test the chapter chips in a browser.


## v2.5 (SmartDownloader scene restored with real content)
- Recorded on production (https://go.smartvid.app/studio/smartdownloader, QA account, browser dark mode): Add URL, Fetch (formats with sizes), Audio tab, Download, queue with live progress (Elephants Dream, CC-BY), then the transcript page of a finished Tears of Steel download (8 speakers, search "robot", export menu TXT/MD/SRT/VTT). Both are Blender open movies (CC-BY); the fetch/queue clip and the transcript clip are different films.
- Transcripts are Whisper Tiny output: music and effects show as noise ("(dramatic music)", "[GASP]" repeated, some non-English junk), dialogue is readable. The narration says so. Sintel's transcript was mostly noise and Elephants Dream's was poor, so Tears of Steel was used.
- NOT shown: AI summary tabs, Chat, Translate. On production the OpenAI key is typed into the browser and the call is made by SmartVid's server; the sandbox key is proxy-injected, so it cannot be used there. The repo's local apps/smartvid copy is a different build (sidebar Home/Chat/Subscribe/Tools, different look) and was not used.
- Narration added (Kokoro am_michael via kokoro-onnx, loudnorm to the video's -16.6 LUFS): three lines, inserted at 562.35 s (silence between the Edit Studio line and "Part 4"), 34.4 s total. The old "Media Hub" wording is gone from this scene (it says SmartDownloader); S32_01 itself is not in this video.
- Fix: v2.4 contained a ~0.5 s flash of the old Media Hub scene (sample "Spring launch reel" content, lower-third "Media Hub") at 560.5 s. v2.5 holds the last Edit Studio frame instead.
- Re-encoded the whole video (x264 crf 18, aac 128k, 25 fps, 1280x720); length 847.6 s. Joins checked with silencedetect and frame sheets at 559-565 s and 594-600 s.
- Product findings: archive.org links fail to Fetch in the app (yt-dlp itself handles them); bare .mp4 links fail; the history row under a new download shows a stale thumbnail from an earlier item; YouTube blocks the sandbox's own IP, production works.
- Left on the QA account: three downloads (Sintel, Tears of Steel, Elephants Dream) and their transcripts. No keys saved.
- Still open for the owner: listen at the join at 9:22 and at 9:57, watch the whole video, test the chapter chips in a browser.

## v2.6 b-roll
- 20 generated clips, each reviewed against its narration line in a contact sheet before use; the audio stream is byte-identical to v2.5 (md5 checked) and silence-start count is unchanged (272).
- Not done: stock footage (no Pexels key; OpenMontage's keyless sources returned unusable clips), OpenMontage's own generation tools (no provider keys, so MuAPI was called directly). Owner-only checks still open: listen at the cut joins, watch the whole video, test the chapter chips in a browser.
