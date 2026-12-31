# GO-Viral feature audit

Tested on production (go.smartvid.app, `/studio/go-ai-viral`) with a QA test account, 31 December 2026, against the claims on the sale site's `/upgrades/go-viral` page. No paid generation, nothing sent or published.

## Problems

1. **Many demo links on the sale page are dead.** The page links to 950 `go.smartvid.app/demo/<slug>` addresses. A sample of 10 opened live gave "Demo not found" for 5. Running every slug through the repo's lookup (`src/data/demoLookup.ts`) misses 495 of 950.
2. **Page claims not found on go.smartvid.app** (no control on screen, nothing in `GoAiViralStudio.tsx`): sort by Most Popular or Most Likes (only Newest and Oldest); Trending, Categories and Providers rails; trending preview; Exclude Chinese toggle; Export as JSON; automatic refresh and a refresh button; keyboard shortcuts. The same text is in `src/data/upgradeContent.ts`. The "Recreate a trending video style" use case also depends on Most Popular.

## Confirmed, with a video (`videos/goviral-<slug>.mp4`)

| Slug | Feature | Evidence |
|---|---|---|
| feed | Prompt cards with preview, category, likes; total count | 2534 prompts shown |
| search | Search | "coffee" changed the cards |
| filters | Category and model | Product Ads + Seedance narrowed the list |
| views | Grid or list; newest or oldest | Each switched |
| endless | Next page on scroll | 30 cards grew to 150 |
| copy-prompt | Full prompt and Copy | Clipboard held the 3,373-character prompt |
| player | Detail viewer | Video played; the tool buttons were seen, not each exercised |
| video-prompts | Video Prompts tab | Opened; a clip played |
| create-style | Create This Style | Opened Image Studio with the prompt filled in; Generate not pressed |
| personalize | Personalize This Demo | Steps 1 to 3 opened with a fictional business; no preview made |

The Source link points to the original post on x.com (address checked, not opened).

## No video

| Feature | Result |
|---|---|
| Demo pages | Half of the sale page's links fail (problem 1) |
| Download MP4, Get link, Publish, captions, Regenerate | Not exercised |
| Small-screen filter sheet | Not tested |
