---
name: Ask GO AI (help assistant) with studio how-to videos
area: studio
status: beta
added: 2026-12-03
route: every studio (floating "Ask GO AI" button, bottom right), Brand Studio, Photo Studio and the Academy
code:
  - components/help/HelpAgent.tsx
  - components/StandaloneShell.js
  - app/(brand-studio)/layout.tsx
  - app/api/help/chat/route.ts
  - src/data/studioDeepDives.ts
  - tests/help-agent-panel.vitest.test.tsx
  - tests/how-to-create.vitest.test.tsx
---

## What it does
The help assistant (previously "Ask SmartVideo") is now named **Ask GO AI**. Whenever the visitor is on a studio, the top of the panel shows that studio's deep dive video ("Watch how to use Image Studio · 2:58") plus, when the studio has one, a "Quick demo" switch for its under-a-minute demo (`demoForStudio` in `src/data/studioDemos.ts`). Image, Video and AI Clipping also show a "Related videos" row for features that live inside them and have no tab of their own (Recipes, Video Pages, Social Publishing, Caption Studio; `RELATED_DEEP_DIVES` in `src/data/studioDeepDives.ts`); pressing one plays it in the panel. Other studios show only their own videos. It also links to all how-to videos on `/how-to-create`. The video loads only when played. Off a studio (the Academy) no video is shown. The Q&A itself is unchanged: it runs on the customer's own OpenAI key and answers from the studio guides and courses.

## Where in the app
Studio shell (`StandaloneShell`, with the active tab id), Brand Studio and Photo Studio (own layout), Academy pages. The studio id maps to a deep dive with `deepDiveForStudio` (`media-hub` → `media`, `video-outreach` → `outreach`, and so on).

## How to test
`npx vitest run tests/help-agent-panel.vitest.test.tsx tests/how-to-create.vitest.test.tsx`. In a studio, open Ask GO AI and press play on the video at the top.
