---
name: Landing motion polish and load speed (hero background loop, entrances, phone glow, pricing card, cursor, hiding header, lazy studio and modal)
area: landing
status: live
added: 2026-12-02
pr: TBD
route: Landing page (go.smartvid.app) > hero background, industry rows, Seedance reel, testimonials, FAQ, pricing, final CTA, footer, header
code:
  - components/landing/Reveal.tsx
  - components/landing/fx/AmbientGlow.tsx
  - components/landing/fx/CustomCursor.tsx
  - components/landing/headerVisibility.ts
  - components/landing/LandingNav.tsx
  - components/landing/LandingPage.js
  - components/landing/FaqAccordion.tsx
  - app/globals.css
  - src/shared/personalization/lazyModal.tsx
  - components/landing/HeroSection.js
  - components/landing/useHeroVideoReady.js
  - components/landing/fx/HeroScene.tsx
  - components/landing/fx/ParticleField.tsx
  - components/landing/fx/DesktopOnly3D.tsx
  - components/landing/fx/canRender3D.ts
  - components/landing/fx/FrameCap.tsx
  - components/landing/VideoCreateTargetPicker.tsx
  - public/landing/hero-bg.mp4
  - public/landing/hero-bg-sm.mp4
  - public/landing/hero-bg-poster.jpg
  - public/landing/personalized
---

## What it does
A second round of motion on the landing page:
- **Hero background video wall.** Behind the first screen, 16 of the site's own personalized business videos (`public/landing/personalized/`) drift in four columns, so visitors see at a glance what video personalization is: real people, each video carrying its own business's badge, headline and offer.
  - It is a seamless 12-second loop: each column moves exactly one set of tiles per loop, and each tile's 4-second clip crossfades its end into its start.
  - Desktop gets 1280×720 (`hero-bg.mp4`, about 1.35 MB) and phones the middle two columns at 480×540 (`hero-bg-sm.mp4`, about 490 KB), chosen with `<source media>`.
  - An earlier abstract AI loop is kept as `public/landing/hero-bg-abstract.mp4`.
  - A dark wash keeps the headline readable, and the bottom fades into the page.
  - The diagram video under the overview player (`hero-converge.mp4`) is now its still poster. The mp4 stays in `public/landing/`.
- **Headline at once.** The hero headline is never hidden before the scripts run. Its lines only settle (a small rise and a blur that clears) instead of sliding up from behind a mask, so the page's main content paints on first render.
- **Section entrances.** The industry rows, Seedance reel, testimonials, FAQ items, final CTA and footer now fade up as you reach them. Before, only their headings did.
- **Phone backgrounds.** Phones and tablets get a soft, slowly drifting glow behind the hero and the final CTA, where the desktop 3D scenes never show.
- **Pricing card.**
  - A coloured spotlight follows the mouse.
  - A soft glow appears on hover.
  - The feature checkmarks draw in one by one.
- **Cursor follower (desktop only).** A glowing ring trails the mouse and grows over links and buttons. The normal cursor always stays visible.
- **Hiding header.** The header slides away while you scroll down and comes back as soon as you scroll up.

Everything is still for visitors who ask their device for reduced motion.

**Load speed.** The landing page now loads less up front:
- **The embedded studio** loads and starts only when the visitor nears it or jumps to it (`NearViewport` in `LandingPage.js`). A static `StandaloneShell` import used to pull the whole studio into the first download.
- **The Personalization Modal** loads on first open (`lazyModal.tsx`). Its code is fetched as soon as the pointer or keyboard focus reaches a card's buttons, so the click is usually instant; otherwise a spinner shows briefly.
  - The landing page imports the provider and hook from their own files, not the `@/shared/personalization` barrel, which also re-exports the modal.
- **The hero background loop** waits until the page has loaded and the browser is idle; its 59 KB poster shows first. Reduced-motion visitors get the poster only and never download it.
- **The 3D hero panels** use 640px copies (`public/landing/hero-panes/`).
- **The desktop 3D scenes** (hero panels and the particle field) cost less to draw:
  - they're capped at 30 frames a second (`FrameCap`, with `frameloop="demand"`);
  - they draw at 1× pixel density without antialiasing; they sit behind a soft mask, so it doesn't show;
  - `canRender3D()` skips them on software WebGL (SwiftShader, llvmpipe) and on machines reporting 4 or fewer CPU cores or 4 GB or less memory. Those visitors keep the hero's CSS backdrop. Add `?force3d=1` to the URL to skip that device check when measuring.
- **The "Open in…" picker** renders into `<body>`, so carousel and reel transforms can't trap it inside a card.

## Where in the app
Landing page (go.smartvid.app):
- the industry rows, Seedance reel, testimonials, FAQ, pricing, final CTA and footer;
- the header at the top;
- the cursor follower on desktop;
- the phone glow behind the hero and the final CTA.

## Depends on
- **`Reveal`** (in-view fade-up).
  - It skips the animation entirely under reduced motion.
  - It removes the animation class when the fade ends. Otherwise the leftover `transform` would trap `position: fixed` children, such as the "Open in…" picker, inside the card.
- **`AmbientGlow`** renders only where `DESKTOP_MOTION` doesn't match, which is where `DesktopOnly3D` renders nothing. It is pure CSS (`.fx-ambient-*` in `app/globals.css`) and pauses while off screen.
- **`CustomCursor`** renders only with `DESKTOP_MOTION` (fine pointer, wide screen, no reduced motion), in a portal.
  - It steps aside over dialogs, the embedded studio (`#studio`), `[data-lenis-prevent]`, form fields and iframes.
  - Add `data-cursor` to an element to make the ring grow over it, or `data-cursor="none"` to hide it there.
- **The hiding header** uses `nextHeaderHidden()` (`headerVisibility.ts`):
  - it hides after 120px of scrolling down and shows on any scroll up;
  - it always shows near the top, while focus is inside it, and while an in-page jump runs (`jumpInProgress()` in `fx/SmoothScroll.tsx`).
  - It publishes `--landing-header-visible`, so the sticky industry bar moves up into the freed space. Jump offsets keep using `--landing-header-h`.

## How to test
- Unit tests: `components/landing/__tests__/landingFx.test.tsx` covers:
  - the header rules;
  - when the cursor and glow appear;
  - where the cursor hides;
  - Reveal under reduced motion and after its fade;
  - the 3D device check and the 30 fps cap;
  - that the pre-script hide (`.hero-pending`) never covers the headline;
  - the background loop gate (`useHeroVideoReady`), including reduced motion turned on or off mid-visit.
- By hand:
  1. Scroll the landing page on desktop and on a phone. Sections fade up, and the header hides going down and returns going up.
  2. Hover the pricing card.
  3. On a phone, look at the hero.
  4. Turn on "reduce motion" in the OS: nothing should move.
  5. Tap a nav link. The header stays visible during the jump, and the section lands just below it.
