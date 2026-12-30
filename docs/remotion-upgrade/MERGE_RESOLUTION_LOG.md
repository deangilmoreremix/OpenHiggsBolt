# Merge resolution log: origin/claude/stoic-mendel-5dps8c into origin/main (8720e8d72)

## Why a plain merge showed 83 conflicts

PR #403 was squash-merged into main (3d0da69f2, 2026-12-18). The squash is not an ancestor of the branch, so `git merge` used the old
merge base 265e17dee and saw every file the squash added as an add/add (52 AA) or content conflict (31 UU).

The branch commit whose tree the squash matches is 03cf0a227 ("Merge main into the text layout engine branch"). Main's content equals
03cf0a227 for every file the branch changed afterwards, except four files (below). The merge was therefore computed with
`git merge-tree --merge-base=03cf0a227 origin/main origin/claude/stoic-mendel-5dps8c`, which applies only the 32 later branch commits
(ports of rounds 11 to 19, still-image export fix, error surfacing, studio check notes) on top of main. Result: 1 conflict.

The final tree differs from origin/main in exactly the 659 files changed by 03cf0a227..branch tip; no other file of main was touched.

## Files where main also changed since the squash (auto-merged, both sides kept)

- `src/shared/personalization/DemoPersonalizeProvider.tsx`: main's changes kept; the branch's `endCardLogoDelay` patch key and webp "image" result type added.
- `src/shared/personalization/PersonalizationModal.tsx`: aspect ratios 4:3 and 21:9 (`PreviewAspectRatio`) from the branch added on top of main.
- `src/shared/personalization/guided/BatchSpeechPanel.tsx`: main's ASCII/unique download file names (`underscoreFileStem`, `uniqueStems`) kept.

## The one real conflict

- `vitest.config.ts` (`include`): main narrowed the Video Outreach tests to `apps/video-outreach/src/**/__tests__/{local,LocalWriter,aiWriter}*.test.js`;
  the branch widened it to `apps/video-outreach/src/**/*.test.{js,jsx,ts,tsx}`. The wide glob is a superset of main's, so it was kept (with a comment
  that it covers the local writer tests). Main's other edits in the file (extra `NODE_CANVAS_TESTS`, `resolve.dedupe` for react) are untouched.
  Verified: the whole `apps/video-outreach/src` suite passes with the wide glob.

## Docs and matrices

No conflicts in docs or matrix files: main had not edited them after the squash, so the branch's versions apply unchanged.
