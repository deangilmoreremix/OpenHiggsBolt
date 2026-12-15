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
  - scripts/build-help-index.ts
  - src/data/helpIndex.json
  - src/data/askKb
  - src/data/studioKnowledgeBase.json
  - src/data/helpIntents.ts
  - src/lib/helpSearch.ts
---

## What it does
The help assistant (previously "Ask SmartVideo") is now named **Ask GO AI**. Whenever the visitor is on a studio, the top of the panel shows that studio's deep dive video ("Watch how to use Image Studio · 2:58") plus, when the studio has one, a "Quick demo" switch for its under-a-minute demo (`demoForStudio` in `src/data/studioDemos.ts`). Image, Video and AI Clipping also show a "Related videos" row for features that live inside them and have no tab of their own (Recipes, Video Pages, Social Publishing, Caption Studio; `RELATED_DEEP_DIVES` in `src/data/studioDeepDives.ts`); pressing one plays it in the panel. Other studios show only their own videos. It also links to all how-to videos on `/how-to-create`. The video loads only when played. Off a studio (the Academy) no video is shown. The Q&A itself is unchanged: it runs on the customer's own OpenAI key and answers from the studio guides and courses.

**Per-feature directions.** Each of the 28 studio tabs has steps for every feature and every advanced feature, written from its code. A direction has steps, a tip and a `notConfirmed` list for anything that depends on a remote service or could not be traced. The directions live in `src/data/askKb/<studio>.json` (`featureDirections`, `advancedFeatureDirections`).

**Index.** `scripts/build-help-index.ts` builds `src/data/helpIndex.json` from the studio knowledge base, the per-feature directions, the Academy guides, reseller content and app facts. It currently has 2,137 chunks. Run `node_modules/.bin/tsx scripts/build-help-index.ts` after changing any source; `--check` fails when the index is stale. The index contains OpenHiggsBolt content only.

**Search.** Search runs only when a visitor sends a question. `app/api/help/chat/route.ts` ranks chunks with BM25 (`src/lib/helpSearch.ts`). The studio the visitor is in gives its chunks a ranking boost (×1.35). It does not restrict answers to that studio.

**Retired.** The copied remix-new-editor index (`src/data/askIndex.json`) and its Netlify function were removed. Vibe Motion is retired, and its old links open Motion Control.

## Where in the app
Studio shell (`StandaloneShell`, with the active tab id), Brand Studio and Photo Studio (own layout), Academy pages. The studio id maps to a deep dive with `deepDiveForStudio` (`smartdownloader` → `media`, `video-outreach` → `outreach`, and so on).

## How to test
`node node_modules/vitest/dist/cli.js run tests/help-agent-panel.vitest.test.tsx tests/help-natural-language.vitest.test.ts tests/help-search.vitest.test.ts tests/help-index-fresh.vitest.test.ts tests/how-to-create.vitest.test.tsx`. In a studio, open Ask GO AI and press play on the video at the top. Then ask "how do I use <feature>" to check the answer comes from that studio's directions.

## The studio guide (same layout as Ask SmartVideo)

The start screen shows the open studio's guide straight away, with no AI call and no OpenAI key: the question prompts, the studio's how-to video, then **"<studio> guide · N features"** with a **Full guide** link to `/studios/<slug>/`, the studio's one-line description and its how-to steps. Every feature is a collapsed card. Opening one shows what it is, **Why use it**, **What you need**, **Limits**, the numbered **Steps**, a **Tip**, any "Not confirmed" note, and two links: **Feature guide** (the matching section of the public guide page) and **Open <studio>**. The guide gives way to the conversation after the first question; **Clear** brings it back.

The data is `src/data/studioSteps.json`. `scripts/build-help-index.ts` generates it from the knowledge files with the same builder as the `/studios` pages, so feature anchors and screenshots match (`--check` fails when it is stale), and the panel loads it the first time it opens.

## Without an OpenAI key

A question is still answered from the guides: the panel searches every feature of every studio (the studio you are in ranks first) and shows the best matches as the same cards, the top one open, plus the note "Add your OpenAI key for full AI answers. Without it, answers come from the studio guides."

## Back and forth

With a key, questions go to the AI with the last six messages, so follow-up questions work. The conversation is kept for the browser tab (`sessionStorage`, key `askGoAi:v1`, last 30 messages) and **Clear** empties it.
