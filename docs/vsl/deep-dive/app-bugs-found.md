# App problems seen while recording the walkthroughs

Read-only code investigation. Nothing was run; findings come from reading the code and the recording scripts in the scratchpad `dd` folder. Where a cause could not be confirmed, it says so.

## 1. AI Clipping: clicking a clip card does nothing

Symptom: in /studio/clipping, clicking a generated clip card had no visible effect.

Cause: `packages/studio/src/components/ClippingStudio.jsx:968` sets `onClick={() => setFullscreenUrl(clipUrl)}` on each card, and the state is declared at line 287 (`fullscreenUrl`). `fullscreenUrl` is never read anywhere else in the file (grep finds only lines 287 and 968), so no fullscreen viewer or modal is ever rendered. The click updates state and nothing reacts.

Verdict: real app bug (dead handler, missing viewer). Not a recording artifact.

Fix: smallest option is to render a fullscreen `<video src={fullscreenUrl} controls autoPlay>` overlay when `fullscreenUrl` is set, closed by a click or Escape. If that is out of scope, remove the `onClick` and the `cursor-pointer` class so the card does not promise an action.

## 2. Brand Studio shows "No brands yet" after the create flow

Symptom: the left menu still says "No brands yet" after a brand was created.

Cause (real part): `app/(brand-studio)/layout.tsx` fetches `/api/brands` once, in a `useEffect` with an empty dependency array (about lines 55-64). The layout stays mounted when `/brand-studio` does `router.push('/brand/<id>')` (`app/(brand-studio)/brand-studio/page.tsx:52`), so the menu list is never refreshed. The page text at line 133 even says "New brands you create appear there too". They only appear after a full reload.

Cause (recording part): `GET /api/brands` needs the SmartVideo GO entitlement and a Clerk user (`app/api/brands/route.ts`, `requireUserId`). Signed out or with a bypass flag it returns 401, and the layout turns `json.data` into `[]`. The mock in `dd/brand_mock.js:26` also returns a bare `[]` for GET, and the layout reads `json.data`, so the list is always empty in the recording regardless.

Verdict: partly a real bug (stale menu after create), partly a recording artifact (mock shape and no sign-in).

Fix: in the layout, refetch brands when `pathname` changes (add `pathname` to the effect deps), or listen for a "brand-created" event dispatched after the POST succeeds. For recording, have the mock return `{ data: [...] }` for GET and include the new brand after the POST.

## 3. Layers studio: "stack" mode did not behave as expected

Symptom: the "Stack Mode" button seemed to do the opposite of its label.

Cause: `packages/studio/src/components/LayersStudio.jsx:2464-2472`. The button toggles `isSoloMode` and shows `soloActive` ("Solo Active") when solo is on, and `stackMode` ("Stack Mode") when solo is off (labels in `packages/studio/src/messages/en/layersStudio.json:66-67`). So the label names the current mode, while the button's tooltip (`viewOnlyActive`) and its effect are "switch to solo". Clicking "Stack Mode" shows only the selected layer (lines 1657-1659), which reads as the opposite of stacking. The recording (`dd/layers.js:35`) clicks "Stack Mode" then "Solo Active" and so hit this.

Verdict: real UX bug (misleading toggle label). Not an artifact.

Fix: label the button with the action rather than the state, for example "Solo layer" when off and "Show stack" when on. Or make it a two-option segmented control (Stack / Solo) with `aria-pressed`.

## 4. Workflows studio stuck on "LOADING..." for about 117 s

Symptom: a loading state lasted about 117 seconds.

What the code does: there are two loading states. (a) `WorkflowStudio.jsx:446` shows a bare spinner while `loading && !selectedWorkflow`, until the list fetch (`getTemplateWorkflows`, `getUserWorkflows` or `getPublishedWorkflows`) finishes. (b) `WorkflowStudio.jsx:19-31` shows "Loading Builder..." (rendered uppercase by CSS) while the `WorkflowUI` chunk is dynamically imported with `ssr: false`.

Likely cause: I could not confirm the exact cause, so this is a judgement. The `WorkflowUI` import pulls in React Flow and many node components. On a Next dev server the first request compiles that whole chunk, which can take minutes on a busy CPU. The recording script's `waitForSelector('.react-flow__node', { timeout: 90000 })` (`dd/wf.js:17`) and the 147 s versus 54 s section marks in `wf_rec2.log` and `wf_rec3.log` fit a cold compile. The `/workflow/<id>/builder` route is also redirected through a route handler in the script, and the demo bypass does not cover that route (the script's own comment says so).

Verdict: most likely a recording artifact (dev server cold compile plus a busy CPU). There is one real minor weakness: the list fetches have no timeout or retry, so a hung muapi request would leave the spinner forever (`muapi.js:524-560`).

Fix: no app change needed for the recording. Use a production build (`next build && next start`) or pre-warm the route before recording. Optionally add an `AbortController` timeout to the three workflow list fetches.

## 5. GO-Viral "Academy" tab renders blank

Symptom: the Academy tab inside GO-Viral shows nothing useful.

Cause: `src/apps/go-ai-viral/GoAiViralStudio.tsx:48` declares `StudioMode = 'feed' | 'video-prompts' | 'academy'`, and line 1335 adds an Academy button that calls `setStudioMode('academy')`. No render branch handles `'academy'`. All content conditions only test `'feed'` or `'video-prompts'` (lines 1576-1750). `academyAssets` is imported at line 36 but never used. The main area falls to the last branch (line 1642 onward), where the grid is gated on `studioMode === 'feed'` or video records, so the Academy tab shows an empty or video-feed area rather than academy content. The shell's own "Academy" link is a different thing: it goes to the `/academy` page (`components/StandaloneShell.js:1068`), which is a working route.

Verdict: real app bug (unfinished tab). Not an artifact. Note the current `dd/gv.js` has no academy section, so the recorded "9_academy" mark came from an older script; I could not see exactly what was shown, only what the code renders.

Fix: either render the academy content when `studioMode === 'academy'` (use the imported `academyAssets`, or embed or link the Academy page), or remove the tab button until it is built. The one-line stopgap is `onClick={() => router.push('/academy')}` on that button.

## 6. Audio Studio: garbled characters (mojibake)

Symptom: model and parameter descriptions show characters like "ΓÇö".

Cause: the source data really is corrupted. `packages/studio/src/models.js` has 17 lines containing double-decoded punctuation, all inside `audioModels` (starts line 35400; matches run from line 35406 to 37245). The pattern is Windows code page 437 text of UTF-8 bytes:
- `ΓÇö` stands for an em dash. Example: line 35406, Suno description "...full songs ΓÇö complete with vocals...".
- `ΓÇô` stands for an en dash. Example: "Range 0ΓÇô1" at about lines 35510, 35520, 35530, 35658, 35668, 35678, 35817, 35827, 35837.
- `ΓÇÖ` stands for a curly apostrophe: "speakerΓÇÖs" at about line 36328 (Minimax Voice Clone), "MinimaxΓÇÖs" at about lines 36410 (Speech-2.6-hd) and 37069 (Speech-2.6-turbo).
- `∩╝ê` stands for a fullwidth parenthesis, in voice names such as `Cantonese_ProfessionalHost∩╝êF)` at about lines 36584, 36586, 37243 and 37245.

The same strings were copied into `mcp/catalog.json` (1 line matches; generated by `scripts/build-mcp-catalog.mjs` from models.js). No other source directory has this corruption.

Verdict: real data bug, not a recording artifact. Note that `docs/vsl/deep-dive/README.md:22` already mentions the garbled dash.

Fix: replace the sequences in `models.js` with the proper characters (`ΓÇö` to `—`, `ΓÇô` to `–`, `ΓÇÖ` to `’`, `∩╝ê` to `（`). Take care with the voice-name `value` fields: if they are sent to the API, check whether the `value` or the `label` needs to stay as the upstream API spells it before changing them. Then rerun `node scripts/build-mcp-catalog.mjs` to refresh `mcp/catalog.json`.

## 7. Sample thumbnails that a human should review for real-person likeness

I did not look at faces and make no judgement about who anyone is. These are bundled sample images that show or may show people, and where they are used.

- `public/thumbnails/seed-ai-1.jpeg`, `seed-finance-1.jpeg`, `seed-gaming-1.jpeg`, `seed-marketing-1.jpeg`, `seed-reaction-1.jpeg`, `seed-tutorial-1.jpeg`. Listed in `src/shared/components/ImageGen/seedThumbnails.ts` and shown as seed items in Thumbnail Studio (`src/apps/thumbnail-studio/ThumbnailStudio.tsx:20,216,234`). Their prompts mention a shocked face reaction and a professional suit, so they are the top candidates.
- `public/media/outreach-sample/presenter.jpg` and `presenter.mp4`. Used as the sample presenter in Video Outreach (`src/apps/video-outreach/VideoOutreachPreview.tsx`, `apps/video-outreach/src/components/OutreachStudio.js`, `outreach/OutreachFirstVideo.js`).
- `public/academy/05-ai-avatars-and-influencers/templates/examples/` (for example `emma-master.jpg`, `avatar-*.jpg`) and `public/academy/08-ai-fashion-and-virtual-tryon/templates/examples/fashion-lookbook-model.jpg`. Academy example media, referenced from `src/data/academyStudioGuides.ts`, `studioSteps.json`, `helpIndex.json`. The recording lib (`dd/lib.js:12-14`) also uses three of these as upload samples.
- `public/landing/hero-panes/*.jpg` and `public/landing/personalized/*.jpg` and the `1x1`, `4x5`, `9x16` subfolders (landing page hero panels and personalized-video samples).
- `public/media/promptfeed/previews/`, `public/media/seedance-25/previews/`, `public/media/seedance-1/` and `public/media/seedance-prompts/`. These are previews of X (Twitter) prompt-feed posts used in the GO-Viral feed and landing page, so they may show people and come from third parties.
- `public/thumbnails/heroes/` (`avatar`, `influencer`, `character`, `lipsync`) and `public/thumbnails/templates/`, `studios/`, `categories/`. Studio and template tile art.

Not determined: which of these, if any, actually looks like a real person. A human needs to view them.
