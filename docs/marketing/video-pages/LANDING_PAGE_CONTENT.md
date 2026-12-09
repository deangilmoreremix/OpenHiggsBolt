# Video Pages — landing page content

> STATUS: DRAFT, NOT FOR PUBLICATION. No new Video Pages capability has been exercised in a real browser against production, so none is advertised as available. `FEATURE_MANIFEST.json` lists what may be advertised (`advertisable: true`); today that is nothing new. Update this file only from that list.

**Headline (safe today, describes shipped behaviour):** Turn any video into a branded page with a call to action, a lead form and analytics.

**Supporting line:** Pick a design, edit the page by clicking its text, add personal links for each contact, publish and share.

**Shipped capabilities (existing, regression-tested):** 77 designs · visual page editor · personal links with a contact's name and company · lead form with signed webhooks · click heat map · publish, copy link, embed.

**Newly verified in a real browser (may be advertised; see screenshots/):**
- Several timed buttons on one video, and clickable hotspots that are also reachable by keyboard (VP-057, VP-058).
- Chapters that jump to a moment, and an end screen with a next step (VP-061, VP-063).
- A quality check that tells you what to fix before publishing (VP-042).
Verified on a generated test clip with a stand-in backend, at desktop and phone widths; not yet verified on production or in a signed-in session.

**Do not add yet:** website-to-page, brand import, qualification scoring, campaign batches, funnel and A/B reports, scheduling, QR codes — until they are marked advertisable.
