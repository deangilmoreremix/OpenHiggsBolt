# VSL v3 line review (narration vs picture)

- Date: 2026-12-29
- File reviewed: `public/vsl/smartvideo-go-vsl.mp4`, 49,249,356 bytes, 764.6 s, 1280x720 (merge-ready build `625bb4f8c`)
- Transcript: faster-whisper over the shipped file's own audio, **92 spoken lines**
- Method: for each line, 3 frames (start+0.25 s, midpoint, end-0.25 s) were taken from the shipped file and built into contact sheets (6 lines per sheet, 16 sheets). Four independent reviewers each rated a quarter of the lines as match / weak / wrong. I viewed two of the sheets myself (lines 7-12 and 43-48) and overruled two ratings (lines 10 and 44, see below).
- Caveat: this is a sampled, thumbnail-size review. On-screen text could not always be read, and anything between the three frames of a line was not seen. It replaces the earlier review dated 2026-12-27, which used a different segmentation (92 vs 104 lines), a looser bar and positions that sat up to 1.65 s off the picture.

## Summary

| Rating | Lines |
|---|---|
| match | 68 |
| weak | 24 |
| wrong | 0 |

No frame in any line is black or an unreadable loading screen (lowest average brightness in the whole file is 18/255).

## What the weak lines have in common

- **Abstract pain-point lines (1, 5-9, 11):** the narration describes a feeling (tool sprawl, explaining it again, losing clients) and there is no screen recording of that. The generated desk and phone clips already cover lines 11-12; the rest show idle studio screens.
- **Studio lists (7, 78):** the narration names many studios in one breath and the picture shows only a few of them.
- **Studio set-up lines (29, 39, 41, 43, 45):** the picture shows the studio but not the specific action in the line (a lower third, a template pick, a prompt edit, the video-mode switch, a body-swap set-up).
- **Late or early screens (53, 55, 71, 73, 75):** the right screen is there but starts late, ends early, or is dark/small.
- **No such screen exists (81):** no studio shows a price before a MuAPI key is saved.

Fixing these needs new screen recordings of the specific actions (free) or generated clips for the abstract lines (paid; the spend ledger is already over its cap).

## Per line

| # | Time (s) | Rating | Note |
|---|---|---|---|
| 1 | 0.0-7.0 | weak | Studio home screens and a 'Stop scrolling' caption; nothing about replacing tools or subscriptions. Fix: generated desk-with-bills clip. |
| 2 | 7.9-15.0 | match |  |
| 3 | 15.8-21.8 | match |  |
| 4 | 22.3-31.3 | match |  |
| 5 | 32.1-40.6 | weak | Personalize demo and downloader; the 'old way costs clients' idea has no visual. Fix: generated client-email clip. |
| 6 | 41.4-47.2 | weak | Publish and Video Outreach screens; no visual of the scramble or landing a client. |
| 7 | 47.2-64.9 | weak | Only image, video, landing page and analytics screens; music, voice, lip sync, captions, clipping, scheduling not shown. Fix: quick cuts through those studios. |
| 8 | 64.9-77.1 | weak | Analytics, downloader and studio screens; the tabs/files/exporting chaos is not depicted. Fix: tab/download/export montage. |
| 9 | 77.9-87.3 | weak | Idle image, video and audio studio screens; 'explain it again' has no real visual. |
| 10 | 87.3-96.2 | match | Reviewer called this wrong; on inspection it is intentional: a generic glossy AI image captioned 'THE SAME GLOSSY LOOK'. |
| 11 | 97.0-106.4 | weak | Idle studio, then the generated tired-man and phone clips; 'multiply by three, five, ten clients' not shown. |
| 12 | 107.2-113.6 | match |  |
| 13 | 114.3-123.1 | match |  |
| 14 | 123.9-130.2 | match |  |
| 15 | 130.8-141.8 | match |  |
| 16 | 141.8-155.1 | match |  |
| 17 | 156.1-164.4 | match |  |
| 18 | 164.4-172.4 | match |  |
| 19 | 173.2-183.7 | match |  |
| 20 | 184.6-191.9 | match |  |
| 21 | 191.9-203.5 | match |  |
| 22 | 204.1-213.1 | match |  |
| 23 | 213.1-223.7 | match |  |
| 24 | 224.6-230.0 | match |  |
| 25 | 230.8-240.7 | match |  |
| 26 | 240.7-248.4 | match |  |
| 27 | 249.0-257.1 | match |  |
| 28 | 257.6-265.7 | match |  |
| 29 | 265.7-273.4 | weak | Template library and approve/render labels; no lower third or opening-scene edit shown. Fix: Personalize edit screen recording. |
| 30 | 273.8-281.9 | match |  |
| 31 | 282.9-288.0 | match |  |
| 32 | 289.0-299.4 | match |  |
| 33 | 299.9-304.9 | match |  |
| 34 | 304.9-315.0 | match |  |
| 35 | 315.9-325.2 | match |  |
| 36 | 325.9-332.3 | match |  |
| 37 | 333.3-340.3 | match |  |
| 38 | 341.1-345.9 | match |  |
| 39 | 346.8-353.5 | weak | Cinema camera held first, then Marketing Studio, ending on Thumbnail Studio; no gaming/finance template shown. |
| 40 | 354.3-360.9 | match |  |
| 41 | 361.7-370.0 | weak | Same BOSS FIGHT thumbnail; no visible edit ('darker, sit-escape') applied. |
| 42 | 371.0-377.3 | match |  |
| 43 | 378.2-385.6 | weak | Lip Sync result portrait; no video-mode switch or model list (16 models) visible. |
| 44 | 386.6-394.1 | match | Reviewer called this weak; on inspection it shows the Motion Control studio with its upload slots, then the robot result. |
| 45 | 394.9-400.9 | weak | Robot clip, Body Swap Studio start screen, then a hand-gesture clip from Motion Control; no swap set-up or swapped result until line 46. |
| 46 | 401.8-405.5 | match |  |
| 47 | 406.2-414.0 | match |  |
| 48 | 414.0-423.8 | match | Builder pickers, a generated portrait, then the Publish-to-social dialog (dim and small). |
| 49 | 424.6-433.2 | match |  |
| 50 | 433.9-438.7 | match |  |
| 51 | 438.7-444.7 | match |  |
| 52 | 445.4-453.1 | match |  |
| 53 | 453.8-461.6 | weak | AI Clipping highlight list; the video player is black and the click-to-jump is not shown. |
| 54 | 461.6-469.1 | match |  |
| 55 | 469.9-481.5 | weak | Layer Studio tools and bloom/halation sliders match; the third frame is the Edit Studio card grid. |
| 56 | 482.4-485.7 | match |  |
| 57 | 486.5-493.4 | match |  |
| 58 | 494.2-499.4 | match |  |
| 59 | 500.5-505.3 | match |  |
| 60 | 506.2-514.8 | match |  |
| 61 | 515.9-520.1 | match |  |
| 62 | 520.9-527.5 | match |  |
| 63 | 528.2-537.2 | match |  |
| 64 | 538.2-545.4 | weak | Family 5 title then a workflow config screen; 'Product Launch Kit' template not clearly visible. |
| 65 | 545.6-553.4 | match |  |
| 66 | 554.2-561.1 | match |  |
| 67 | 562.1-568.3 | match |  |
| 68 | 568.7-572.5 | match |  |
| 69 | 573.4-581.0 | match |  |
| 70 | 581.7-590.2 | match |  |
| 71 | 590.2-599.1 | weak | Family 6 title card and AI Apps; the branded landing page only appears at the end. Fix: Video Pages / landing page screen. |
| 72 | 599.7-606.7 | match |  |
| 73 | 607.3-613.9 | weak | Page builder, then Publish-to-social; the 'shareable link' is not shown. |
| 74 | 613.9-622.1 | match |  |
| 75 | 622.8-629.0 | weak | Publish destinations screen then Video Outreach; no view links visible, destination picker dark and small. |
| 76 | 629.7-636.6 | match |  |
| 77 | 636.6-647.4 | match |  |
| 78 | 648.3-660.4 | weak | 'Recap' Create Media start screens and page builder; no 30+ studios or 200 models view. |
| 79 | 660.4-669.3 | match |  |
| 80 | 670.1-678.2 | match |  |
| 81 | 679.0-688.9 | weak | Studio with the MuAPI-key overlay and a docs page; no price or cost shown (no studio shows a price without a key). |
| 82 | 688.9-694.6 | match |  |
| 83 | 695.6-701.7 | weak | Cinema Studio camera settings and a Nano Banana start screen; 'prompts, assets, models' only loosely shown. |
| 84 | 702.4-708.7 | weak | Cinema Studio and Edit Studio tool grid; no non-technical-person or one-click idea shown. |
| 85 | 709.4-715.5 | weak | Edit Studio tool grid then Seedance start screen; no business-to-steps flow. |
| 86 | 715.5-723.0 | match |  |
| 87 | 723.8-732.7 | weak | Personalize demo, Boss Fight generator and a Nano Banana blank start; the blank-box contrast is only implied. |
| 88 | 733.2-741.1 | match |  |
| 89 | 741.8-746.8 | match |  |
| 90 | 747.7-755.1 | match |  |
| 91 | 756.0-760.6 | match |  |
| 92 | 761.4-764.1 | match |  |
