---
name: Landing motion polish (section entrances, phone glow, pricing card, cursor, hiding header)
area: landing
status: live
added: 2026-12-02
pr: TBD
route: Landing page (go.smartvid.app) > industry rows, Seedance reel, testimonials, FAQ, pricing, final CTA, footer, header
code:
  - components/landing/Reveal.tsx
  - components/landing/fx/AmbientGlow.tsx
  - components/landing/fx/CustomCursor.tsx
  - components/landing/headerVisibility.ts
  - components/landing/LandingNav.tsx
  - components/landing/LandingPage.js
  - components/landing/FaqAccordion.tsx
  - app/globals.css
---

## What it does
A second round of motion on the landing page:
- **Section entrances.** The industry rows, Seedance reel, testimonials, FAQ items, final CTA and footer now fade up as you reach them. Before, only their headings did.
- **Phone backgrounds.** Phones and tablets get a soft, slowly drifting glow behind the hero and the final CTA, where the desktop 3D scenes never show.
- **Pricing card.**
  - A coloured spotlight follows the mouse.
  - A soft glow appears on hover.
  - The feature checkmarks draw in one by one.
- **Cursor follower (desktop only).** A glowing ring trails the mouse and grows over links and buttons. The normal cursor always stays visible.
- **Hiding header.** The header slides away while you scroll down and comes back as soon as you scroll up.

Everything is still for visitors who ask their device for reduced motion.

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
  - Reveal under reduced motion and after its fade.
- By hand:
  1. Scroll the landing page on desktop and on a phone. Sections fade up, and the header hides going down and returns going up.
  2. Hover the pricing card.
  3. On a phone, look at the hero.
  4. Turn on "reduce motion" in the OS: nothing should move.
  5. Tap a nav link. The header stays visible during the jump, and the section lands just below it.
