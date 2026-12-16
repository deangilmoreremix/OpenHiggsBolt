---
name: Landing page from a business profile
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization > Preview and approve > Create landing page
code:
  - src/shared/personalization/landingPageHandoff.ts
  - src/shared/personalization/guided/StepPreviewApprove.tsx
  - src/lib/landingPages/customerProfile.js
  - src/apps/video-pages/CustomerPanel.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
---

## What it does
After a video is finished, "Create landing page" opens Video Pages with the video chosen. The business's saved profile appears there as
"From their website" suggestions. Customer quotes and opening hours are only written into a page when you tick that item ("I have
permission to quote this" / "These hours are current"). Quotes carry the author and the website they came from. The page starts as
a draft. Nothing here changes your own call to action.

## Where in the app
Preview and approve > Create landing page. The page needs a link other people can open, so a video that only exists in your browser
must be uploaded to the Asset Library first; the button explains this.

## Depends on
The Video Pages studio. A saved business profile with testimonials that name their author and hours that have a source page.

## How to test
Finish a video, upload it, click Create landing page, choose a design that has a testimonial card, tick one quote and the hours:
the quote and the footer hours appear, the page is a draft. Leave them unticked: neither appears.
