---
name: Video Pages - locations, customer quotes and shared business profiles
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website; Video Pages editor > Business profile > Edit saved details > Save to my clients; Video Outreach > Personalize
code:
  - src/lib/landingPages/enhance/locations.js
  - src/lib/landingPages/enhance/testimonials.js
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/lib/landingPages/enhance/workerProfile.js
  - src/lib/landingPages/enhance/approvedView.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/enhance/applySiteProfile.js
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/config.jsx
  - src/apps/video-pages/ProfileLocationsQuotes.tsx
  - src/apps/video-pages/BusinessProfileReview.tsx
  - src/apps/video-pages/SavedProfileBridge.tsx
  - src/shared/profileBridge/sharedProfile.ts
  - src/shared/profileBridge/profileBridge.ts
  - src/shared/profileBridge/savedProfileStore.ts
  - src/apps/video-outreach/VideoOutreachStudio.tsx
  - apps/video-outreach/src/lib/outreach/review/sharedProfile.js
  - apps/video-outreach/src/components/outreach/PersonalizedPanel.js
  - services/scrapling-worker/business_extractor.py
  - services/scrapling-worker/schemas.py
  - services/scrapling-worker/crawler.py
  - scripts/e2e-video-pages/features-task04.cjs
  - scripts/e2e-outreach/sharedprofile.cjs
---

## What it does
Locations (VP-010). The website reader now collects branches: name, address, phone, email, opening hours, a map or directions link, the
branch page, and where and when each was read. It reads Schema.org places (location, department, branchOf, PostalAddress, geo,
openingHoursSpecification), store-locator pages the crawler already follows, and address blocks. The review lists them. You can edit,
approve, remove and add branches. The same address written two ways is one branch (a typed address that matches another is flagged and
can be merged). A phone, email or link that is not valid stays empty. Opening hours are turned into days and times only when the text is
clear (for example Mon-Fri 9am-5pm); anything else is shown exactly as published. "Open now" is never worked out unless the website
published a time zone. Approved branches become a Locations section, the footer and the contact band. When a page is about one branch or
city, that branch comes first. A branch's phone and email never replace the call to action, button links, form destination or the sender's
own phone and email.

Customer quotes (VP-011). Quotes come from Review, Testimonial and AggregateRating markup, quote blocks and "what customers say" sections,
with the author's name, role and company, rating (only as published), source page, date and optional photo. Every quote starts
unapproved. It appears on a page only after you approve it AND confirm you have the right to reuse it. Quotes are copied word for word;
you can shorten one (it is marked edited and the original is kept) but not rewrite it, and no wording is generated. Quotes without a name
are flagged. Reviews from Google, Yelp, Trustpilot and similar platforms are flagged as needing the platform's and the reviewer's
permission, and stay blocked until you confirm that as well. An aggregate rating is shown only when the website published how many
reviews it is based on and where it comes from, exactly as published, never added to another rating. Duplicates are merged, at most 12 are
kept, and a refresh keeps your edits and removals.

Shared business profiles (VP-012). "Save to my clients" stores the reviewed profile in the existing saved clients, for your account only.
Personalization and Video Outreach start from it, and Video Pages reuses a saved client by website instead of reading the site again.
What travels is only what you approved: approved facts and branches, quotes you have permission for, and pictures you own or are licensed
to use. Discovery details (sources, confidence, removed items, original quote text, permission flags) are not shared. In Video Outreach's
Personalize tool, a prospect whose website has a saved profile shows it, and you can fill their business name, logo and licensed pictures;
the call to action and sender destinations are never touched. When both sides edited the same field the review shows the differences and you
choose "Use my version" or "Keep the saved version"; nothing is written before you choose. A profile for one business is never offered for
another, and one owner never sees another owner's profile.

## Where in the app
Video Pages > New page > Create from website, then the review (branches and customer quotes). In the editor: Business profile > Edit saved
details, and Save to my clients. In Video Outreach: Record > Personalize > Edit on a prospect.

## Depends on
The shared scraping worker (`services/scrapling-worker`): new optional location fields (region, postal code, page and map links, hours, geo,
time zone) and testimonial fields (role, company, photo, platform, source name). The client works with older worker answers. The worker
change is not deployed by this change and has not run on a live site. No new table or migration: the profile lives in the existing saved
client storage and in the page's saved Business profile.

## How to test
`E2E_OUT=<dir> SPECS="task04" NEXT_BUNDLER_FLAG="" bash scripts/e2e-video-pages/run.sh` (Chromium, stand-in worker and Supabase; the real review, the
real /p/ route) and `node scripts/e2e-outreach/sharedprofile.cjs` through `scripts/e2e-outreach/run.sh` (stand-in host). Unit:
`npx vitest run src/lib/landingPages src/apps/video-pages src/shared tests/outreach`. Worker: `python -m pytest services/scrapling-worker/tests`.
