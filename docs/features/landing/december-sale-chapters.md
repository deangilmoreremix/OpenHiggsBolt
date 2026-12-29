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
  - marketing/december-chapters/chapter-free.html
  - marketing/december-chapters/chapter-thumbs.html
  - marketing/december-chapters/chapter-pages.html
  - marketing/december-chapters/go-chapters.css
  - marketing/december-chapters/go-chapters.js
  - marketing/december-chapters/preview.js
---

## What it does
Adds four chapters to the sale page: the Personalization Modal, free rendering on your computer, personalized thumbnails and Video Pages. Each has an auto-playing window made from the live app (screenshots, and for rendering a clip rendered in the browser) and four groups of features.

## Where in the app
The separate static sale site. Not published.

## Depends on
The sale page's `#studios` section and its `site.css` styles.

## How to test
`python3 marketing/december-chapters/apply_chapters.py <copy of the site>`, then `node marketing/december-chapters/preview.js <copy>/index.html <output dir>`.
