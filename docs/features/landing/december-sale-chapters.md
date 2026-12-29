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
Adds four chapters to the sale page: the Personalization Modal, free creation on your computer, personalized thumbnails and Video Pages. Each feature that passed a live test is a numbered step with a looping usage clip, joined by a dotted arrow that draws itself. The steps are listed in `marketing/december-chapters/features.json`.

## Where in the app
The separate static sale site. Not published.

## Depends on
The sale page's `#studios` section and its `site.css` styles.

## How to test
`python3 marketing/december-chapters/apply_chapters.py <copy of the site>`, then `node marketing/december-chapters/preview.js <copy>/index.html <output dir>`.
