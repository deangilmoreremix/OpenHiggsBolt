---
name: Motion Director JianYing draft export
area: studio
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#414
route: go.smartvid.app > Motion Director > finished film > Download JianYing draft
code:
  - src/apps/motion-director/lib/jianyingExport.ts
  - src/apps/motion-director/components/JianyingButton.tsx
  - public/motion-studio/jianying/build_draft.py
  - public/motion-studio/jianying/mac_draft.py
  - public/motion-studio/jianying/windows_draft.py
---

## What it does
Upstream video-shotcraft's JianYing export (references/jianying-export.md): the film as an editable JianYing (CapCut China) draft. The app renders a plate (the film with no captions and no sound) in the tab, then zips it with the sounds, a timeline in frames and the scripts. On the person's computer, `build_draft.py` builds the draft with pyJianYingDraft and, with `install`, puts it in JianYing's draft folder using upstream's own installers (`mac_draft.py`, tested by upstream on JianYing Pro 11.2; `windows_draft.py`, built the supported way; both Apache-2.0, unmodified). In JianYing each shot is its own plate segment (speed, order, colour), every caption is native text (the same line across neighbouring shots is one caption), and every sound effect and the music sit on audio tracks with their volume, in greedy lanes so none overlap. Sounds are placed where JianYing plays them, without the app's encoder offset; boundaries follow upstream's microsecond rule so segments never overlap. The motion inside a shot stays baked into the plate.

## Where in the app
go.smartvid.app > Motion Director > the finished film's card > "Download JianYing draft" (it renders the plate first; the button shows progress and cancels).

## Depends on
- The in-tab MP4 export (`webRenderer.exportMp4`) for the plate; the bundled sound library or the film's own sound addresses.
- On the person's computer: Python 3, `pyJianYingDraft==0.3.*`, JianYing Pro (Mac or Windows).

## How to test
- `npx vitest run src/apps/motion-director/__tests__/jianyingExport.test.ts` (set `JY_PYTHON` to a Python with pyJianYingDraft to also build a real draft and check no segments overlap).
- On production with the QA account: on a finished film press "Download JianYing draft"; the zip holds plate.mp4, audio/, timeline.json, the scripts and a README.
