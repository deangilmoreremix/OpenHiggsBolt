---
name: Landing workflow story
area: landing
status: live
added: 2026-12-02
pr: ""
route: /#workflow
code:
  - components/landing/WorkflowStory.tsx
  - components/landing/LazyVideo.tsx
  - src/data/studioDemos.ts
---

## What it does
The "From idea to shipped campaign in one loop" section on the landing page. Four steps (Brief, Generate, Refine, Launch) light up as you scroll, and each one shows a real studio walkthrough clip: Marketing, Video, Edit and Social Publishing (`public/demos/<id>.mp4`). Steps are also buttons, so you can jump to one.

## Where in the app
Landing page, `#workflow`, after the embedded studio and before Pricing. Desktop pins the section while scroll drives the active step and the clip sits under the headline. Phones and reduced-motion visitors are not pinned; the active step shows its clip inline.

## Depends on
`LazyVideo` (lazy load, in-view play, playback limiter, reduced-motion poster), the studio demo clips and posters, GSAP ScrollTrigger (`fx/gsap.ts`).

## How to test
`npx vitest run components/landing/__tests__/WorkflowStory.test.tsx`; then open `/#workflow` at 1440px and 390px and scroll through all four steps.
