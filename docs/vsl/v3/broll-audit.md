# VSL v3: does the b-roll match the voice-over?

## How it was checked
1. Transcribed the final video's own audio (whisper base.en): 96 spoken lines (`openmontage/final_transcript_words.json`).
2. For every line, pulled 3 frames (5 for lines over 9 s) and read them against the words.
3. Separately checked all 103 composed b-roll clips (65 in the opening, 38 in the closing) against their labels and the footage window each came from.

Limits: this is a sampled review (3 to 5 frames per line), not a frame-by-frame review, and it was done by reading the frames myself. Please watch it through.

## Result of the first pass
About 85 of 96 lines matched. Problems found, and what was done:

| Where | Problem | Fix |
|---|---|---|
| Lines 55-56 (AI Clipping, 460-477 s) | The sample input clip's "FREE. RIGHT NOW." text card showed while the narration described the highlight timeline | Covered with the player's dark background at the two spots it appears. The recording is unchanged. |
| "Lip sync" and "Characters and performance" cues | Showed the Nano Banana start screen: the footage window started 2 s too early | Window moved to start at the Lip Sync screen (442 s in the master) |
| Dozen-tools list and "images / video" cues | The image and video footage windows had been used up by earlier lines, so those cues showed audio screens | Windows widened without overlapping; related footage is used before generic footage |
| "This is SmartVideo GO. 30 plus studios, 200 models" (124 s) | Showed transcript and audio screens | Now opens on the Recipes catalog |
| "Captions" cue in the SmartVideo GO line | The Caption Studio scene was cut from the video | Points to the transcript and SRT export screen |
| Images / video / publish cues in the same line | Showed audio screens | Now show Photo Studio, a video result and Social Publishing |

## Still weak (not fixed)
- 97-106 s ("your client can feel it... you become easy to replace"): no footage shows this idea; it shows a related studio with the label hidden.
- "Captions" cue (about 1 s) can still show an audio screen because the transcript footage was already used.
- 710-718 s ("generation runs on your own MuAPI key"): shows the Recipes and AI Apps catalogs; there is no footage of the price prompt at that moment.
- The AI Clipping player is now a blank dark panel next to the timeline, which is accurate but plain.
- About a third of the composed clips are marked filler: nearest related footage with the label hidden, because the footage was used up and nothing is replayed.

## Flow pass (narration and scenes)
Measured on the final file:
- Narration pauses of 1.0 s or more: about 60 before, **2** after (longest 1.15 s). Silences of 1.0 s or more in the middle section are cut to about half a second.
- All 45 narration cuts land in silence (loudest audio within 0.12 s of a cut: -60.8 dB). No cut falls inside a word and none clicks.
- Audio and video lengths agree to 0.04 s; each part is cut on the 1/30 s frame grid.
- Picture that does not change for 2.5 s or more: about 250 s before, **13 s** after. Static walkthrough screens get a slow 3% push-in so the scene keeps moving while the narrator talks. The push-in resets at each cut.
- Black frames: three of 0.3 s (186 s, 350 s, 551 s).
- Length 763.6 s (12:44).

## Seam audit and full line review
After the flow pass, the full narration of the shipped file was read line by line against its picture: `docs/vsl/v3/line-review.md` (104 lines: 98 match, 6 weak, 0 wrong). That review also exposed three narration-seam defects (a clipped word, a repeated phrase, a truncated ending). They were fixed and re-checked on the file; see "Seam audit" in `openmontage-writeup.md`.
