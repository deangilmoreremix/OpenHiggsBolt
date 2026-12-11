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
Text boxes are sized from an average character width measured on the bundled bold face, and text wraps inside a box that is never wider than 90% of the frame, so a wider brand font wraps onto more lines and cannot run off the sides. Nothing re-measures the box for the chosen font, so a very wide font (measured at regular weight against the bundled face's Inter base: JetBrains Mono, Cinzel, Archivo Black and Orbitron are about 15 to 30% wider than Inter) can make a long line wrap one line more than the box was sized for. Preview and export use the same box function, so they still match. Re-fitting boxes per font touches the geometry that placement, snapping and clamping all share, so it is not done yet; check long headlines in those fonts in the preview.

## Depends on
A discovered business profile. No AI credits and no network call for either.

## How to test
Discover a business with a published font and slogan, open Prepare this video, approve a tone: the suggested lines change and each keeps its source.

Status: built and unit-tested, not live-verified. Not checked in a browser; export-versus-preview font match relies on the existing embedded-font path and has not been compared frame by frame.


## Fonts read from the page a browser showed
For a page the worker has to open in a headless browser (one that is empty until JavaScript runs), the worker also asks the browser what it actually drew: the font family, weight and style of the first heading and of the page body. These fill the brand's heading and body fonts first, so they win over the stylesheet rules; the stylesheet fills whatever the browser did not report. A page that was fetched as plain HTML is not opened in a browser, so for those sites the fonts still come from the CSS rules only. A system font (Arial, Roboto, system-ui and the like) is never reported as a brand font, and nothing is guessed. Needs the redeployed worker; not yet run against a real site.
