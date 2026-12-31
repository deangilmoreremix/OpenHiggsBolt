# SmartVideo GO tight-cut hype VSL: script (draft 3)

Voice: Kokoro `am_michael`, hype but clear, 150 wpm. Target 16 to 18 minutes. No price or offer in the video: the landing page carries them, and the CTA says to click the button on this page. Machine-readable plan: `tight-cut.json`. Visual map: `shotbook.md`.

## Word count and runtime (150 wpm)

| Act | Lines | Words | Speech time | Target |
|---|---|---|---|---|
| 1 Hook | 7 | 105 | 0:42 | 0:45 |
| 2 Problem | 12 | 204 | 1:22 | 1:30 |
| 3 Reveal | 9 | 130 | 0:52 | 1:00 |
| 4 Personalization (free) | 17 | 280 | 1:52 | 3:00 |
| 5 Studio highlights (33 studios) | 58 | 1190 | 7:56 | 8:30 |
| 6 Recap + objections | 10 | 227 | 1:31 | 1:30 |
| 7 CTA | 7 | 77 | 0:31 | 0:30 |
| **Total** | 120 | **2213** | **14:45** | 16:00 to 18:00 |

Planned runtime: Act 4 is picture-locked to the 3:00 cut of the recorded segment (its speech is 1:52, the rest is screen action). Other acts add about 0.35 s of gap per line. **Estimated total: 16:29.** Act times get re-timed to the generated voiceover.

Reading rules applied: short sentences, plain words, numbers spelled out, no symbols or abbreviations. `30+` is spoken as thirty plus, `200+` as over two hundred. Studio highlights: 12 feature studios get 2 lines (about 20 to 25 s); the other 21 are quick hits of 1 to 2 short lines (about 8 to 15 s).

Claim rules: no testimonials, customers, results or scarcity. Generation is shown with sample results and never promised. The MuAPI own-key line is in Act 6 once. Personalization and branded render are free in browser. Kreindler is the on-screen example business for the free asset finder, shown as a sample, not a customer.

---

## Act 1: Hook (target 0:45)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| A1_01 | 8.4 | Stop scrolling. Give me a few minutes, and I'll show you how to replace more than a dozen tools and a pile of subscriptions. | STOP SCROLLING (hard cut, big type) |
| A1_02 | 6.4 | Picture this. A local business owner needs content. Videos. Ads. Posts. Branded, and ready to go. | VIDEOS. ADS. POSTS. (three words slam in) |
| A1_03 | 7.2 | Now picture making all of it from one place. Starting from their real website. Not a blank box. | ONE PLACE. NOT A BLANK BOX. (strikethrough on 'blank box') |
| A1_04 | 3.6 | Thirty plus studios. Over two hundred models. One login. | 30+ STUDIOS / 200+ MODELS / ONE LOGIN (counters roll up) |
| A1_05 | 5.2 | And these aren't mockups. This is the real software, running on your screen. | REAL SOFTWARE. NOT MOCKUPS. |
| A1_06 | 5.6 | Stay with me, because the first thing I'm going to show you is free. | FIRST THING: FREE |
| A1_07 | 5.6 | But first, let's talk about why the old way is quietly costing you clients. | THE OLD WAY (glitch out) |

## Act 2: The problem (target 1:30)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| A2_01 | 6.4 | Here's how content work goes right now. You land a client. Great. Now the scramble starts. | NEW CLIENT. NOW WHAT? |
| A2_02 | 10.0 | One tool for images. Another for video. Music. Voice. Lip sync. Captions. Thumbnails. Clipping. Editing. Landing pages. Scheduling. Email outreach. | IMAGES · VIDEO · MUSIC · VOICE / LIP SYNC · CAPTIONS · THUMBNAILS · CLIPS / EDITING · PAGES · SCHEDULING · EMAIL (twelve generic silhouette tiles pop in, no real brand UIs) |
| A2_03 | 4.8 | A dozen tools. A dozen logins. A dozen bills. And every month, they all renew. | 12 TOOLS. 12 LOGINS. 12 BILLS. |
| A2_04 | 8.0 | Tabs everywhere. Files in downloads, files on your desktop, files you can't find. You export, you upload, you export again. | TAB CHAOS (tabs multiply) |
| A2_05 | 3.6 | And not one of those tools knows your client. | NONE OF THEM KNOW YOUR CLIENT |
| A2_06 | 10.8 | It doesn't know the restaurant is family run. It doesn't know the realtor only works one neighborhood. So you explain it again. In every tool. From scratch. | EXPLAIN IT AGAIN. AND AGAIN. (repeat x6 shrinking) |
| A2_07 | 8.4 | The result? Generic output. The same glossy look everyone else gets. A video that could belong to any business on earth. | GENERIC (grid of identical frames) |
| A2_08 | 6.8 | And your client can feel it. They might not say it. But you become easy to replace. | EASY TO REPLACE |
| A2_09 | 3.6 | Now multiply that by three clients. Five clients. Ten. | x3  x5  x10 (numbers stack) |
| A2_10 | 7.2 | More clients should mean more money. Instead it means more tabs, more late nights, more Sunday night rendering. | MORE CLIENTS = MORE TABS |
| A2_11 | 8.8 | That's not a talent problem. It's a setup problem. You were handed a bag of tools and told to make it work. | NOT TALENT. SETUP. |
| A2_12 | 3.2 | So what if you threw out the bag? | THROW OUT THE BAG |

## Act 3: The reveal (target 1:00)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| A3_01 | 1.6 | This is SmartVideo GO. | SMARTVIDEO GO (logo reveal) |
| A3_02 | 4.4 | Thirty plus studios. Over two hundred models. All in one place. | 30+ STUDIOS / 200+ MODELS |
| A3_03 | 10.4 | Images. Video. Voices. Captions. Thumbnails. Publishing. Everything from that messy stack, in one tab. If you can name the step, there's probably a studio for it. | IMAGE / VIDEO / VOICE / CAPTIONS / THUMBNAILS / PUBLISH (pills collapse into one tab) |
| A3_04 | 4.4 | But here's the real difference. Everything starts from a real business. | START FROM A REAL BUSINESS |
| A3_05 | 8.8 | Not a blank prompt box. A business. You enter their website, and SmartVideo GO pulls in their logo, their colors, their photos. | WEBSITE -> LOGO + COLORS + PHOTOS |
| A3_06 | 6.0 | Then every studio works from that. So the work looks like them, and nobody else. | LOOKS LIKE THEM. NOBODY ELSE. |
| A3_07 | 3.2 | New client in. Branded content out. One loop. | CLIENT IN -> CONTENT OUT (loop arrow) |
| A3_07b | 8.0 | No more hopping between tabs. No more starting over for every client. One place, and it already knows the business. | NO MORE STARTING OVER |
| A3_08 | 5.2 | Let me show you, right now. And this first part is completely free. | FREE. RIGHT NOW. |

## Act 4: Personalization, free (target 3:00)

Voiceover over the recorded Kreindler segment (4:12 raw, cut to about 3:00). Lines follow the order of what the segment shows. Raw time ranges are estimates from the walkthrough step order; confirm against `marks_e.json`. Cut plan in `shotbook.md`.

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| A4_01 | 6.8 | Here's the real thing, on the real site. You click Personalize, and a short guided flow opens. | STEP 0: CLICK PERSONALIZE |
| A4_02 | 8.8 | Step one. Find the business. Our example is a law firm called Kreindler. All I do is paste in their website address. | STEP 1: FIND THE BUSINESS (SAMPLE: kreindler.com) |
| A4_03 | 2.4 | Then one click. Find business assets. | FIND BUSINESS ASSETS |
| A4_04 | 8.8 | Watch what comes back. Their logos. Three, four of them. And two dozen or more images, pulled straight from their own site. | 3-4 LOGOS / 24-31 ASSETS (counter overlay) |
| A4_04b | 10.0 | No hunting for logos. No right clicking. No saving files one by one. It reads their public page, and brings it all back for you. | NO HUNTING. NO SAVING ONE BY ONE. |
| A4_05 | 5.2 | And this part is free. It runs right in your browser. No credits. | FREE. IN YOUR BROWSER. |
| A4_06 | 6.4 | Want the logo on a clean background? One click removes it, free, right in your browser. | FREE BACKGROUND REMOVAL |
| A4_07 | 6.0 | Step two. Your video. Browse the AI demos, the motion studio, or upload your own. | STEP 2: YOUR VIDEO |
| A4_08 | 2.0 | Pick one, and keep going. | PICK ONE |
| A4_09 | 7.6 | Step three. Personalize. This is where the video becomes theirs. Their logo, their pictures, their details, dropped right in. | STEP 3: PERSONALIZE |
| A4_10 | 8.8 | Scroll down and you can change the text and the details. Anything that's off, you fix it here, before anyone sees it. | EDIT BEFORE ANYONE SEES IT |
| A4_11 | 6.8 | Step four. Preview and approve. Press preview, and watch it come together with their name and branding. | STEP 4: PREVIEW + APPROVE |
| A4_12 | 4.0 | Flip between before and after. Same video. Now it's theirs. | BEFORE / AFTER |
| A4_13 | 9.2 | Want more control? There's a design library with one hundred forty two templates. Browse it. Add a lower third. Change the opening scene. | 142 TEMPLATES |
| A4_14 | 6.8 | When it looks right, you approve it. Then render the branded video. Free, right in your browser. | APPROVE -> RENDER (FREE, IN BROWSER) |
| A4_15 | 5.6 | That's it. Find the business. Pick the video. Personalize. Approve. Four steps. Zero credits. | FIND -> VIDEO -> PERSONALIZE -> APPROVE |
| A4_16 | 6.8 | Now picture sending that to a business, with their own name on it, before you've even pitched. | THEIR NAME. BEFORE YOU PITCH. |

## Act 6: Recap and objections (target 1:30)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| A6_01 | 4.8 | So let's recap. Thirty plus studios. Over two hundred models. One place. | 30+ STUDIOS / 200+ MODELS |
| A6_02 | 6.0 | Create media. Characters and performance. Edit and finish. Plan and brand. Automate. Publish and grow. | 6 FAMILIES (tiles light up in order) |
| A6_03 | 6.4 | And all of it starts from a real business, with the free personalization you just saw. | START FROM A REAL BUSINESS |
| A6_04 | 4.4 | Now let me be straight with you about a few things. | STRAIGHT TALK |
| A6_05 | 9.2 | Are these demos real? Yes. What you saw is the real software, with sample results, so you can see how each tool works. | REAL SOFTWARE. SAMPLE RESULTS. |
| A6_06 | 15.2 | Does generating cost anything? Here's the honest answer. Generation runs on your own MuAPI key, so you pay MuAPI for what you make. The personalization and the branded video render you saw are free, right in your browser. | YOUR OWN MUAPI KEY / PERSONALIZATION + RENDER: FREE |
| A6_07 | 13.6 | Will your results look just like the samples? That depends on your prompts, your assets, and the models you pick. The demos show how the tools work. They're not a promise of any result. | SAMPLES SHOW HOW IT WORKS. NO PROMISES. |
| A6_08 | 8.0 | Do I need to be a video person? No. Start from the business, pick a studio, and follow the steps. | START FROM THE BUSINESS |
| A6_08b | 13.6 | Will it work for my kind of client? You start from the business's own website, whatever the business is. Restaurants, law firms, dentists, shops. If they have a site, you have a starting point. | ANY BUSINESS WITH A SITE |
| A6_09 | 9.6 | Can't I use a free generator? Sure. But that starts from a blank box, one tool at a time. This starts from the client. | BLANK BOX vs REAL BUSINESS |

## Act 7: Call to action (target 0:30)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| A7_01 | 2.0 | So here's where you stand. | YOUR MOVE |
| A7_02 | 5.2 | Door one. Keep the dozen tools, the dozen bills, and the tab chaos. | DOOR 1: THE OLD WAY (dim) |
| A7_03 | 4.8 | Door two. One place. Thirty plus studios. Starting from a real business. | DOOR 2: ONE PLACE (bright) |
| A7_04 | 5.6 | Your next client is out there right now, with a website that needs help. | YOUR NEXT CLIENT IS OUT THERE |
| A7_05 | 4.0 | You don't need more time. You need a better setup. | BETTER SETUP, NOT MORE TIME |
| A7_05b | 4.8 | Start with the free personalization. Watch your first client's video come together. | START FREE |
| A7_06 | 4.4 | Click the button on this page. And let's get to work. | CLICK THE BUTTON ON THIS PAGE (arrow points down/right to page button) |

## Act 5: Studio highlights (target 8:00 to 9:00)

### Create media (family 1 of 6)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| F1_01 | 4.0 | Part one. Create media. Pictures, video, music, motion, and more. | FAMILY 1: CREATE MEDIA (title card) |
| S01_01 | 12.0 | Image Studio. Type what you want, a perfume bottle on a travertine slab, warm light. Press generate, and it lands in the gallery. The credit cost shows before you commit. | IMAGE STUDIO / Text to image. Cost shown first. |
| S01_02 | 7.6 | Or sketch it. Draw a layout, add arrows and text, and the model builds the picture around your drawing. | IMAGE STUDIO / Draw to Edit |
| S02_01 | 10.0 | Video Studio. Same idea, but it moves. Describe the shot, a velvet box opening on a diamond ring, and your clip appears, ready to play. | VIDEO STUDIO / Text to video |
| S02_02 | 9.2 | Pick Wan, upload a clip, and say what to change. Make the background a neon city at night. The model re-edits your footage. | VIDEO STUDIO / Edit video |
| S03_01 | 9.6 | Audio Studio. Music, voices, and sound effects in one place. Write a style, press generate, and the track lands in a built in player. | AUDIO STUDIO / Music, voice, sound |
| S03_02 | 8.4 | Need a voiceover? Pick a speech model, type the line, choose a voice and an emotion, and you have a narration. | AUDIO STUDIO / Speech |
| S08_01 | 5.6 | Cinema Studio. Describe a lone astronaut crossing a neon, rainy street, and press Shoot. | CINEMA STUDIO / Shoot |
| S08_02 | 10.4 | And here's the twist. You pick the camera, the lens, the focal length, and the aperture, like a director of photography. Six camera bodies. Eleven lenses. | CINEMA STUDIO / Camera / lens / focal length / aperture |
| S09_01 | 12.4 | Marketing Studio. Turn a product picture and a script into a video ad. Pick a format, like UGC, unboxing, product review, or TV spot, and each one plays a live preview. | MARKETING STUDIO / Ad formats with live previews |
| S09_02 | 6.0 | Add one of eight ready made presenters, press launch, and the ad opens full screen. | MARKETING STUDIO / Launch |
| S05_01 | 11.2 | Vibe Motion. Describe an animated graphic in words. Here, a sales dashboard with glowing bar charts and rising numbers. Hit generate, and it shows up in the gallery. | VIBE MOTION / Motion graphics from text |
| S05_02 | 8.4 | Then switch to Edit, ask for purple and gold with faster numbers, and you get a remix of the same graphic. | VIBE MOTION / Edit and Remix |
| S16_01 | 8.4 | Zack D Studio. One curiosity question becomes a vertical animated explainer. Here's the demo project. Hover a shot to play it. | ZACK D STUDIO / Question to explainer short |
| S17_01 | 8.8 | Thumbnail Studio. Pick a template like gaming or finance, pick a style like neon glow or bold text, describe it, and generate. | THUMBNAIL STUDIO / Template + style |
| S17_02 | 6.4 | Then keep talking to the picture. Describe a change, like a darker cityscape, and apply it. | THUMBNAIL STUDIO / Refine last result |

Family words: 346, about 2:18.

### Characters and performance (family 2 of 6)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| F2_01 | 4.4 | Part two. Characters and performance. Make them talk, move, and transform. | FAMILY 2: CHARACTERS AND PERFORMANCE (title card) |
| S07_01 | 7.6 | Lip Sync. Upload a portrait and a voice recording. Pick a model, press Sync Lip, and your portrait talks. | LIP SYNC / Portrait + audio = talking video |
| S07_02 | 8.4 | Already have a video? Switch to video mode, add new audio, and re-sync it. Sixteen models, ten of them image based. | LIP SYNC / 16 models (10 image-based) |
| S06_01 | 7.6 | Motion Control. Upload a reference video and a character picture, press generate, and your character performs the same moves. | MOTION CONTROL / Copy the moves |
| S10_01 | 12.0 | Body Swap. Take a video of a performance, add a new character picture, and press Swap Body. The new character takes over the performance, and the video joins your gallery. | BODY SWAP / Swap the performer |
| S12_01 | 8.4 | AI Influencer Studio. Build a character by clicking pictures, not writing prompts. Eyes, skin, hair, style. Twenty groups of picture options. | AI INFLUENCER / Click, don't type |
| S12_02 | 7.2 | Press Generate Character, and the image appears. Then personalize it for a business, or post it to social. | AI INFLUENCER / Generate Character |
| S11_01 | 8.0 | VFX Studio. Sixty four AI effects, forty seven camera moves, and nine big screen effects, all from a single image. | VFX STUDIO / 64 + 47 + 9 |
| S11_02 | 5.6 | Pick one, add your picture, press generate, and a window opens with your video. | VFX STUDIO / Your video is ready |

Family words: 173, about 1:09.

### Edit and finish (family 3 of 6)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| F3_01 | 4.0 | Part three. Edit and finish. Cut, fix, caption, and polish. | FAMILY 3: EDIT AND FINISH (title card) |
| S04_01 | 10.4 | AI Clipping. Give it one long video and ask for the funniest, most energetic moments. Short clips land in a gallery, and they play on hover. | AI CLIPPING / One video, many clips |
| S04_02 | 8.8 | Or turn on Coordinates Only. You get a timeline with each highlight's start and end, and one click jumps right to it. | AI CLIPPING / Timeline Seek Mode |
| S13_01 | 7.6 | Layers Studio. It splits a flat picture into separate layers. Step through them, hide one, or download them all. | LAYERS STUDIO / Layer decomposition |
| S13_02 | 7.2 | Then color grade with live sliders. Bloom, halation, film grain. Drag a slider, and the canvas updates instantly. | LAYERS STUDIO / Live color grading |
| S14_01 | 8.4 | Edit Studio. A shelf of fourteen one purpose tools. Open a card, and you get just the inputs that tool needs. | EDIT STUDIO / 14 one-purpose tools |
| S30_01 | 9.2 | Caption Studio. Free, and it runs on your own device. Thirty two caption looks, with the highlight moving as each word is spoken. | CAPTION STUDIO / 32 caption looks. Free. |
| S30_02 | 6.0 | Then burn them in. Render video, free, right in your browser, and download the result. | CAPTION STUDIO / Free render |
| S32_01 | 10.4 | SmartDownloader. Paste a link to a video you have the right to use, press fetch. You see its title, its length and every format with its size before anything is saved. | SMARTDOWNLOADER / Link -> fetch |

Family words: 180, about 1:12.

### Plan and brand (family 4 of 6)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| F4_01 | 5.2 | Part four. Plan and brand. Plan the shots, and lock in the look. | FAMILY 4: PLAN AND BRAND (title card) |
| S15_01 | 8.0 | Storyboard. Plan the video before you make it. Add your characters, then set each scene's shot, angle, lens, and aperture. | STORYBOARD / Shot Editor |
| S15_02 | 6.4 | Then press generate, and the scenes render as one video that plays right on the page. | STORYBOARD / Generate Storyboard |
| S24_01 | 10.8 | Motion Director. Describe your product film. It captures your site, lays out the storyboard shot by shot, and builds a film you can play in the chat. | MOTION DIRECTOR / Ink Press: capture to film |
| S24_02 | 8.0 | Open it in the workbench for a multi track timeline. Select a clip, and edit its text, shot, and length. | MOTION DIRECTOR / Editable film timeline |
| S19_01 | 10.8 | Brand Studio. Paste a website and it builds an editable Brand DNA. Pick a campaign goal and a concept, then generate on brand images for eight platforms. | BRAND STUDIO / Website -> Brand DNA -> campaign |
| S18_01 | 7.6 | Photo Studio. Six categories, thirty looks. Pick one, add your product, and place it in a studio grade scene. | PHOTO STUDIO / 30 photoshoot styles |
| S20_01 | 8.8 | The Go-AI design agent. You chat with it. Open the thirty ready made templates, type logo or thumbnail, and the list narrows. | GO-AI DESIGN AGENT / 30 templates |
| S20_02 | 7.6 | It shows a plan with the cost of each step. Approve it, and the assets appear in the chat. | GO-AI DESIGN AGENT / Plan, approve, assets |
| S25_01 | 9.2 | GO Viral. A feed of viral prompts. Open one, copy it, or send it straight to Image, Thumbnail, AI Influencer, or Marketing Studio. | GO VIRAL / Viral prompt feed |

Family words: 206, about 1:22.

### Automate (family 5 of 6)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| F5_01 | 4.0 | Part five. Automate. Build it once, and let it run. | FAMILY 5: AUTOMATE (title card) |
| S21_01 | 12.0 | Workflows. Open a template like Product Launch Kit, describe your product, pick a style, and press Run Workflow. The images appear. Or build your own on a full node canvas. | WORKFLOWS / Template or node canvas |
| S21_02 | 8.4 | Run All shows the total cost up front, then runs every node in order and fills each one with its result. | WORKFLOWS / Run All |
| S22_01 | 9.2 | Agents. Build an AI specialist once, with a standing instruction. Then chat with it whenever you need a script or a shot list. | AGENTS / Reusable AI specialists |
| S23_01 | 11.6 | Recipes. Ready made starting points. Open one, and the studio opens with the prompt filled in. Or run a multi step workflow, and see the cost per run first. | RECIPES / Recipes and workflows |
| S26_01 | 7.6 | The MuAPI Studio tab. Pick any model in the catalog, set its options, see the estimated price, and generate. | MUAPI STUDIO / Any model, price shown first |
| S27_01 | 8.4 | AI Apps. A catalog of thirty eight ready made apps. Search it, or filter by category, like image, video, and marketing. | AI APPS / 38 apps, search and filter |

Family words: 153, about 1:01.

### Publish and grow (family 6 of 6)

| Id | Sec | Spoken line | On-screen kinetic text |
|---|---|---|---|
| F6_01 | 4.8 | Part six. Publish and grow. Get it seen, and get it sent. | FAMILY 6: PUBLISH AND GROW (title card) |
| S28_01 | 9.6 | Video Pages. Turn a video into a branded landing page. Click a design, and the full page opens with your video already in it. | VIDEO PAGES / Video -> landing page |
| S28_02 | 6.4 | Then save it, publish it, and copy the link. The page gets its own shareable link. | VIDEO PAGES / Publish and copy link |
| S29_01 | 7.2 | Social Publishing. From any finished result, post to social. Choose from eight platforms, YouTube, Instagram, TikTok, and more. | SOCIAL PUBLISHING / 8 platforms |
| S29_02 | 9.2 | Review everything in one place, then press publish. In this demo nothing is posted, but you see each destination with a view link. | SOCIAL PUBLISHING / Review and Publish |
| S31_01 | 8.4 | Video Outreach. Write one message with merge tags, import your list, and each person's preview shows their own name and company. | VIDEO OUTREACH / One video, personal messages |
| S33_01 | 7.2 | SmartWarmupAI. A full cold email workspace. Mailboxes, campaigns, one inbox for replies, and analytics with charts over time. | SMARTWARMUPAI / Cold email workspace |

Family words: 132, about 0:53.
