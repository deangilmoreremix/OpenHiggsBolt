---
name: Video Pages - videos, offers and contact details from a website
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website; Video Pages editor > Business profile > Edit saved details
code:
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/factUtils.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/lib/landingPages/enhance/workerProfile.js
  - src/lib/landingPages/enhance/approvedView.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/profileVideos.js
  - src/lib/landingPages/puck/ImageField.jsx
  - src/lib/landingPages/puck/context.js
  - src/apps/video-pages/ProfileFactsReview.tsx
  - src/apps/video-pages/BusinessProfileReview.tsx
  - src/apps/video-pages/MediaChooser.tsx
  - src/apps/video-pages/PageEditor.tsx
  - services/scrapling-worker/business_extractor.py
  - services/scrapling-worker/schemas.py
  - scripts/e2e-video-pages/features-task03.cjs
---

## What it does
After Video Pages reads a business website, the review now also lists the videos, offers and contact details the site published.

Videos (video and source tags, YouTube, Vimeo and Wistia embeds, structured video data, og:video and direct mp4, webm and m3u8
links) show a title, a picture where one was published, the page they came from, whether they are a hosted file or an embed, and
when they were read. A video is used only when you approve it and say you own it or have a licence. Approved video files can be
picked in the Video player block and the media chooser. The page player plays files only, so an approved embed is offered as a
link on the page instead. Only https addresses are kept, nothing is downloaded or re-hosted, you can edit a title, remove a
video (it stays removed after a refresh) or add one by address, and at most 24 are shown.

Offers show their title, terms and validity dates exactly as published, with the source and read time. You can edit, approve,
remove and add offers. A discount, price or date the site did not publish stays empty. An offer whose end date has passed is
flagged as ended and kept in the list, but it is never put on your page. Approved live offers go to the page's offer bar,
countdown, package card or an Offers section.

Contact details (phone, email, address, hours, contact page, contact form) show their source and read time. Phone numbers and
emails are checked and shown in a normalized form; a value that is not a phone number or email is refused with a reason. You can
edit, approve, remove and add them. Only approved details appear on the page. An email that looks like a private person's
(free-mail address or first.last) is never approved automatically; you must confirm it is the business's own address. The review
reminds you that contact data must be the business's own published information.

Everything is saved with the page, comes back after a reload, and "Refresh from website" keeps what you typed and removed.

## Where in the app
Video Pages > New page > Create from website, then the review. In the editor: Business profile > Edit saved details.

## Depends on
The shared scraping worker (`services/scrapling-worker`): new `video_items` and `contact_points` fields and richer offer fields
(title, validity start, price). They are optional; the client works with older worker answers. The new worker code is not
deployed by this change and has not run on a live site.

## How to test
`node scripts/e2e-video-pages/features-task03.cjs` (Chromium, local stand-in worker and Supabase; no live worker run).
Unit: `npx vitest run src/lib/landingPages src/apps/video-pages`. Worker: `python -m pytest services/scrapling-worker/tests`.
