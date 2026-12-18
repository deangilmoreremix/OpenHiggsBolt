---
name: Landing smooth scrolling, scroll effects and in-page jumps
area: landing
status: live
added: 2026-10-29
pr: deangilmoreremix/OpenHiggsBolt#238
route: Landing page (go.smartvid.app) > nav links, IndustryNav, "Watch More", #section links
code:
  - components/landing/fx/SmoothScroll.tsx
  - components/landing/fx/NearViewport.tsx
  - components/landing/fx/ScrollFx.tsx
  - components/landing/fx/gsap.ts
  - components/landing/IndustryNav.tsx
  - components/landing/LandingPage.js
---

## What it does
On desktop, the landing page scrolls smoothly, and section headings reveal line by line as they come into view.

Links to a section always land just below the sticky header, on desktop and phones. That covers:
- the top nav;
- IndustryNav;
- "Watch More";
- opening the page with a `#section` link.

The jump still lands right when the sections it passes are still loading or resize late. Scrolling, tapping, clicking or typing stops a jump at once, so the page is never pulled back.

The header slides away while scrolling down (see `landing-motion-polish.md`), but it stays shown during a jump, so a section always lands just below it.

## Where in the app
Landing page (go.smartvid.app). The links are:
- **Top nav:** Studio, Workflow, Pricing, FAQ.
- **IndustryNav:** the sticky bar of industry chips. Its jumps also clear the bar.
- **The gallery and "Watch More" links.**
- **Any URL with a `#fragment`.**

## Depends on
- **Lenis smooth scrolling.**
  - It runs only with a precise pointer (mouse or trackpad), when reduced motion is off.
  - It is driven by GSAP's ticker.
  - It pauses while a modal locks the page.
  - Touch devices keep the browser's native scrolling.
- **GSAP plugins:** ScrollTrigger, SplitText (heading reveals in `ScrollFx.tsx`) and Flip.
- **`NearViewport` deferred sections.** A jump first fires `landing:mount-all`, so every section is in place before it measures.
- **`scrollToTarget()` in `SmoothScroll.tsx`:**
  - on phones, it watches the native glide;
  - if a ScrollTrigger refresh cuts the glide short, it glides again;
  - it then keeps the target aligned until the layout has been still for 1.5s, and again after any late height change, for up to 8s in all.
  - The Workflow section pinned by ScrollTrigger is measured by its pin-spacer.

## How to test
On the landing page, in a phone-sized browser (iPhone 13 emulation) and on desktop:
1. Click each nav link, a few IndustryNav chips and "Watch More".
2. Each section should end up just below the header (and below the IndustryNav bar for industry rows), and stay there.
3. Then, during a jump, scroll yourself: the page must stay where you scrolled it.
