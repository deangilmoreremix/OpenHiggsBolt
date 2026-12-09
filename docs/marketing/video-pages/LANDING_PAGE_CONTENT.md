# Video Pages — landing page content

> STATUS: DRAFT, NOT FOR PUBLICATION until reviewed. Only features marked advertisable in `FEATURE_MANIFEST.json` may be claimed; all were exercised in a real browser against a stand-in backend, none on production. See `docs/video-pages/BROWSER_TEST_REPORT.md`.

**Headline (safe today, describes shipped behaviour):** Turn any video into a branded page with a call to action, a lead form and analytics.

**Supporting line:** Pick a design, edit the page by clicking its text, add personal links for each contact, publish and share.

**Shipped capabilities (existing, regression-tested):** 77 designs · visual page editor · personal links with a contact's name and company · lead form with signed webhooks · click heat map · publish, copy link, embed.

**Verified in a real browser (may be advertised; counts come from `FEATURE_MANIFEST.json`):**
- **Website to page:** Automatic Template Matching (VP-014), Automatic Page Headlines (VP-015), Automatic Page Descriptions (VP-016), Automatic Contact Sections (VP-022)
- **Brand:** Automatic Logo Import (VP-023), Brand Color Import (VP-025), Brand Typography Import (VP-026), Brand Messaging (VP-028), Automatic Theme Recommendations (VP-030), Brand Profile Refresh (VP-032)
- **Editor:** Enhanced Responsive Preview (VP-033), Undo and Redo (VP-034), Duplicate Sections (VP-037), Section Visibility Controls (VP-040), Advanced Image Positioning (VP-041), Layout Quality Checker (VP-042), Accessibility Checker (VP-043)
- **Personalization:** Personalized Headlines (VP-045), Personalized Videos (VP-049), Conditional Page Content (VP-054), Individual Prospect Preview (VP-055)
- **Interactive video:** Multiple Timed CTAs (VP-057), Interactive Product Hotspots (VP-058), Interactive Service Hotspots (VP-059), Timed Lead Forms (VP-060), Video Chapters (VP-061), Video End Screens (VP-063), Video Playlist Sections (VP-066), Picture-in-Picture Playback (VP-067), Advanced Playback Controls (VP-068)
- **Leads:** Conditional Form Fields (VP-069), Multi-Step Lead Forms (VP-070), Lead Qualification Questions (VP-072), Rule-Based Lead Scoring (VP-073), Interactive Video Forms (VP-075), Personalized Thank-You Pages (VP-076)
- **Sales:** Interactive Pricing Sections (VP-084), Verified Countdown Offers (VP-085), External Checkout Buttons (VP-086), Product Purchase CTAs (VP-087), Interactive Savings Calculator (VP-088), Personalized Proposal Acceptance (VP-089)
- **Analytics:** Conversion Funnel Reports (VP-102)
- **Publishing:** QR Code Sharing (VP-109)
- **Campaigns:** Bulk Personalized Links (VP-119), Campaign Readiness Report (VP-120), Batch Progress (VP-121), Retry Failed Pages (VP-123), Campaign Export (VP-124)
- **Performance:** Automatic Image Optimization (VP-125), Lazy Image Loading (VP-126), Adaptive Page Layouts (VP-129), Page Speed Diagnostics (VP-130), Automatic Draft Recovery (VP-131)
Verified at desktop, tablet and phone widths with a stand-in backend and a signed-out test session; not yet verified on production or in a signed-in session. Features whose server side is not wired yet (link names, SEO fields, schedules, expiry, access rules, saved drafts and versions across devices, per-visitor reports, lead de-duplication) stay off the page until they are marked advertisable.

**Do not add yet:** anything the manifest does not mark advertisable.
