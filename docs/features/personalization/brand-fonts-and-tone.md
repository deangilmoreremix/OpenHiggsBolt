---
name: Brand fonts and tone for the video
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Personalize > Prepare this video from the website
code:
  - src/shared/personalization/fontRecommend.ts
  - src/shared/personalization/brandTone.ts
  - src/shared/personalization/PersonalizationPlanPanel.tsx
---

## What it does
- **Fonts:** the website's heading and body fonts are matched to the nearest font the editor already embeds (a recommendation with the reason). The website's own font files are never downloaded or reused. Applying it uses the existing caption font path, so preview and export use the same embedded font. Nothing is invented: an unknown font gets a plain sans default and says so.
- **Tone:** a tone is inferred from the site's own wording and labelled as a guess with the words it came from. Nothing changes until a person approves a tone. An approved tone changes the suggested headline, call to action, offer line, spoken script, captions, opening and closing text and landing copy. Lines are templates built only from published facts; a line whose fact is missing is not produced.

## Text fit with a brand font
### Weight and style follow the website

The crawler reports the weight (100 to 900) and style (normal or italic) the website draws its heading and body fonts in. The plan's "Brand fonts" row carries them with the matched font, and applying it stores `headingWeight`, `bodyWeight`, `headingStyle` and `bodyStyle` beside the heading and body fonts in the project's brand fonts. Old projects have none of these and draw exactly as before (headline, business name, offer and call to action at 800; tagline at 500; upright).

The editor draws only the fonts it embeds, and each embeds specific faces: a variable file covering a weight range, a few static weights, or one weight. Asking the browser for a weight or an italic the file does not hold makes it fake one, and a fake can differ between the live preview and the exported frame. So the value is snapped to a face the font really ships (`templates/fontFaces.ts`, checked against every font data file by `fontFaces.test.ts`):

- The nearest shipped weight is used, the lighter one on a tie. Oswald has no 800, so 800 is drawn 700; Anton has one weight, so any weight is drawn 400.
- Italic is drawn only for the 11 fonts that ship an italic (Inter, JetBrains Mono, Montserrat, Playfair Display, Plus Jakarta Sans, Poppins, Rubik, Roboto, Open Sans, Lato, IBM Plex Sans). For any other font it is drawn upright, and the plan row says so. The weight is then taken from the italic faces (Lato italic has only 400 and 700).
- Nothing above 800 is drawn: text boxes are sized from the 800 face, so a heavier face would run wider than the box and wrap an extra line. A 900 on the site is shown as 800, and the row says "900 shown as 800 to keep text inside its box".
- A layer the customer gave its own font keeps that font and gets no brand weight or style. Where the website gave no weight, the role keeps its own weight.

It applies to the headline, business name, offer, tagline and call to action layers and to the end card. Opening and closing design templates keep the weights their own designs set. The exact weights and italics are loaded before a frame is captured (the same delay used for the brand font itself), so a preview frame and an in-browser export frame use the same face, with no font request. Captions keep their own weight controls.

Checked in a browser by drawing the embedded fonts at several weights and styles (a component render, not an exported video); a real export of a personalized video has not been run.

Text boxes are sized from an average character width measured on the bundled face (Inter) at weight 800, and text wraps inside a box that is never wider than 90% of the frame, so text cannot run off the sides.

**Wide brand fonts get a wider box.** The average width has about 8% of headroom over the bundled face, so a font that draws wider than that used to overflow its box or wrap one line more than the box was sized for. Each embedded font's real width was measured in a browser (ten representative lines, heaviest face up to 800, against Inter at 800) and the fonts wider than the headroom now widen their box by that factor: Syne +59%, JetBrains Mono +18%, Orbitron +14%, Cinzel +13%, Archivo Black +12%, Montserrat +8%, Lexend +7%, Sora +5%, Open Sans and Poppins +4%, Rubik, Fraunces and Be Vietnam Pro +3% (`templates/fontWidth.ts`). Narrower fonts and the bundled face keep exactly the box they always had, so a project without a brand font is unchanged. The same factor feeds the box, the editor's wrap estimate, snapping, the caption blockers and the layout-quality and placement checks, so they all agree with what the video draws, and preview and export still use the one `toBox` function.

Measured in a browser on eight sample lines at 6% text size: lines overflowing their box went from 8 to 2 (Syne), 8 to 0 (JetBrains Mono), 6 to 1 (Orbitron), 5 to 1 (Cinzel) and 3 to 1 (Archivo Black). What is left is one case that the bundled face has too: a short name heavy in capitals ("SmartVideo GO") draws about 3% wider than the estimate, which centers and overflows by a few pixels. A line that needs more than 90% of the frame (a 42-character headline in Syne) still wraps, by design. This is a component-level check, not an exported video.

## Depends on
A discovered business profile. No AI credits and no network call for either.

## How to test
Discover a business with a published font and slogan, open Prepare this video, approve a tone: the suggested lines change and each keeps its source.

Status: built and unit-tested, not live-verified. Not checked in a browser; export-versus-preview font match relies on the existing embedded-font path and has not been compared frame by frame.


## Fonts read from the page a browser showed
For a page the worker has to open in a headless browser (one that is empty until JavaScript runs), the worker also asks the browser what it actually drew: the font family, weight and style of the first heading and of the page body. These fill the brand's heading and body fonts first, so they win over the stylesheet rules; the stylesheet fills whatever the browser did not report. A page that was fetched as plain HTML is not opened in a browser, so for those sites the fonts still come from the CSS rules only. A system font (Arial, Roboto, system-ui and the like) is never reported as a brand font, and nothing is guessed. Needs the redeployed worker; not yet run against a real site.

## How the weight and italic are checked in a real browser

`node scripts/check-font-render.mjs` draws one headline through the app's own brand-font code in Chromium (Inter, Poppins, Oswald, Anton) and compares the pixels. It checks that a brand font's weight and italic really change what is drawn, that a weight or italic the font does not ship is drawn as the nearest real face (never as a fake bold or a fake slant the browser would add), and that no network request is made. It draws on a canvas, so it covers the font code and the embedded faces; it is not an exported video file.
