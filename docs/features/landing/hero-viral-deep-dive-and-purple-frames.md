---
name: Landing hero: GO AI Viral deep dive and purple video frames
area: landing
status: beta
added: 2026-12-03
route: / (landing page hero)
code:
  - components/landing/HeroSection.js
  - components/landing/VslPlayer.tsx
  - components/landing/StudioDeepDivesSection.tsx
  - components/landing/InteractiveStudioSection.tsx
  - components/landing/WorkflowStory.tsx
  - app/globals.css
  - src/data/studioDeepDives.ts
---

## What it does
- The master overview video (VSL) poster is the frame at 1 second ("STOP SCROLLING"), in `public/vsl/smartvideo-go-vsl.jpg`.
- The GO AI Viral offer card in the hero plays the GO AI Viral deep dive (`public/deep-dives/go-ai-viral.mp4`, about 2:10) instead of the personalization clip.
- Major videos use the `.landing-frame` class: a vibrant purple outline with rounded corners and a soft glow.

## Where in the app
Landing page `/`: hero videos, the Full tour player, deep dive and workflow players.

## How to test
Open `/`, check the master video poster, scroll to "Plus, with GO AI Viral" and press play on its video, and look for the purple outline on the major players.
