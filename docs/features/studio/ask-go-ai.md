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
The button is a round chat icon. It sits in the bottom-right corner, and on phones half way up the right edge so that it stays clear of the main button. Its "Ask GO AI" label slides out when you hover over it or reach it with the keyboard.

Studio shell (`StandaloneShell`, with the active tab id), Brand Studio and Photo Studio (own layout), Academy pages, and the reseller pages: the Reseller Training Academy index (entitled users only, like the launch and app workshop pages), the Reseller Setup Walkthrough, the app workshops and the Reseller Deployment Center. All four reseller pages open the Apps guide (`tests/help-agent-reseller-mounts.vitest.test.ts`). The studio id maps to a deep dive with `deepDiveForStudio` (`smartdownloader` → `media`, `video-outreach` → `outreach`, and so on).

## How to test
`node node_modules/vitest/dist/cli.js run tests/studio-cards-complete.vitest.test.ts tests/studio-journeys.vitest.test.ts tests/help-agent-panel.vitest.test.tsx tests/help-natural-language.vitest.test.ts tests/help-search.vitest.test.ts tests/help-index-fresh.vitest.test.ts tests/how-to-create.vitest.test.tsx`. In a studio, open Ask GO AI and press play on the video at the top. Then ask "how do I use <feature>" to check the answer comes from that studio's directions.

## What the Academy teaches for each studio

Under the feature cards, each studio's guide ends with **From the Academy · Create with <studio>**: the Academy's tagline for the studio and an **Academy guide** link, its example workflows as collapsed dropdowns with numbered steps, the **lessons to take** (each with why to take it, linked into the Academy), the related courses, and the Academy's own **example videos** for those courses (click to play, with a poster). Each lesson row opens to the lesson's content: how long it takes, what you finish with, the steps it walks through, the "Check yourself" items and the common mistakes, then an **Open the lesson** link; the builder reads these from the lesson markdown in `src/content/academy/<track>/lessons/` (the Reseller Setup Walkthrough lessons, a different course, stay as links). All 31 studios have it, from `src/data/academyStudioGuides.ts` (tagline, lessons, courses), the studio's `exampleWorkflows` in `src/data/askKb/<studio>.json`, and `src/data/academyMediaManifest.json` (videos, at most four per studio, spread across its courses). `scripts/build-help-index.ts` writes it into `src/data/studioSteps.json` as `academy`; `--check` fails when it is stale. Apps has no example videos because its Academy content is the Reseller Setup Walkthrough, which is listed as lessons. `tests/studio-academy-content.vitest.test.ts` checks every studio has lessons and workflows and that every video and poster file exists.

Without an OpenAI key, a question is answered from the guides, and that search now covers the Academy as well as the features: a question like "which lessons cover product photography?" opens the matching lesson with its content, and "show me the short song with vocals workflow" opens that workflow's steps. A question about lessons or courses ranks the Academy lessons first; otherwise the features rank first, and the studio you are in ranks ahead of the others. A lesson taught under several studios is shown once.

## The studio guide (same layout as Ask SmartVideo)

The start screen shows the open studio's guide straight away, with no AI call and no OpenAI key: the question prompts, then **"<studio> guide · N features"** with a **Full guide** link to `/studios/<slug>/`, the studio's one-line description and its how-to video, then one collapsed **How to use <studio>** dropdown holding the numbered how-to steps, then every feature as a collapsed card (the video is shown on its own only when the studio has no guide). Every feature is a collapsed card. Opening one shows what it is, **Why use it**, **What you need**, **Limits**, the numbered **Steps**, a **Tip**, any "Not confirmed" note, and two links: **Feature guide** (the matching section of the public guide page) and **Open <studio>**. The guide gives way to the conversation after the first question; **Clear** brings it back.

Every one of the 603 cards in the 31 studio guides has what it is, why to use it, what you need, steps and a tip, and an overview image of its studio (`tests/studio-cards-complete.vitest.test.ts` keeps it that way). The one exception is the Limits of two SmartAgentSDR cards (Analytics, Do Not Contact), which are not documented anywhere in this repo. Cards with no screenshot of their own show a frame of their studio's how-to video. Advanced features carry their own "What you need" field in `advancedFeatureExplanations`.

The data is `src/data/studioSteps.json`. `scripts/build-help-index.ts` generates it from the knowledge files with the same builder as the `/studios` pages, so feature anchors and screenshots match (`--check` fails when it is stale), and the panel loads it the first time it opens.

### Every control has its own card

Each studio's guide covers the controls a user meets on its screen, one card each: for example the model picker, aspect ratio and resolution, prompt box and Generate button, uploads, history and saved settings, and the result actions. These were read from the studio code, not from the older descriptions. Anything the code could not confirm (embedded apps whose screens are not in this repo, what a window does after it opens) is listed under "Not confirmed" on the card, with no prices, credit costs, plan access or generation times. A question that names a studio ("how do I use Video Studio") favours that studio's own guide, in `src/lib/helpSearch.ts`.

## Make a video (walkthroughs across studios)

Under the studio guide, **Make a video** lists eight walkthroughs that chain studios to finish one piece of content: turn a photo into a video clip, make a talking video, make a product ad, make short videos for TikTok, Reels and Shorts, make a short film, make an on-brand campaign, repurpose a video you already have, and send personalised video outreach. Each opens in place with its goal, what you need, then a step per studio (the exact buttons, the result, and how to carry it into the next studio), checkpoints and troubleshooting, with an "Open <studio>" link on each step. No AI call or key is needed.

The content is `src/data/askJourneys/<id>.json`. Each was written from the studio knowledge files and checked against the code: its `sourceFiles` list the files read, and `notConfirmed` lists what could not be verified (shown in the panel as "Not confirmed" and left out of the search index). `scripts/build-help-index.ts` generates `src/data/studioJourneys.json` for the panel and adds three index chunks per walkthrough (overview, steps, checkpoints and troubleshooting), so the AI can answer "walk me through ..." questions; `--check` fails when either is stale. Where two studios have no direct handoff, the walkthrough says so and uses download then upload.

## Without an OpenAI key

A question is still answered from the guides: the panel searches every feature of every studio (the studio you are in ranks first) and shows the best matches as the same cards, the top one open, plus the note "Add your OpenAI key for full AI answers. Without it, answers come from the studio guides."

## Back and forth

With a key, questions go to the AI with the last six messages, so follow-up questions work. The conversation is kept for the browser tab (`sessionStorage`, key `askGoAi:v1`, last 30 messages) and **Clear** empties it.
