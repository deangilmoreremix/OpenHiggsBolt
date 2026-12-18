---
name: Video Pages - contact sections, logo import and logo versions (from the approved profile)
area: personalization
status: beta
added: 2026-12-17
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > New page > Create from website, and the page editor > Business profile
code:
  - src/lib/landingPages/enhance/contactSections.js
  - src/lib/landingPages/enhance/logos.js
  - src/lib/landingPages/enhance/extraSections.js
  - src/lib/landingPages/enhance/catalogItems.js
  - src/lib/landingPages/enhance/catalogSections.js
  - src/lib/landingPages/enhance/profilePatch.js
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/enhance/businessProfile.js
  - src/lib/landingPages/enhance/savedProfile.js
  - src/lib/landingPages/enhance/applySiteProfile.js
  - src/lib/landingPages/enhance/creationSummary.js
  - src/lib/landingPages/enhance/assetIntel.js
  - src/lib/landingPages/enhance/publishing.js
  - src/lib/landingPages/puck/profileBlocks.jsx
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/puck/config.jsx
  - src/styles/landing-pages/puck-pages.css
  - app/p/[slug]/page.tsx
  - app/p/[slug]/PublicPage.tsx
  - src/apps/video-pages/LogoVariants.tsx
  - src/apps/video-pages/SectionsPanels.tsx
  - src/apps/video-pages/WebsiteFlowPanels.tsx
  - src/apps/video-pages/LandingPagePickerModal.tsx
  - src/apps/video-pages/BusinessProfilePanel.tsx
  - services/scrapling-worker/crawler.py
  - scripts/e2e-video-pages/features-task08.cjs
---

## What it does
Three features that use only what the owner approved in the business profile. All are deterministic and free (no AI call).

**Automatic contact sections (VP-022).** A "Contact details" section (a new `ContactDetails` block) is filled from the approved business
name, phone, email, address, opening hours, contact page link, social links and branches. It uses the same picker, `autoFilled`
marker, apply, undo and "Refresh from approved profile" as the other sections: the owner picks which details, orders them and
applies; a hand edit is left alone by Refresh (it asks first). Details:
- A phone is shown in national form and dials the E.164 number (`tel:`); an email is a `mailto:` link; an address links to the
  approved map link, or to a plain directions search link built from the approved address. No map is embedded and nothing
  third-party loads before a click. Hours are shown as published.
- A business with two or more approved branches gets one card per branch, the matching branch first ("Your nearest branch"); with one
  branch the details are plain rows. A phone, email, address or hours already shown once is not repeated.
- Social links are https only and open in a new tab with `rel="noopener noreferrer"` (and an "opens in a new tab" note for screen
  readers).
- **Hide the email until a visitor clicks "Show email"** is an option the owner turns on. On the public page the address is removed
  on the server (HTML and page data) and replaced by an encoded value that a button decodes in the browser. This is a deterrent for
  simple scrapers, not secrecy: once shown, the address is public, and the owner's saved page and editor still hold the real address.
- **The sender stays the sender.** The business's own phone and email found on its website are the prospect's details. They never
  replace the sender's booking link, buttons, lead form destination, sender phone or email. The section's field names are chosen so the
  sender guard in `profilePatch.js` does not touch them, the guard (`restoreSenderOwned`) still runs after the section is added, and
  the pick step and the summary show a visible note saying so. Tests assert it.
- **Schema.org `LocalBusiness` JSON-LD** (with `openingHoursSpecification` only when the hours parse without doubt, and one node
  per branch) is written into the public page only from a section that is still exactly as filled from the approved details, so it
  never says more than the section shows. A protected email is left out. `<`, `>`, `&` and line separators are escaped so nothing can
  close the script.
- No approved detail: no section. The design's own contact text (footer line, contact band) is kept as before.

**Automatic logo import (VP-023).** The approved logo (category logo, approved, rights owned or licensed) fills the page's logo fields:
the menu bar (header), the hero (only when the owner assigns it), the footer and, with the owner's assignment, the browser tab icon
and the share image. A logo is shown only as a picture (`<img>`), never as inline code, so an SVG cannot run script on the page. It
keeps its own shape (width and height from the measurement, `auto` in CSS, `object-fit: contain`), has a maximum height per slot, and
its text alternative is the business name. When the logo and the background would not contrast (a white logo on a light page, or a
logo with its own background on a dark one) it sits on a backing chip. With no approved logo, or when the picture fails to load, the
business name shows as styled text, never a broken image. A logo typed by hand into a design field is kept (Refresh and "Apply logos"
ask first); a design's own `{{companylogo}}` placeholder or sample picture is not treated as hand typed.
- By default the page links to the picture on the website it came from, and the panel says so ("if that website moves or removes it,
  your page loses it"). **Keep a copy** (explicit, per logo) fetches the picture, cleans an SVG (scripts, `foreignObject`, event
  handlers, external references and styles are removed), and stores it in the owner's media library with the existing upload path; the
  page then uses the copy. A site that does not allow the copy is reported, not worked around.
- **Upload your own logo** is the alternative (PNG, JPG, WebP or SVG; an SVG is cleaned first; one with nothing safe left is refused).
- The chosen logo and the slot assignments are kept in the saved profile (`brand.logoSlots`, `brand.logoId`, and per picture the
  owner's role, kept copy and measurements) and in the page config, so a later brand feature can use them. Unapproved, rejected, broken
  or unlicensed logos are never offered and never reach the page, the public HTML or the public JSON.

**Logo variations (VP-024).** The panel "Logo and logo versions" lists the approved logo candidates (site header, footer, site icon,
apple-touch icon, share image, uploads) and says what each is: primary, light on dark, dark on light, icon or square, wordmark. The
answer comes from the owner's own choice first, then what was measured in the browser (transparency, brightness, aspect ratio,
size), then the file name, then the scan's hint; each answer shows why. Each logo is previewed side by side on a light, a dark and the
brand-colour background with a contrast reading estimated from its measured brightness. "Check logos" measures them in the browser;
a picture the website does not let other sites read is reported as unreadable with the reason, and nothing is guessed. The owner
assigns a variant to each slot (header on light, hero on dark, footer, tab icon, share image); each slot shows an automatic
suggestion with its reason. A slot with nothing suitable says so and stays empty.
- **One-colour version** (optional): for a logo with a see-through background, the owner can make a white or a dark one-colour copy
  in the browser (canvas, free). It is previewed first on three backgrounds, nothing is saved until "Keep this version", it is a new
  logo labelled "Made from your logo (one colour)", and "Remove this version" undoes it. No recolouring ever happens without this
  action. A logo with its own background is refused (it would be a solid block).

**Where the picks happen.** In Create from website, the summary step has the contact pick (with the sender note and the email
option), the logo panel, and a summary line per logo slot and for the contact section. In the editor, Business profile has the same
pick and panel with apply, undo and **Refresh from approved profile**.

Nothing is published automatically. Publishing uses the same quality gate as every other page.

## Not done on purpose
- No separate header contact line: the menu bar has no contact slot, and a phone prop there would collide with the sender guard. The
  footer's existing contact line is kept as it was.
- The hero logo, tab icon and share image are filled only from the owner's assignment, never automatically.
- No live website was read for this task; see "How to test".

## Where in the app
Video Pages > New page > Create from website (review, summary step, and the editor above the page). Video Pages > open a page >
Business profile.

## Depends on
The reviewed business profile (Tasks 01 to 07). A small, backward-compatible worker change (not deployed from this task): the crawler
now also records the site icon, apple-touch icon and header or footer logo as logo candidates (`services/scrapling-worker/crawler.py`,
section "Task 08 worker change" in `docs/personalization/SCRAPLING_WORKER_REMIX_CONTRACT.md`). Until it is deployed the panel works
with the logos the worker already finds (it reads og:image as a share image and the file name as a hint). The media library upload
(`/api/assets/library`) is used only when the owner clicks Keep a copy, uploads a logo or keeps a one-colour version. No new service,
login, database table or paid AI.

## How to test
`node scripts/e2e-video-pages/features-task08.cjs` through `scripts/e2e-video-pages/run.sh` with `SPECS="task08"` (Chromium, stand-in
worker, picture host and media library, real Supabase data layer stand-in; no live worker run; axe-core for WCAG 2 A and AA).
Unit and dom: `npx vitest run src/lib/landingPages src/apps/video-pages src/shared` (`contactSections.test.js`, `logos.test.js`,
`contactLogoDom.test.tsx`); worker: `python3 -m pytest services/scrapling-worker/tests` (`test_logo_candidates.py`).
