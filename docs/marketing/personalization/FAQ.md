> **DRAFT: do not publish.** Features below are not production verified. See `FEATURE_MANIFEST.json` (`status`, `statusNote`) and `docs/personalization/IMPLEMENTATION_STATUS.md`. Only `implemented` features exist in code, and none has been browser-tested or run on a live Beam worker.

# SmartVideo GO AI — Personalization FAQ

**Important:** Answers are based on the actual implementation. No invented statistics, guarantees, or customer results.

---

## General

### Q: What is the personalization system?

**A:** The personalization system turns one source video into business-specific personalized videos. It discovers businesses, extracts their brand assets and information from their websites, and lets you personalize videos with their logos, products, contact details, and messaging — through a shared modal with Simple Mode (4-step wizard) and Advanced Mode.

### Q: Do I need to install anything?

**A:** No. The personalization system runs in the browser through the SmartVideo GO AI web application. No desktop software or browser extensions are required.

### Q: Is there a separate app or domain for personalization?

**A:** No. Personalization is integrated into the existing SmartVideo GO AI application. There is no custom domain, no separate login, and no new application to install.

---

## Discovery and Business Finder

### Q: How does business discovery work?

**A:** You search by niche (e.g. "plumber", "restaurant") and location (e.g. "Austin, TX"), or paste a business website URL. The system finds local businesses, classifies them (independent, franchise, chain), and scores them for contactability and video opportunity.

### Q: Is discovery free?

**A:** Yes. Website discovery (quick and deep), asset extraction, brand intelligence, and contact enrichment do not consume AI generation credits.

### Q: Can I discover businesses without a website?

**A:** The Business Finder can find businesses from directory listings (OpenStreetMap). If a business only has a social page, the system can attempt to resolve their own website. Discovery works best when the business has a website to crawl.

### Q: What types of businesses can I find?

**A:** Any business listed in OpenStreetMap with a niche category — restaurants, plumbers, dentists, gyms, salons, auto shops, real estate agents, and more. Results depend on what's listed in the directories for your location.

### Q: How many businesses can I find at once?

**A:** Default results are capped at 30 per search. Radius options are 5, 15, and 50 miles. Saved searches let you reuse queries.

---

## Assets and Brand Intelligence

### Q: What assets can be discovered from a website?

**A:** Logos, product images, service images, team photos, storefront photos, interior/exterior images, gallery images, website videos, and brand imagery. Assets are categorized automatically (logo, product, service, team, storefront, office, brand, person, etc.).

### Q: Can I use discovered assets in my videos?

**A:** Yes. Discovered assets appear in an asset grid where you can review, reject, restore, categorize, and drag them into video slots. You approve every asset before it's used.

### Q: Are discovered assets guaranteed to be usable?

**A:** No. Assets are discovered from public websites. You should verify you have the right to use any logo, image of a person, testimonial, or third-party media before using it in a client-facing video.

### Q: What is a brand profile?

**A:** A reusable collection of a business's brand information — colors, typography, logos, messaging, slogans, contact details, products, services, and offers — extracted from their website and saved with the client profile.

### Q: Can I refresh a brand profile?

**A:** Yes. In Advanced Mode, you can refresh a saved profile with new discovery data. Refresh is subject to rate limits and compute budget.

---

## Simple Mode vs Advanced Mode

### Q: What is Simple Mode?

**A:** A four-step wizard: (1) Find your business, (2) Choose your video, (3) Personalize, (4) Preview and approve. Discovery and recommendations happen within the existing steps — no new steps added.

### Q: What is Advanced Mode?

**A:** Full control over discovery depth (Quick/Deep/Complete), asset categories, page limits, profile refresh, and section-level editing. For agencies and power users who want more granular control.

### Q: Can I switch between modes?

**A:** Yes. Simple Mode and Advanced Mode share the same state. Switching modes preserves your results.

### Q: Do I need to use Advanced Mode for discovery?

**A:** No. Quick discovery is the default in Simple Mode. Deep discovery is available as an option in both modes (subject to authorization).

---

## AI Credits and Costs

### Q: Does discovery use AI generation credits?

**A:** No. Website discovery, asset extraction, brand intelligence, contact enrichment, image editing, background removal, and local voiceover do not consume AI generation credits.

### Q: When do I pay for AI generation?

**A:** Only when you explicitly choose to generate a video or image through MuAPI. Generation requires your own API keys and explicit consent. Nothing is generated automatically.

### Q: Can I prepare a full campaign without spending on AI generation?

**A:** Yes. You can discover businesses, collect assets, edit images, remove backgrounds, and preview videos — all credit-free. You only pay when you explicitly generate a video.

### Q: What about Beam Cloud costs?

**A:** Deep discovery may use Beam Cloud compute. An admin pilot budget of $10 in incremental compute applies (subject to owner approval). These are estimates, not actual billing.

---

## Privacy, Security, and Rights

### Q: Is my data private?

**A:** Yes. User-owned business profiles and personalization projects are scoped to your Clerk identity with Supabase RLS policies. Public discovery data (7-day cache) does not contain private user information.

### Q: Is website scraping safe?

**A:** Yes. The system uses SSRF safeguards (blocks private/loopback/metadata addresses), respects robots.txt, and stops on CAPTCHA, authentication walls, and explicit blocks. No proxy rotation, fingerprint spoofing, or access-control bypass.

### Q: Can I use a person's image from their website?

**A:** Only with explicit rights and authorization. The system requires appropriate authorization before using a person's likeness, third-party media, testimonials, or branding.

### Q: Does the system execute instructions from scraped websites?

**A:** No. Scraped HTML, metadata, and page text are treated as untrusted data. Content is sanitized before display. No instructions embedded in scraped websites are executed.

---

## Bulk Campaigns

### Q: How many businesses can I process in a campaign?

**A:** Configurable batch targets of 30, 100, 250, or 500 businesses. These are proposed maximum targets and must be benchmarked before being enabled.

### Q: Can I cancel a campaign?

**A:** Yes. You can cancel running discovery jobs at any time. Failed businesses can be retried individually.

### Q: Does bulk discovery generate videos automatically?

**A:** No. Discovery and paid video generation are separate operations. You review each business before any generation. No videos are generated automatically just because you started discovery.

---

## Support and Limitations

### Q: What if a website blocks discovery?

**A:** The system reports the block (CAPTCHA, auth wall, robots.txt disallow) and does not attempt to circumvent it. You can try a different business or enter the website manually.

### Q: Are screenshots and videos available?

**A:** Real application screenshots are captured as part of deployment verification. Demonstration videos are recorded or explicitly identified as pending in the documentation.

### Q: Is this available to anonymous users?

**A:** Anonymous demo visitors use the restricted existing demo pipeline unless an explicitly approved and budget-limited entitlement policy permits otherwise.

---
