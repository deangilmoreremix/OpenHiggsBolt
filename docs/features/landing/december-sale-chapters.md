---
name: December sale page feature chapters
area: landing
status: planned
added: 2026-12-29
pr: none yet
route: smartvideo-go-december.netlify.app > before "Every studio"
code:
  - marketing/december-chapters/apply_chapters.py
  - marketing/december-chapters/chapter-modal.html
  - marketing/december-chapters/go-chapters.css
  - marketing/december-chapters/go-chapters.js
  - marketing/december-chapters/preview.js
---

## What it does
Adds feature chapters to the sale page. The first shows the Personalization Modal's four steps in an auto-playing window with real screenshots, then four groups of features. Chapters for free on-device creation, personalized thumbnails and Video Pages are not built yet.

## Where in the app
The separate static sale site. Not published.

## Depends on
The sale page's `#studios` section and its `site.css` styles.

## How to test
`python3 marketing/december-chapters/apply_chapters.py <copy of the site>`, then `node marketing/december-chapters/preview.js <copy>/index.html <output dir>`.
