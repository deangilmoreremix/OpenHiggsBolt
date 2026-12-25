# Edit Studio audit (production, read-only)

Checked on https://go.smartvid.app/studio/edit with the QA test account on 25 Dec 2026. Every tool and app page was opened by its address (`/studio/edit/<slug>`). Nothing was generated, saved or sent; the saved sign-in session was deleted afterwards.

**Result:** 93 pages (21 tools + 72 apps), all 93 loaded, 0 failed requests (HTTP 400 or higher), every page has a Generate button. This matches the repo (`packages/studio/src/editTools.js`, `editApps.json`) and the v3.2 video narration ("twenty one tools", "seventy two apps in seven groups").

What was **not** checked: what any Generate press produces (it spends credit), and whether each app's result looks right.

## Tools (21)

| Tool | Uploads | Menus | Prompt box | Page says |
|---|---|---|---|---|
| AI Image Generator | 0 | 3 | yes | Describe a picture and generate it with Nano Banana, Flux, GPT Image, Seedream a |
| AI Video Generator | 0 | 5 | yes | Turn a prompt into a video clip using the latest text-to-video models. |
| Image to Video | 1 | 3 | yes | Upload a photo and bring it to life as a video, guided by an optional prompt. |
| Image Upscale | 1 | 2 | no | Increase resolution and recover detail in low-quality images. |
| Background Remover | 1 | 1 | no | Remove the background from any image and get a transparent PNG. |
| Watermark Remover | 1 | 2 | no | Remove watermarks, logos, captions and unwanted text from videos. |
| Face Swap | 2 | 2 | no | Replace a face in a video or image with the face from a reference photo. |
| Product Shot | 1 | 2 | yes | Place a product photo into a professional, on-brand scene. |
| Lip Sync | 2 | 2 | no | Sync a video or portrait to an audio track for realistic talking footage. |
| AI Image Editor | 1 | 3 | yes | Change objects, styles, clothes or lighting in a photo by describing the edit. |
| AI Video Editor | 3 | 3 | yes | Edit an existing video with a prompt: change the scene, style or subject. |
| Motion Controls | 2 | 4 | yes | Drive new characters and assets with the motion and camera of a reference video. |
| AI Audio & Music | 0 | 5 | yes | Generate music, speech and sound effects from text. |
| Anime Generator | 0 | 2 | yes | Create anime-style artwork from a prompt, or turn a photo into Ghibli-style art. |
| Remove Object | 2 | 1 | no | Paint over anything you want gone and the AI fills the gap. |
| Extend Image | 1 | 1 | no | Upload a photo and the AI paints in more scene around its edges. |
| Reframe | 1 | 4 | no | Re-crop and re-compose an image for a new aspect ratio. |
| Change Dress | 2 | 1 | no | Upload a photo of a person and the outfit to put on them. |
| Enhance Skin | 1 | 1 | no | Professional, natural-looking skin retouching for portraits. |
| Colorize | 1 | 1 | no | Bring black-and-white photos to life in full color. |
| Add Watermark | 2 | 2 | no | Place a watermark or logo on any image. |

## Apps (72, 7 groups)

**Enhance & Style (6):** AI Stylist (image), Outfit Swap (image), Style Snap (image), Outfit Vending (image), Glitter Sticker (image), Outfit Shot (video)

**Games & Characters (10):** Game Dump (image), Nano Strike (image), Nano Theft (image), Simlife (image), Plushies (image), 3D Render (image), 3D Figure (image), Pixel Game (image), Brick Cube (image), Sketch to Real (video)

**Ads & Products (19):** Click to Ad (video), ASMR Add-On (video), ASMR Classic (video), Poster (image), Chameleon (video), ASMR Host (video), Packshot (video), Macro Scene (video), Magic Button (video), Truck Ad (video), Giant Product (video), Bullet Time White (video), Kick Ad (video), Billboard Ad (video), Graffiti Ad (image), Bullet Time Splash (video), Fridge Ad (video), Volcano Ad (video), Macroshot Product (image)

**Face & Identity (4):** Character Swap (image), Commercial Faces (image), Video Face Swap (video), Headshot Generator (image)

**Video Editing (6):** ClipCut (video), Urban Cuts (video), Sticker Match Cut (video), Breakdown (image), Japanese Show (image), Video Background Remover (video)

**Trending (20):** Yes Kiss (video), Latex (video), J-Magazine (video), Roller Coaster (video), 60s Cafe (video), Victory Card (video), Sand Worm (video), Skibidi (video), J-Poster (video), Mascot (video), Storm Creature (video), Burning Sunset (video), On Fire (video), Comic Book (video), Cloud Surf (video), Mukbang (video), Melting Doodle (video), Giallo Horror (video), Renaissance (video), Rap God (video)

**Professional (7):** Angles (image), What's Next (image), Shots (image), Zooms (image), Behind the Scenes (video), Transitions (video), Color Grading (image)

Of the 72 apps, 45 make video and 27 make images. Every app page has one upload box and a style or prompt choice; only 3 apps (Professional group) have sliders.

## What the video shows

The v3.2 scene shows the tool shelf, the filter chips, the apps scrolling by (all seven groups), and one app page (AI Stylist). It names the seven groups in the narration but no single app besides AI Stylist, and shows no app result. Showing results would need real runs (about $0.2 to $0.5 each on the cheaper models).
