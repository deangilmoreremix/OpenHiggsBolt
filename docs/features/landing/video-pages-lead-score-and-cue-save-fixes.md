---
name: Video Pages - lead score matches Try it, and pages with interactive cues can be saved
area: landing
status: live
added: 2026-12-30
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > the page > Leads (Match score); Video Pages editor > Interactive moments > Save / Publish
code:
  - src/apps/video-pages/LeadsTab.tsx
  - src/lib/landingPages/enhance/qualityGate.js
  - src/lib/landingPages/__tests__/enhanceQuality.test.js
  - src/apps/video-pages/__tests__/QualificationLeads.test.tsx
---

## What it does
Two fixes. (1) The Leads tab "Match score" is now the same as the "Try it with sample answers" score for the same answers. Hero-form leads are stored under the upper-cased box label ("YOUR NAME", "YOUR EMAIL") while scoring rules use lower-case keys ("name", "email"); the Leads tab now matches them ignoring case and punctuation (equal, or the key as a whole word of the stored label). Stored leads are not rewritten. (2) Adding interactive moments (chapter, timed button, hotspot, question, end screen) no longer blocks Save or Publish. The cues are stored as JSON text, and the "}}" that closes a nested object (for example the action of a button) was mistaken for a broken {{token}} by the quality check, which then named the section's headline. Cue text is now checked by its inner strings; a real broken {{token}} anywhere is still blocked.

## Where in the app
Video Pages > My pages > the page > Leads; Video Pages editor > Interactive moments, then Save or Publish.

## Depends on
No migration and no new setting. The quality check no longer reads the closing braces of a cue stored as JSON text as a broken {{token}}, so a page with interactive-video cues can be saved.

## How to test
`npx vitest run src/lib/landingPages/__tests__/enhanceQuality.test.js src/apps/video-pages/__tests__/QualificationLeads.test.tsx`
