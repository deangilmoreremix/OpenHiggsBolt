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
The "From idea to shipped campaign in one loop" section on the landing page. It shows how a workflow runs, using one real Workflows Studio recording (`public/demos/workflows.mp4`, 41s) cut into four chapters, one per step. Each step plays its chapter once and holds the last frame:
1. Brief: pick a template, type the brief (14s to 27.5s)
2. Generate: Run workflow, the pipeline executes (28s to 30.3s)
3. Refine: the outputs come back (30.5s to 34.8s)
4. Launch: "The whole workflow, completed" (35s to 37.2s). The clip stops before its end card, and does not show exporting or publishing itself.

Chapter times are `CHAPTERS` in `WorkflowStory.tsx`; if the recording is rebuilt, re-check them (contact sheet with `ffmpeg -vf fps=1/2,tile`). Steps are buttons, so you can jump to one. An "Open the Workflows studio" link goes to `/studio/workflows`.

## Where in the app
Landing page, `#workflow`, after the embedded studio and before Pricing. Desktop pins the section while scroll drives the active step and the clip sits under the headline. Phones and reduced-motion visitors are not pinned; the active step shows the clip inline.

## Depends on
`LazyVideo` (lazy load, in-view play, playback limiter, reduced-motion poster, and its `range` prop for play-once-and-hold chapters), the Workflows studio demo clip and poster, GSAP ScrollTrigger (`fx/gsap.ts`).

## How to test
`npx vitest run components/landing/__tests__/WorkflowStory.test.tsx components/landing/__tests__/LazyVideo.test.tsx`; then open `/#workflow` at 1440px and 390px and scroll through all four steps.
