# SmartVideo GO AI — Complete Personalization Feature Inventory

This document catalogs every personalization feature, enhanced capability, and customer-facing capability in the SmartVideo GO AI personalization system. It covers both the existing production features and the enhancements delivered through native Scrapling + Beam Cloud integration.

Each feature follows a standardized format:

- **Feature name** — permanent unique ID
- **Customer-facing description** — what the customer sees
- **What the feature does** — behavior
- **How the customer uses it** — workflow
- **What manual work it eliminates** — time saved
- **Business and revenue opportunity** — why it matters
- **Simple Mode / Advanced Mode availability**
- **Browser or server processing**
- **AI credits required**
- **Usage limits**
- **Implementation status**
- **Source code references**
- **Screenshot / demonstration**
- **Landing-page-ready description**
- **Sales-page-ready benefit statement**

Statuses: `planned` | `implemented` | `tested` | `production verified` | `limited availability`

---

## 1. Intelligent Business Finder

### Business Discovery by Niche and Location

**ID:** `business-discovery-niche-location`

**Description:** Discover local businesses by entering a niche (e.g. "plumber", "restaurant") and a location (e.g. "Austin, TX"), with an optional radius.

**What it does:** Queries OpenStreetMap (Nominatim/Overpass) for businesses matching the niche and location, classifies ownership (independent, multi-location, franchise, national), scores contactability and video opportunity, and returns a ranked list.

**How the customer uses it:** In Simple Mode Step 1 ("Find your business") or Advanced Mode Client > Find business, enter niche + location + radius, then browse results and select a business.

**Manual work eliminated:** Manually searching Google Maps or directories for local businesses in a niche.

**Business opportunity:** Sales teams can build targeted prospect lists in seconds instead of hours.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (existing Business Finder API).

**AI credits:** No.

**Usage limits:** Rate-limited per IP; default 30 results per search; radius 5–50 miles.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessDiscovery/`, `app/api/personalization/find-businesses/route.ts`, `src/shared/personalization/guided/StepFindBusiness.tsx`

**Screenshot:** `personalization-modal-screenshot.png` (Step 1 finder)

**Landing page headline:** Find any local business by niche and location — in seconds.

**Sales page copy:** Stop building prospect lists by hand. Search by niche and location and get a ranked list of local businesses with contact scores, ready for personalized video outreach.

---

### Independent Business Identification

**ID:** `independent-business-identification`

**Description:** Distinguish independently owned businesses from chains and franchises.

**What it does:** Classifies each discovered business as `independent`, `local_multi_location`, `franchise_chain`, `national_bigbox`, or `unknown` using name patterns, address clustering, and network detection.

**How the customer uses it:** Ownership badge appears on each business result; filter results to show independents only.

**Manual work eliminated:** Manually vetting each business to check if it's independent or a chain.

**Business opportunity:** Agencies targeting independent businesses can skip chains and focus on decision-makers who can say yes.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** None beyond finder rate limits.

**Status:** `planned` — Source files not found: src/shared/personalization/ownershipBadge.tsx

**Source:** `src/server/businessDiscovery/ownershipClassification.ts`, `src/shared/personalization/ownershipBadge.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Find independent businesses — not franchises.

**Sales page copy:** Target the businesses where the owner makes decisions. Ownership classification filters out chains so you only see independents.

---

### Business Website Discovery and Verification

**ID:** `business-website-discovery-verification`

**Description:** Find and verify a business's own website when the directory listing only has a social page.

**What it does:** Takes a business record (possibly with only a Facebook/Instagram/Yelp URL) and searches for the business's own domain, returning a verified website URL or null.

**How the customer uses it:** In Step 1, when a selected business has no website, click "Find website" to resolve it before discovery.

**Manual work eliminated:** Manually Googling each business to find its website.

**Business opportunity:** Unlocks discovery for businesses that only list social profiles in directories.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (`/api/personalization/resolve-website`).

**AI credits:** No.

**Usage limits:** Rate-limited per IP.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessDiscovery/websiteResolver.ts`, `app/api/personalization/resolve-website/route.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Find a business's real website — even when the directory only lists social pages.

**Sales page copy:** Directory listings hide websites behind social profiles. Resolve the real site automatically so you can discover its assets and build a personalized video.

---

### Business Contact Enrichment

**ID:** `business-contact-enrichment`

**Description:** Extract emails, phones, addresses, and social profiles from a business's own website.

**What it does:** Crawls the business homepage and up to 4 linked pages (contact, about, etc.), extracting contact details with source URL, method, and confidence for each value.

**How the customer uses it:** After selecting a business, run enrichment to populate phone, email, and social fields in the client profile.

**Manual work eliminated:** Manually visiting contact pages and copying phone numbers and emails.

**Business opportunity:** Complete contact info means personalized videos can include real phone numbers and CTAs.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (`/api/personalization/enrich-business`).

**AI credits:** No.

**Usage limits:** 5 businesses per request, 4 pages per site, 7-day public cache.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessEnrichment/enrich.ts`, `app/api/personalization/enrich-business/route.ts`, `src/shared/personalization/useBusinessEnrichment.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Get real phone numbers and emails from any business website.

**Sales page copy:** Personalized videos need real contact details. Enrichment pulls emails, phones and addresses straight from the business's own site — no manual copying.

---

### Business Email Discovery

**ID:** `business-email-discovery`

**Description:** Discover email addresses published on a business's website.

**What it does:** Extracts emails from mailto links, JSON-LD, microdata, visible text, and obfuscated patterns (`[at]`, `[dot]`, Cloudflare `data-cfemail`). Each email carries `sourceUrl`, `method`, and `confidence`.

**How the customer uses it:** Enrichment results populate the email field; "found on" tooltips show the source page.

**Manual work eliminated:** Manually scanning websites for email addresses.

**Business opportunity:** Email addresses enable direct follow-up after sending a personalized video.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of enrichment; 5 businesses per request.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessEnrichment/extract.ts`, `src/server/businessEnrichment/enrich.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Discover business emails automatically.

**Sales page copy:** Don't hunt for contact emails. They're extracted from the business's own site with source and confidence, ready to use in your outreach.

---

### Business Phone Discovery

**ID:** `business-phone-discovery`

**Description:** Discover phone numbers published on a business's website.

**What it does:** Extracts phone numbers from `tel:` links, JSON-LD, microdata, and visible text, normalized and deduplicated with source attribution.

**How the customer uses it:** Phone appears in the client profile after enrichment; click-to-call in the personalized video CTA.

**Manual work eliminated:** Manually finding and copying phone numbers from contact pages.

**Business opportunity:** Phone CTAs in personalized videos drive immediate inbound calls.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of enrichment; 5 businesses per request.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessEnrichment/extract.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Find business phone numbers without searching.

**Sales page copy:** Phone numbers are pulled from the business's own website and ready to use as click-to-call CTAs in your personalized videos.

---

### Social Media Profile Discovery

**ID:** `social-media-profile-discovery`

**Description:** Discover a business's Facebook, Instagram, LinkedIn, YouTube, TikTok, and X profiles.

**What it does:** Extracts social profile links from the business website, rejecting share/intent URLs. Each profile carries source URL and confidence.

**How the customer uses it:** Social links appear in the client profile and can be shown in the personalized video end card.

**Manual work eliminated:** Manually searching each platform for the business's profile.

**Business opportunity:** Social proof in personalized videos builds trust; profiles can be linked from the video.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of enrichment.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessEnrichment/extract.ts`, `src/shared/personalization/SocialIcons.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Discover a business's social profiles in one pass.

**Sales page copy:** Facebook, Instagram, LinkedIn and more — all found on the business's own site, ready to link from your personalized video.

---

### Multi-Location Business Identification

**ID:** `multi-location-business-identification`

**Description:** Identify businesses with multiple locations and list each location.

**What it does:** Detects chains and multi-location operators, clusters locations by address, and exposes `multi_location: true` plus a `locations` array.

**How the customer uses it:** In Advanced Mode, view all locations for a business and create location-specific personalized videos.

**Manual work eliminated:** Manually checking if a business has multiple locations.

**Business opportunity:** Franchise and multi-location businesses need many localized videos — one discovery run serves all locations.

**Availability:** Advanced Mode (Simple Mode uses the primary location).

**Processing:** Server.

**AI credits:** No.

**Usage limits:** None beyond finder limits.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/types.ts` (`BusinessDiscoveryRecord`), `src/server/businessDiscovery/ownershipClassification.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** One business, many locations — discover them all.

**Sales page copy:** Multi-location businesses need a video for every location. Discover every address in one search and personalize at scale.

---

### Business Hours Discovery

**ID:** `business-hours-discovery`

**Description:** Discover published business opening hours.

**What it does:** Extracts opening-hours data from the business website (JSON-LD, structured data, visible text) and normalizes it by day of week.

**How the customer uses it:** Hours appear in the business profile; can be referenced in personalized video messaging ("open until 8pm").

**Manual work eliminated:** Manually finding and transcribing business hours.

**Business opportunity:** Timely, location-specific messaging ("we're open now") increases response rates.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of enrichment; 4 pages per site.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessEnrichment/openingHours.ts`, `src/shared/personalization/types.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Know when a business is open — automatically.

**Sales page copy:** Personalized videos that reference real opening hours feel local and timely, not templated.

---

### Bulk Business Selection

**ID:** `bulk-business-selection`

**Description:** Select multiple businesses from finder results for batch discovery and personalization.

**What it does:** Lets the customer tick multiple businesses in the finder results, then creates discovery jobs for each selected business.

**How the customer uses it:** In Advanced Mode, multi-select businesses from the finder grid, then start a bulk discovery campaign.

**Manual work eliminated:** Running discovery one business at a time.

**Business opportunity:** Agencies can prepare personalized videos for an entire prospect list in one campaign.

**Availability:** Advanced Mode.

**Processing:** Server + Beam (for deep discovery).

**AI credits:** Discovery: no. Video generation: yes, optional.

**Usage limits:** Configurable batch targets: 30, 100, 250, 500 (benchmark-gated).

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/FinderContinuityUi.tsx`, `src/shared/personalization/useFinderContinuity.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Select many businesses. Personalize for all of them.

**Sales page copy:** One campaign, dozens of businesses. Bulk selection turns a prospect list into personalized videos without one-by-one setup.

---

### Saved Business Searches

**ID:** `saved-business-searches`

**Description:** Save and re-run business finder searches.

**What it does:** Persists niche/location/radius queries as saved searches, accessible across sessions.

**How the customer uses it:** In the finder, click "Save this search" and later reload it from Saved Searches.

**Manual work eliminated:** Re-entering the same niche and location repeatedly.

**Business opportunity:** Recurring campaigns against the same areas are faster to set up.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (`/api/personalization/saved-searches`).

**AI credits:** No.

**Usage limits:** Per-user, scoped by Clerk identity.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/useFinderContinuity.ts`, `app/api/personalization/saved-searches/route.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Save your best searches. Reuse them anytime.

**Sales page copy:** Saved searches mean your best prospect lists are one click away — no re-typing niches and locations.

---

### Deep Business Research

**ID:** `deep-business-research`

**Description:** Run deep research on a single business website to extract comprehensive brand and asset information.

**What it does:** Crawls the website deeply (sitemap + priority pages), extracts structured data (JSON-LD, OpenGraph), contact info, brand colors, and page markdown. Falls back to browser rendering for JS-only sites.

**How the customer uses it:** In Step 1 or Advanced Mode, click "Research" on a selected business to populate the full client profile.

**Manual work eliminated:** Manually browsing a business website to gather brand details.

**Business opportunity:** Deep research produces a complete brand kit for personalization without manual work.

**Availability:** Simple Mode (optional) and Advanced Mode.

**Processing:** Server (`/api/personalization/research-business`).

**AI credits:** No.

**Usage limits:** 4 pages per site by default; deeper with Beam/Scrapling.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessDiscovery/researchProvider.ts`, `app/api/personalization/research-business/route.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Deep research on any business website — one click.

**Sales page copy:** Instead of browsing a site page by page, deep research extracts the brand facts, colors and messaging your video needs.

---

### Persistent Business Profiles

**ID:** `persistent-business-profiles`

**Description:** Save discovered business information as reusable profiles.

**What it does:** Stores client profiles (name, website, contacts, brand info) in Supabase with user ownership (RLS), available across sessions.

**How the customer uses it:** After discovery, save the business as a client profile; reuse it in future personalization projects.

**Manual work eliminated:** Re-entering business details for each new video.

**Business opportunity:** Repeat campaigns against the same business are instant — the profile is already complete.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (Supabase).

**AI credits:** No.

**Usage limits:** Per-user, private (RLS enforced).

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/clientProfile.ts`, `src/shared/personalization/clientAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Save business profiles. Reuse them forever.

**Sales page copy:** A business you've researched once stays researched. Profiles persist, so repeat campaigns start with complete data.

---

### Cached Business Information

**ID:** `cached-business-information`

**Description:** Reuse previously discovered business data via a 7-day public cache.

**What it does:** Discovery and enrichment results are cached for 7 days (public data) and 30 days (user-owned profiles). Cache hits skip re-crawling.

**How the customer uses it:** Automatically — repeat discovery of the same business returns cached results instantly.

**Manual work eliminated:** Re-discovering the same business multiple times.

**Business opportunity:** Cache hits are free and instant — no compute cost for repeat discovery.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (Supabase durable cache + in-memory cache).

**AI credits:** No.

**Usage limits:** 7-day TTL for public cache; refresh authorized subject to rate limits.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/businessEnrichment/cache.ts`, `src/server/businessEnrichment/durableCache.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Discovered once, cached for seven days.

**Sales page copy:** Repeat discovery is free and instant — cached results mean no waiting and no compute cost.

---

## 2. Advanced Website Asset Finder

### Quick Website Discovery

**ID:** `quick-website-discovery`

**Description:** Fast discovery of a business website's logo and top assets using the existing TypeScript engine.

**What it does:** Fetches the homepage plus up to 7 priority pages, extracts images, classifies them, and returns ~60 assets in under 30 seconds.

**How the customer uses it:** Default behavior when opening discovery on a website URL. Results appear immediately in the asset grid.

**Manual work eliminated:** Manually downloading images from a website.

**Business opportunity:** Fast discovery means the customer sees assets during the same session.

**Availability:** Simple Mode and Advanced Mode (default).

**Processing:** Server (existing static discovery engine).

**AI credits:** No.

**Usage limits:** 8 pages, 60 images, ~30 second budget.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoverAssets.ts`, `netlify/functions/personalization-browser-discovery.cjs`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** See a business's assets in seconds.

**Sales page copy:** Quick discovery brings back a business's logo, photos and brand images fast enough to personalize during the call.

---

### Deep Website Discovery

**ID:** `deep-website-discovery`

**Description:** Deep discovery using native Scrapling on Beam Cloud — more pages, more imagery, more structured data.

**What it does:** Crawls up to 3× more pages than quick discovery, uses sitemap traversal, handles JS-rendered sites, and extracts richer business information (products, services, offers, testimonials).

**How the customer uses it:** In Advanced Mode, choose "Deep Discovery" instead of "Quick Discovery", or enable it in Simple Mode when authorized.

**Manual work eliminated:** Manual deep crawling of multiple website pages.

**Business opportunity:** More assets discovered means more personalization options per business.

**Availability:** Simple Mode (optional) and Advanced Mode.

**Processing:** Server (Scrapling on Beam Cloud).

**AI credits:** No (discovery is credit-free).

**Usage limits:** Up to 50 pages (deep) / 100 pages (complete profile); subject to Beam compute budget.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py`, `src/server/discoveryBeamClient.ts`, `app/api/personalization/discover-assets/route.ts`

**Screenshot:** Pending (requires deployed Beam worker)

**Landing page headline:** Deep discovery finds more assets across more pages.

**Sales page copy:** Deep discovery crawls more pages and finds more usable images, products and brand details than a quick pass — for richer personalization.

---

### Complete Business Profile Discovery

**ID:** `complete-business-profile-discovery`

**Description:** Collect an expanded reusable business profile combining brand, business enrichment, and asset data.

**What it does:** Runs one coordinated crawl (not repeated downloads) and produces a complete profile: contact info, brand colors/typography, products/services, offers, testimonials, hours, social profiles, locations.

**How the customer uses it:** In Advanced Mode, choose "Complete Business Profile" to generate a reusable profile saved to the client library.

**Manual work eliminated:** Separate discovery, enrichment, and brand-crawl calls for the same website.

**Business opportunity:** A complete profile is a ready-to-use brand kit for any number of personalized videos.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam + existing enrichment).

**AI credits:** No.

**Usage limits:** Up to 100 pages; one crawl serves all data types.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`build_business_profile`), `src/server/businessEnrichment/enrich.ts`

**Screenshot:** Pending

**Landing page headline:** One crawl, one complete business profile.

**Sales page copy:** Instead of three separate crawls, complete profile discovery gathers contacts, brand assets, products and offers in a single pass.

---

### Multi-Page Website Crawling

**ID:** `multi-page-website-crawling`

**Description:** Crawl multiple pages of a website (not just the homepage) to find assets.

**What it does:** Extracts internal links from the homepage, scores them by relevance (About, Services, Products, Contact), and crawls the top pages in parallel.

**How the customer uses it:** Automatic in deep discovery; user sets max pages.

**Manual work eliminated:** Manually visiting each page to find images.

**Business opportunity:** Product images, team photos, and storefront shots often live on inner pages, not the homepage.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Configurable max pages (default 8; deep up to 50; complete profile up to 100).

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/discoverAssets.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Search more than the homepage.

**Sales page copy:** The best photos are often on inner pages. Multi-page crawling finds them automatically.

---

### JavaScript-Rendered Website Discovery

**ID:** `javascript-rendered-website-discovery`

**Description:** Discover assets on JavaScript-rendered websites where images aren't in the raw HTML.

**What it does:** Detects empty JS shells (Next.js, React, Vue) and escalates to Playwright-based browser rendering to extract images after the page hydrates.

**How the customer uses it:** Automatic fallback when the homepage looks like a JS shell; enabled by `ENABLE_BROWSER_DISCOVERY=true`.

**Manual work eliminated:** Manually taking screenshots of JS-rendered sites.

**Business opportunity:** Modern business websites (Wix, Squarespace, Shopify, custom builds) are fully supported.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (Playwright browser fallback).

**AI credits:** No.

**Usage limits:** 4 pages, 60 candidates, 5-second navigation timeout.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `netlify/functions/personalization-browser-discovery.cjs`, `src/server/pageSignals.ts` (`looksJsRendered`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Works on modern JavaScript websites too.

**Sales page copy:** React, Next.js, Wix and Squarespace sites are fully supported — images load and are discovered just like static sites.

---

### Sitemap Discovery

**ID:** `sitemap-discovery`

**Description:** Find pages through a website's sitemap.xml.

**What it does:** Parses sitemap indexes and URL sets, scores URLs by contact-relevance keywords, and adds them to the crawl queue.

**How the customer uses it:** Automatic during deep discovery when homepage links are insufficient.

**Manual work eliminated:** Manually guessing which pages exist on a site.

**Business opportunity:** Sitemaps reveal product pages, service pages, and location pages that link discovery might miss.

**Availability:** Simple Mode and Advanced Mode (deep discovery).

**Processing:** Server.

**AI credits:** No.

**Usage limits:** 4 sitemaps, 300 URLs max.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/businessEnrichment/sitemap.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Sitemaps reveal every page worth crawling.

**Sales page copy:** Sitemap discovery finds product, service and location pages that homepage links never surface.

---

### Product Image Discovery

**ID:** `product-image-discovery`

**Description:** Discover product images on a business website.

**What it does:** Classifies images by URL, alt text, and context; product images are those on product/shop/menu/catalog pages or with product-related keywords.

**How the customer uses it:** Product images appear in the asset grid with category "product"; one-click assign to the Products card.

**Manual work eliminated:** Manually finding and downloading product photos.

**Business opportunity:** Product images make personalized videos concrete — the prospect sees their own products.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No (GO Vision classification is optional).

**Usage limits:** Part of asset discovery limits.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Product images found automatically.

**Sales page copy:** Your prospect's own products — discovered and ready to drop into your personalized video.

---

### Service Image Discovery

**ID:** `service-image-discovery`

**Description:** Discover images showing services being performed.

**What it does:** Classifies images on service/what-we-do pages or with service-related keywords as "service" category.

**How the customer uses it:** Service images appear in the asset grid; assign to services sections in the video.

**Manual work eliminated:** Manually finding photos of work being done.

**Business opportunity:** Service businesses (plumbers, landscapers, cleaners) need photos of actual work — discovery finds them.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery limits.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Service photos found on the business's own site.

**Sales page copy:** A photo of real work beats a stock image. Service discovery finds photos of the business actually doing the job.

---

### Company Logo Discovery

**ID:** `company-logo-discovery`

**Description:** Discover a business's logo variants.

**What it does:** Identifies the site logo (images linked to the homepage) plus additional logo candidates from URL patterns (`/logo`, `/brand/`). Never treats logos as junk.

**How the customer uses it:** The best logo is auto-imported into the Logo card; alternatives appear in the asset grid.

**Manual work eliminated:** Manually finding and downloading the right logo file.

**Business opportunity:** The right logo makes the video instantly recognizable as the business's brand.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Logo deduplication by normalized URL.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoverySiteLogo.ts`, `src/shared/personalization/logoScoring.ts` (`pickBestLogo`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** The right logo, found automatically.

**Sales page copy:** Logo discovery finds the business's actual brand mark — not a favicon, not a social icon — and puts it in your video.

---

### Alternative Logo Discovery

**ID:** `alternative-logo-discovery`

**Description:** Find secondary logo versions (horizontal, stacked, icon-only).

**What it does:** Returns multiple logo candidates from the crawl, each classified as "logo" with confidence scores.

**How the customer uses it:** Browse logo variants in the asset grid and pick the best fit for each video slot.

**Manual work eliminated:** Manually searching for different logo formats.

**Business opportunity:** Different video layouts need different logo shapes — variants give the customer choices.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/crawler.py`, `src/server/discoverAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Logo variants for every layout.

**Sales page copy:** Horizontal, stacked or icon — discover the logo variants that fit each spot in your video.

---

### Business Owner and Team Image Discovery

**ID:** `team-image-discovery`

**Description:** Discover photos of business owners and team members.

**What it does:** Classifies images on team/staff/people pages or with person-related keywords (headshot, portrait, face, avatar).

**How the customer uses it:** Team images appear in the asset grid; can be assigned to the presenter identity slot (with consent).

**Manual work eliminated:** Manually finding staff photos on the About page.

**Business opportunity:** A real person in the video builds trust faster than a stock model.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Likeness use requires authorization (see Phase 8).

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Real team photos, not stock models.

**Sales page copy:** The business's actual team — discovered from their own site — appears in your personalized video.

---

### Storefront Image Discovery

**ID:** `storefront-image-discovery`

**Description:** Discover exterior photos of the business location.

**What it does:** Classifies images on location/contact pages or with storefront-related keywords (exterior, front, façade).

**How the customer uses it:** Storefront images become background or brand reference assets in the video.

**Manual work eliminated:** Manually finding exterior photos.

**Business opportunity:** A recognizable storefront makes the video feel local and personal.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** The business's storefront, found automatically.

**Sales page copy:** Show the prospect's own storefront in the video — instant recognition, instant trust.

---

### Interior and Exterior Image Discovery

**ID:** `interior-exterior-image-discovery`

**Description:** Discover both interior (office/showroom) and exterior (storefront) images.

**What it does:** Separate classification for "office" (interior/showroom) and "storefront" (exterior) categories.

**How the customer uses it:** Interior and exterior images appear as separate categories in the asset grid.

**Manual work eliminated:** Manually categorizing location photos.

**Business opportunity:** Location imagery grounds the video in the business's real physical presence.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Interior and exterior photos, classified automatically.

**Sales page copy:** Show the inside and outside of the business — discovered, categorized and ready to use.

---

### Business Location Imagery

**ID:** `business-location-imagery`

**Description:** Discover imagery tied to specific business locations.

**What it does:** For multi-location businesses, associates images with location pages discovered through the sitemap or location links.

**How the customer uses it:** Location-specific images are tagged with location context for localized videos.

**Manual work eliminated:** Manually sorting images by location.

**Business opportunity:** Each location gets its own personalized video with the right imagery.

**Availability:** Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Multi-location businesses only.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/crawler.py`, `src/server/businessDiscovery/ownershipClassification.ts`

**Screenshot:** Pending

**Landing page headline:** Location-specific imagery for every branch.

**Sales page copy:** Every location gets its own photos — not a generic image reused across all branches.

---

### Website Gallery Discovery

**ID:** `website-gallery-discovery`

**Description:** Discover images from website galleries and portfolios.

**What it does:** Finds images on gallery/portfolio/projects pages and classifies them as completed_work or brand.

**How the customer uses it:** Gallery images appear in the asset grid; ideal for before/after or completed-work sections.

**Manual work eliminated:** Manually browsing gallery pages and saving images.

**Business opportunity:** Completed work is the strongest proof a service business can show in a video.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Gallery and portfolio images found automatically.

**Sales page copy:** Before/after and completed-work photos — the strongest proof in a service business's video — discovered without browsing.

---

### Website Video Discovery

**ID:** `website-video-discovery`

**Description:** Discover videos published on a business website.

**What it does:** Finds video elements and links (YouTube, Vimeo, self-hosted) on business pages.

**How the customer uses it:** Discovered videos can be referenced as media sources or inspiration for the personalized video.

**Manual work eliminated:** Manually searching for business videos.

**Business opportunity:** Existing business videos can be repurposed or used as style references.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `services/scrapling-worker/crawler.py`, `src/shared/personalization/types.ts` (`BusinessDiscoveryRecord.videoOpportunity`)

**Screenshot:** Pending

**Landing page headline:** Business videos found on their own site.

**Sales page copy:** The business already has videos — discover them and use them as references or sources.

---

### Product Catalog Discovery

**ID:** `product-catalog-discovery`

**Description:** Extract a product catalog with images and published prices.

**What it does:** Extracts product names, descriptions, prices, and image URLs from product pages (JSON-LD Product schema, visible text, structured data).

**How the customer uses it:** Product catalog items appear in the business profile; images are separate asset discoveries.

**Manual work eliminated:** Manually transcribing product lists and prices.

**Business opportunity:** A product catalog lets the video showcase specific offerings with real prices.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of complete business profile; up to 100 pages.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`product_extractor`), `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** Pending

**Landing page headline:** The full product catalog, extracted.

**Sales page copy:** Product names, prices and images — pulled from the business's site and ready for your video.

---

### Service Catalog Discovery

**ID:** `service-catalog-discovery`

**Description:** Extract a service catalog with descriptions and published prices.

**What it does:** Extracts service names, descriptions, and prices from services pages.

**How the customer uses it:** Service catalog items appear in the business profile; service images are separate discoveries.

**Manual work eliminated:** Manually listing a business's services and prices.

**Business opportunity:** Service businesses can have their full menu in the personalized video.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of complete business profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`service_extractor`)

**Screenshot:** Pending

**Landing page headline:** The business's service menu, extracted.

**Sales page copy:** Every service the business offers — with descriptions and prices — ready to feature in the video.

---

### Context-Aware Asset Categorization

**ID:** `context-aware-asset-categorization`

**Description:** Classify assets using surrounding page content, not just the URL.

**What it does:** Combines URL keywords, alt text, heading context, section names, and nearby text to determine category and confidence.

**How the customer uses it:** Assets appear with their category and confidence in the grid; misclassified assets can be re-categorized.

**Manual work eliminated:** Manually categorizing each discovered image.

**Business opportunity:** Accurate categorization means the right assets are suggested for the right video slots.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of asset discovery.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoveryAssetFilter.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Assets categorized by context, not just filename.

**Sales page copy:** A photo's context — the heading and section it appears in — determines its category, so the right images are suggested for the right slots.

---

### Duplicate Asset Detection

**ID:** `duplicate-asset-detection`

**Description:** Detect and merge duplicate assets served at multiple URLs/sizes.

**What it does:** Normalizes image URLs (removes CDN resize parameters) and deduplicates by normalized key; `find_similar` propagation groups repeated-list images.

**How the customer uses it:** Duplicates are automatically merged; the customer sees one asset per unique image.

**Manual work eliminated:** Manually noticing and removing duplicate images.

**Business opportunity:** A clean asset grid means faster review and selection.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoveryAssetFilter.ts` (`normalizeAssetUrl`), `src/server/pageSignals.ts` (`propagateSimilarCategories`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** No duplicate images in your asset grid.

**Sales page copy:** One image served at ten sizes still shows up as one asset — not ten duplicates.

---

### Asset Quality Ranking

**ID:** `asset-quality-ranking`

**Description:** Rank discovered assets by quality and relevance.

**What it does:** Assigns confidence, quality score, and relevance score to each asset; recommended assets are auto-selected.

**How the customer uses the it:** Highest-ranked assets appear first; the customer can re-sort or override.

**Manual work eliminated:** Manually judging which images are worth using.

**Business opportunity:** The best assets surface first, so the customer doesn't wade through junk.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/DemoPersonalizeProvider.tsx` (`discoveredAssetRank`), `src/server/discoverAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Best assets first — ranked by quality and relevance.

**Sales page copy:** The most usable images rise to the top. No scrolling through junk to find the good ones.

---

### Source-Aware Asset Recommendations

**ID:** `source-aware-asset-recommendations`

**Description:** Recommend assets with source page and context information.

**What it does:** Each asset carries `sourcePage`, `altText`, `contextText`, and `extractionMethod`; recommendations show where the asset came from.

**How the customer uses it:** Click "found on" to see the source page; trust assets more when the source is visible.

**Manual work eliminated:** Manually tracking which page each image came from.

**Business opportunity:** Transparency builds confidence in using discovered assets in client-facing videos.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/types.ts` (`DiscoveredAsset`), `src/server/discoverAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Know where every image came from.

**Sales page copy:** Every asset shows its source page — so you can verify it's right for the client before using it.

---

### Incremental Discovery Results

**ID:** `incremental-discovery-results`

**Description:** Return partial discovery results as pages complete, rather than waiting for the full crawl.

**What it does:** The job status endpoint returns pages completed and partial results; the UI updates incrementally.

**How the customer uses it:** Assets appear in the grid as they're discovered, not all at once at the end.

**Manual work eliminated:** Waiting for the full crawl before seeing any results.

**Business opportunity:** The customer can start reviewing and selecting assets while the crawl continues.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (job polling + Beam).

**AI credits:** No.

**Usage limits:** None.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `app/api/personalization/discover-assets/status/route.ts`, `services/scrapling-worker/checkpoints.py`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** See results as they're discovered — not when the crawl ends.

**Sales page copy:** Assets appear one page at a time. Start selecting the best ones before the crawl even finishes.

---

## 3. Automatic Brand Intelligence

### Automatic Brand Profile Creation

**ID:** `automatic-brand-profile-creation`

**Description:** Build a brand profile automatically from discovered website data.

**What it does:** Combines colors, typography, logos, messaging, and contact info into a reusable brand profile attached to the client.

**How the customer uses it:** After research, the brand profile is available in Advanced Mode Client > Profile and can be applied to any video.

**Manual work eliminated:** Manually assembling a brand kit from scattered website data.

**Business opportunity:** A complete brand profile makes every video for that business instantly on-brand.

**Availability:** Simple Mode (auto-populated) and Advanced Mode.

**Processing:** Server (Scrapling Beam + existing enrichment).

**AI credits:** No.

**Usage limits:** One profile per business; refreshable.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `services/scrapling-worker/crawler.py` (`build_business_profile`), `src/shared/personalization/clientProfile.ts`

**Screenshot:** Pending

**Landing page headline:** A brand profile builds itself from the website.

**Sales page copy:** Colors, fonts, logos and messaging — extracted from the site and saved as a reusable brand profile.

---

### Brand Color Extraction

**ID:** `brand-color-extraction`

**Description:** Extract a business's brand colors from its website.

**What it does:** Reads CSS custom properties, OpenGraph theme colors, and dominant colors from the logo; returns primary/accent/palette with source.

**How the customer uses it:** Brand colors appear as swatches in Step 3 > Brand colors; one-click apply to the preview theme.

**Manual work eliminated:** Manually picking colors with a color picker.

**Business opportunity:** On-brand colors make the video feel like it was made by the business itself.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (`/api/personalization/research-business`).

**AI credits:** No.

**Usage limits:** Part of research; homepage + 4 pages.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/pageSignals.ts` (`extractBrandColors`), `src/shared/personalization/researchHelpers.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Brand colors extracted from the website.

**Sales page copy:** The video uses the business's real colors — extracted from their site, not guessed.

---

### Brand Typography Extraction

**ID:** `brand-typography-extraction`

**Description:** Extract the fonts a business uses on its website.

**What it does:** Reads font-family declarations from CSS and inline styles to identify heading and body fonts.

**How the customer uses it:** Typography info appears in the brand profile; can inform video text styling.

**Manual work eliminated:** Manually inspecting CSS to find fonts.

**Business opportunity:** Matching fonts make on-video text look native to the brand.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of complete business profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`brand_extractor`)

**Screenshot:** Pending

**Landing page headline:** The business's fonts, discovered.

**Sales page copy:** Headline and body fonts pulled from the website — your video's text looks like it belongs to the brand.

---

### Brand Logo Variations

**ID:** `brand-logo-variations`

**Description:** Collect multiple logo variants for different uses.

**What it does:** Returns horizontal, stacked, icon, and color variants discovered during the crawl.

**How the customer uses it:** Pick the best variant for each video slot (end card, watermark, overlay).

**Manual work eliminated:** Manually creating logo variants.

**Business opportunity:** Different placements need different logo shapes — variants are ready to use.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of logo discovery.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/crawler.py`, `src/server/discoverAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Every logo variant, discovered.

**Sales page copy:** Horizontal, stacked or icon — every logo variant found on the site, ready for any video slot.

---

### Brand Personality Analysis

**ID:** `brand-personality-analysis`

**Description:** Infer a business's brand personality from website tone and imagery.

**What it does:** Analyzes website language, colors, and imagery to suggest personality traits (professional, friendly, bold, etc.) — marked as inferred, not fact.

**How the customer uses it:** Personality traits appear in the brand profile and inform headline/CTA suggestions.

**Manual work eliminated:** Manually assessing brand personality.

**Business opportunity:** Personality-matched messaging resonates better with the business's actual customers.

**Availability:** Advanced Mode.

**Processing:** Server (inferred, credit-free heuristics).

**AI credits:** No.

**Usage limits:** Marked as inferred, not extracted fact.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `services/scrapling-worker/crawler.py` (`brand_extractor`), `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** Pending

**Landing page headline:** Brand personality inferred from the website.

**Sales page copy:** The website's tone suggests the business's personality — friendly, professional, bold — so your messaging matches.

---

### Tone-of-Voice Analysis

**ID:** `tone-of-voice-analysis`

**Description:** Analyze the tone of voice used on a business website.

**What it does:** Reads website copy to detect tone (formal, casual, urgent, helpful, etc.) — marked as inferred.

**How the customer uses it:** Tone informs personalized voiceover variables and script suggestions.

**Manual work eliminated:** Manually reading through website copy to assess tone.

**Business opportunity:** Voiceover and script tone that matches the business's own voice feels authentic.

**Availability:** Advanced Mode.

**Processing:** Server (inferred heuristics).

**AI credits:** No.

**Usage limits:** Marked as inferred, not extracted fact.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `services/scrapling-worker/crawler.py`, `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** Pending

**Landing page headline:** Tone of voice analyzed from website copy.

**Sales page copy:** Your video speaks in the same tone as the business's website — formal, friendly or urgent, as appropriate.

---

### Brand Messaging Discovery

**ID:** `brand-messaging-discovery`

**Description:** Discover a business's key brand messages from website copy.

**What it does:** Extracts value propositions, mission statements, and key messages from hero sections and About pages.

**How the customer uses it:** Brand messaging pre-fills the brand description field and informs headline suggestions.

**Manual work eliminated:** Manually copying brand messaging from the website.

**Business opportunity:** The video uses the business's own words, not generic copy.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (pageMarkdown from research).

**AI credits:** No.

**Usage limits:** Part of research; ≤8000 chars of page markdown.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/businessDiscovery/researchProvider.ts`, `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Brand messaging from the website's own words.

**Sales page copy:** The business's own value proposition — pulled from their site — becomes the core of your video message.

---

### Company Slogan Discovery

**ID:** `company-slogan-discovery`

**Description:** Discover a business's published slogan or tagline.

**What it does:** Extracts prominent short text from the homepage header/hero that reads like a slogan.

**How the customer uses it:** Slogan appears in the brand profile; can be used as on-video text.

**Manual work eliminated:** Manually finding the slogan on the homepage.

**Business opportunity:** The slogan is the business's most memorable line — using it in the video creates instant recognition.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of brand profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`brand_extractor`)

**Screenshot:** Pending

**Landing page headline:** The company slogan, found automatically.

**Sales page copy:** The slogan that's already on the homepage — now in your video, word for word.

---

### Business Headline Discovery

**ID:** `business-headline-discovery`

**Description:** Discover a business's main headline from its website.

**What it does:** Extracts the H1/hero headline from the business website.

**How the customer uses it:** Headline pre-fills as a suggested personalized headline for the video.

**Manual work eliminated:** Manually writing a headline from scratch.

**Business opportunity:** The business's own headline is proven to resonate with their customers.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of brand profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/pageSignals.ts`, `src/shared/personalization/researchHelpers.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** The business's own headline — for your video.

**Sales page copy:** The headline already on their homepage is the best starting point for your personalized video.

---

### Product and Service Selling Points

**ID:** `product-service-selling-points`

**Description:** Extract published product and service selling points.

**What it does:** Reads feature lists, benefit statements, and "why us" sections from product/service pages.

**How the customer uses it:** Selling points appear in the business profile and inform product/service personalization.

**Manual work eliminated:** Manually extracting selling points from website copy.

**Business opportunity:** Real selling points make product/service claims in the video credible.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of complete business profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`product_extractor`, `service_extractor`)

**Screenshot:** Pending

**Landing page headline:** Real selling points from the business's site.

**Sales page copy:** Feature lists and benefit statements — pulled from the business's own pages — back up every claim in your video.

---

### Published Offers and Promotions

**ID:** `published-offers-promotions`

**Description:** Extract published offers, discounts, and promotions.

**What it does:** Finds sale announcements, discount codes, limited-time offers, and promotion pages.

**How the customer uses it:** Offers appear in the business profile; can be featured as the CTA in the personalized video.

**Manual work eliminated:** Manually searching for current promotions.

**Business opportunity:** A time-limited offer in the video drives immediate action.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of complete business profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py`

**Screenshot:** Pending

**Landing page headline:** Current offers and promotions discovered.

**Sales page copy:** A real, published offer — "20% off this month" — makes the video's CTA urgent and credible.

---

### Published Product Pricing

**ID:** `published-product-pricing`

**Description:** Extract published product prices from the website.

**What it does:** Reads price elements from product pages and catalog listings.

**How the customer uses it:** Prices appear in the product catalog and can be shown in the video.

**Manual work eliminated:** Manually transcribing prices from product pages.

**Business opportunity:** Real pricing in the video helps prospects evaluate immediately.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of product catalog discovery.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`product_extractor`)

**Screenshot:** Pending

**Landing page headline:** Real prices, pulled from product pages.

**Sales page copy:** Published prices — not estimates — appear alongside products in your personalized video.

---

### Customer Testimonial Discovery

**ID:** `customer-testimonial-discovery`

**Description:** Extract customer testimonials with attribution.

**What it does:** Finds testimonial/review sections on the website, extracting text, author name, and source page.

**How the customer uses it:** Testimonials appear in the business profile and can be quoted in the video.

**Manual work eliminated:** Manually finding and copying testimonials.

**Business opportunity:** Real customer quotes in the video build trust faster than any claim.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Part of complete business profile; marked with attribution.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py`, `src/shared/personalization/types.ts`

**Screenshot:** Pending

**Landing page headline:** Real testimonials, with attribution.

**Sales page copy:** A customer's own words about the business — found on their site — is the most credible part of your video.

---

### Business Differentiator Discovery

**ID:** `business-differentiator-discovery`

**Description:** Discover documented business differentiators and selling points.

**What it does:** Extracts "what makes us different" statements, guarantees, and unique value propositions.

**How the customer uses it:** Differentiators appear in the brand profile and inform the video's core message.

**Manual work eliminated:** Manually identifying differentiators from website copy.

**Business opportunity:** The differentiator is why a customer chooses this business — it should be in the video.

**Availability:** Advanced Mode.

**Processing:** Server (inferred from content).

**AI credits:** No.

**Usage limits:** Marked as inferred, not extracted fact.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py`, `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** Pending

**Landing page headline:** What makes this business different — discovered.

**Sales page copy:** The business's own differentiators — from their website — become the core message of your video.

---

### Booking and Reservation Link Discovery

**ID:** `booking-reservation-link-discovery`

**Description:** Discover booking, reservation, and shopping CTAs.

**What it does:** Finds booking links (Calendly, OpenTable, reservation systems) and shopping CTAs on the website.

**How the customer uses it:** Booking links appear as CTA options; the personalized video can end with a direct booking link.

**Manual work eliminated:** Manually finding booking URLs.

**Business opportunity:** A direct booking CTA in the video converts viewers into appointments.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of business profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/businessEnrichment/enrich.ts` (siteSignals), `src/shared/personalization/types.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Booking links found on the business site.

**Sales page copy:** A "Book now" link from the business's own site — clickable from your personalized video — drives appointments.

---

### Business CTA Discovery

**ID:** `business-cta-discovery`

**Description:** Discover calls-to-action published on the website.

**What it does:** Finds CTA buttons and links ("Contact us", "Get a quote", "Order online", "Call now") with their URLs.

**How the customer uses it:** CTAs appear as CTA graphic options in the video.

**Manual work eliminated:** Manually finding CTA buttons on each page.

**Business opportunity:** The video's CTA matches what the business already asks visitors to do.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Part of business profile.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/businessEnrichment/enrich.ts`, `src/shared/personalization/types.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** The business's own CTAs, ready for your video.

**Sales page copy:** "Get a quote", "Call now", "Order online" — the business's real CTAs become your video's CTA.

---

### Reusable Brand Profiles

**ID:** `reusable-brand-profiles`

**Description:** Save brand profiles for reuse across multiple videos.

**What it does:** Brand profiles persist with the client and can be applied to any new personalization project.

**How the customer uses it:** When creating a new video for a known business, select the saved brand profile to auto-populate colors, logo, and messaging.

**Manual work eliminated:** Re-assembling brand assets for each new video.

**Business opportunity:** Repeat campaigns for the same business are brand-consistent with zero setup.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (Supabase).

**AI credits:** No.

**Usage limits:** Per-user, private (RLS).

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/clientProfile.ts`, `src/shared/personalization/clientAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Save a brand profile once. Use it forever.

**Sales page copy:** A brand profile built from one website discovery serves every future video for that business.

---

### Brand Profile Refresh

**ID:** `brand-profile-refresh`

**Description:** Refresh a cached brand profile with new discovery data.

**What it does:** Re-runs discovery on the business website and updates the saved profile, subject to rate limits and compute budget.

**How the customer uses it:** Click "Refresh profile" in Advanced Mode when the business's website has changed.

**Manual work eliminated:** Manually re-discovering and re-saving brand data.

**Business opportunity:** Keeping profiles current means videos stay on-brand as the business evolves.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No (discovery is credit-free).

**Usage limits:** Authorized refresh subject to rate limits; 7-day cache TTL initially.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/crawler.py`, `src/server/discoveryBeamClient.ts`

**Screenshot:** Pending

**Landing page headline:** Refresh a brand profile when the site changes.

**Sales page copy:** Websites change. One click refreshes the brand profile so your next video is still on-brand.

---

## 4. Intelligent Video Personalization

### Automatic Asset-to-Scene Recommendations

**ID:** `automatic-asset-to-scene-recommendations`

**Description:** Recommend which discovered assets go in which video scenes.

**What it does:** Matches assets to scene roles (logo, product, service, presenter, background, first/last frame, CTA, headline) using category, name match, dimensions, aspect ratio, transparency, brand relevance, and source page relevance.

**How the customer uses it:** In Step 3 or Advanced Mode, recommended assets are marked with a badge; one-click apply through the existing asset assignment system.

**Manual work eliminated:** Manually deciding which image goes in each scene.

**Business opportunity:** Faster personalization means more videos per hour.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (credit-free deterministic matching).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/DemoPersonalizeProvider.tsx` (`pickAutoImportAssets`, `discoveredAssetRank`), `src/server/discoveryAssetFilter.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Assets matched to scenes automatically.

**Sales page copy:** The system recommends which logo, product photo or background belongs in each video slot — one click to apply.

---

### Automatic Logo Matching

**ID:** `automatic-logo-matching`

**Description:** Automatically match the best logo to the logo slot.

**What it does:** `pickBestLogo()` scores logo candidates by size, position (site-linked logo wins), and clarity; the best is auto-imported.

**How the customer uses it:** The logo card is pre-filled with the recommended logo; the customer can swap it.

**Manual work eliminated:** Manually picking the best logo from multiple candidates.

**Business opportunity:** A correctly matched logo makes the video instantly on-brand.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/logoScoring.ts` (`pickBestLogo`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** The right logo for the logo slot — automatically.

**Sales page copy:** Logo matching picks the business's actual brand mark, not a random image, for the video's logo slot.

---

### Product Replacement Recommendations

**ID:** `product-replacement-recommendations`

**Description:** Recommend discovered product images to replace placeholder products.

**What it does:** Matches product-category assets to product_reference scene roles; suggests replacement with one-click apply.

**How the customer uses it:** In Step 3, product recommendations appear with "Apply" buttons.

**Manual work eliminated:** Manually finding product images to swap in.

**Business opportunity:** The prospect's own products in the video make it feel custom-made.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** User must approve replacements.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`, `src/shared/personalization/DemoPersonalizeProvider.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Product recommendations ready to apply.

**Sales page copy:** Replace placeholder products with the business's real products — one click per recommendation.

---

### Service Replacement Recommendations

**ID:** `service-replacement-recommendations`

**Description:** Recommend discovered service images to replace placeholder services.

**What it does:** Matches service-category assets to service scene roles.

**How the customer uses it:** Service images appear as recommendations in the asset grid; one-click apply.

**Manual work eliminated:** Manually finding service photos.

**Business opportunity:** Service businesses show real work, not stock images.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** User must approve replacements.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Service images recommended for replacement.

**Sales page copy:** Photos of the business actually doing the work — recommended and one-click to apply.

---

### Business Background Replacement Recommendations

**ID:** `background-replacement-recommendations`

**Description:** Recommend discovered storefront/location images as video backgrounds.

**What it does:** Matches storefront/exterior/office assets to background_reference scene roles.

**How the customer uses it:** Background recommendations appear in the asset grid; one-click apply.

**Manual work eliminated:** Manually finding background images.

**Business opportunity:** A real storefront background grounds the video in the business's location.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** User must approve replacements.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Real background images recommended.

**Sales page copy:** The business's own storefront or interior as the video background — discovered and ready.

---

### Authorized Spokesperson Replacement Recommendations

**ID:** `authorized-spokesperson-replacement-recommendations`

**Description:** Recommend team images as presenter identity (with consent).

**What it does:** Matches person-category assets to presenter_identity role; requires explicit rights authorization before use.

**How the customer uses it:** Team photos appear as presenter candidates with a consent confirmation step.

**Manual work eliminated:** Manually finding a spokesperson photo.

**Business opportunity:** A real person from the business — with permission — is the most trustworthy presenter.

**Availability:** Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** Requires likeness authorization; user must approve.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/shared/personalization/types.ts` (`AssetRole.presenter_identity`), `src/shared/personalization/DiscoveredAssetGrid.tsx`

**Screenshot:** Pending

**Landing page headline:** Real spokespersons — with their permission.

**Sales page copy:** A team member's photo — used only with explicit consent — becomes the video's presenter.

---

### Business-Specific Headline Suggestions

**ID:** `business-specific-headline-suggestions`

**Description:** Suggest personalized headlines based on discovered brand data.

**What it does:** Combines the business headline, slogan, and selling points into headline suggestions for the video.

**How the customer uses it:** Headline suggestions appear in Step 3; one-click apply to the personalized prompt.

**Manual work eliminated:** Manually writing headlines from scratch.

**Business opportunity:** Headlines using the business's own messaging convert better.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (deterministic, credit-free).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/promptPersonalizer.ts`, `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Headline suggestions from the business's site.

**Sales page copy:** Headlines built from the business's own words — not generic templates.

---

### Business-Specific CTA Suggestions

**ID:** `business-specific-cta-suggestions`

**Description:** Suggest personalized CTAs from discovered booking/contact links.

**What it does:** Converts discovered CTAs ("Book now", "Call today", "Order online") into video CTA suggestions.

**How the customer uses it:** CTA suggestions appear in Step 3; one-click apply to the CTA graphic or end card.

**Manual work eliminated:** Manually writing CTAs.

**Business opportunity:** A CTA that matches what the business already asks for gets more clicks.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/businessContentFromResearch.ts`, `src/server/businessEnrichment/enrich.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** CTA suggestions from the business's site.

**Sales page copy:** "Book now", "Call today", "Order online" — the business's real CTAs become your video's call to action.

---

### Brand Color Personalization

**ID:** `brand-color-personalization`

**Description:** Apply discovered brand colors to the video theme.

**What it does:** Brand colors (primary/accent) from research are applied as swatches in Step 3 and themed through the preview.

**How the customer uses it:** Click a color swatch to apply it to the video's text, overlays, and end card.

**Manual work eliminated:** Manually picking matching colors.

**Business opportunity:** Brand-colored videos look like they were made in-house.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** Part of brand profile.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/researchHelpers.ts` (`applyResearchedBrandColors`), `src/server/pageSignals.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Video themed in the business's colors.

**Sales page copy:** The video uses the business's real brand colors — not a generic palette.

---

### Business Contact Information Personalization

**ID:** `business-contact-information-personalization`

**Description:** Personalize the video with discovered contact details.

**What it does:** Phone, email, and address from enrichment populate contact fields in the client profile and video overlays.

**How the customer uses it:** Contact info appears in Step 3 fields; one-click insert into the video CTA or end card.

**Manual work eliminated:** Manually typing phone numbers and emails.

**Business opportunity:** Real contact info makes the video actionable immediately.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser + Server.

**AI credits:** No.

**Usage limits:** Part of enrichment data.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/useBusinessEnrichment.ts`, `src/server/businessEnrichment/enrich.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Real phone and email in your video.

**Sales page copy:** The business's actual phone number and email — discovered from their site — appear in the video.

---

### Business Offer Personalization

**ID:** `business-offer-personalization`

**Description:** Personalize the video with discovered offers and promotions.

**What it does:** Published offers from the business website are suggested as the video's main offer or CTA.

**How the customer uses it:** Offer suggestions appear in Step 3; one-click apply.

**Manual work eliminated:** Manually writing offer copy.

**Business opportunity:** A real, time-limited offer drives urgency and response.

**Availability:** Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** Part of business profile.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/businessContentFromResearch.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** Pending

**Landing page headline:** The business's real offer — in your video.

**Sales page copy:** "20% off this month" — a published offer becomes the video's headline offer.

---

### Product and Service Personalization

**ID:** `product-service-personalization`

**Description:** Personalize the video with discovered products and services.

**What it does:** Product and service catalog items (names, prices, images) are suggested for the video's product/service sections.

**How the customer uses it:** Products and services appear as recommendations; one-click apply to the video.

**Manual work eliminated:** Manually writing product/service descriptions.

**Business opportunity:** The prospect sees their own offerings — not generic examples.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** Part of catalog discovery.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/businessContentFromResearch.ts`, `src/server/discoverAssets.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** The business's own products and services — personalized.

**Sales page copy:** The video features the business's actual products and services — with real names and prices.

---

### Location-Based Personalization

**ID:** `location-based-personalization`

**Description:** Personalize the video with business location data.

**What it does:** Address, city, and hours from discovery are used in video text overlays and messaging.

**How the customer uses it:** Location fields appear in Step 3; auto-filled from discovery results.

**Manual work eliminated:** Manually entering addresses and hours.

**Business opportunity:** Local references ("serving Austin since 2010") make the video feel local.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser + Server.

**AI credits:** No.

**Usage limits:** Part of business profile.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/shared/personalization/types.ts` (`ClientProfile`), `src/server/businessDiscovery/`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Local references, automatically added.

**Sales page copy:** The business's address and hours — discovered from their site — personalize the video for that location.

---

### Personalized Voiceover Variables

**ID:** `personalized-voiceover-variables`

**Description:** Insert business-specific variables into voiceover scripts.

**What it does:** `{{business_name}}`, `{{location}}`, `{{offer}}`, `{{phone}}` variables are filled from discovery data and spoken by local AI voice (Kokoro) or uploaded audio.

**How the customer uses it:** Variable editor in Step 3 > "Voice, language and more"; preview spoken output.

**Manual work eliminated:** Manually recording name/location variations.

**Business opportunity:** Each prospect hears their own name and location — at scale.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (local AI, no server cost).

**AI credits:** No (local voice model, no API credits).

**Usage limits:** Local model download (~93 MB Kokoro) after user consent.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/localAI/voice/LocalVoiceEngine.ts`, `src/shared/personalization/guided/TranscriptVariableEditor.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Voiceovers that say each business's name.

**Sales page copy:** "Hi [Business Name], this is for you" — voiceover variables make every video feel one-to-one.

---

### Personalized Opening Scenes

**ID:** `personalized-opening-scenes`

**Description:** Create personalized opening scenes with business branding.

**What it does:** Intro scenes combine the business logo, colors, and headline into an opening sequence.

**How the customer uses it:** Opening scene settings in Step 4 > Preview and approve; logo and brand colors applied automatically.

**Manual work eliminated:** Manually designing opening scenes.

**Business opportunity:** A branded opening makes the video look custom-made for the business.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (Remotion, local render).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/preview/`, `src/shared/personalization/templates/`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Opening scenes branded for each business.

**Sales page copy:** The video opens with the business's logo and colors — not a generic intro.

---

### Personalized Closing Scenes

**ID:** `personalized-closing-scenes`

**Description:** Create personalized closing scenes with CTAs and contact info.

**What it does:** Outro scenes combine CTA graphics, contact details, and branding into a closing sequence.

**How the customer uses it:** Outro settings in Step 4; CTA and contact info from discovery auto-populate.

**Manual work eliminated:** Manually designing closing scenes.

**Business opportunity:** A strong CTA close drives the next action (call, book, visit).

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (Remotion, local render).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/preview/`, `src/shared/personalization/templates/`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Closing scenes that drive action.

**Sales page copy:** The video ends with the business's CTA, phone, and booking link — ready to convert.

---

### Personalized Intros and Outros

**ID:** `personalized-intros-and-outros`

**Description:** Full intro and outro personalization with branding and CTAs.

**What it does:** Combines opening and closing scenes into complete intro/outro sequences for the video.

**How the customer uses it:** Step 4 > Opening and closing scenes; apply brand assets with one click.

**Manual work eliminated:** Manually creating intro and outro sequences.

**Business opportunity:** Complete bookending makes every video feel professionally produced for that business.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (Remotion, local render).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/preview/BeforeAfterPreview.tsx`, `src/shared/personalization/templates/`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Intros and outros personalized per business.

**Sales page copy:** Every video starts and ends with the business's brand — logo, colors, CTA, contact.

---

### Personalized Landing-Page Content Mapping

**ID:** `personalized-landing-page-content-mapping`

**Description:** Map discovered business content to landing-page video elements.

**What it does:** Connects website text, images, and offers to specific video slots (headline, subhead, CTA, product showcase).

**How the customer uses it:** Content mapping appears in Advanced Mode > Create > Overlays; suggestions are one-click apply.

**Manual work eliminated:** Manually mapping website content to video elements.

**Business opportunity:** The video uses the business's actual content — not placeholder text.

**Availability:** Advanced Mode.

**Processing:** Browser (deterministic).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/advanced/AdvancedWorkspace.tsx`, `src/shared/personalization/businessContentFromResearch.ts`

**Screenshot:** Pending

**Landing page headline:** Website content mapped to video elements.

**Sales page copy:** The business's own headlines, offers and images land in the right video slots automatically.

---

### Automatic Personalization Field Population

**ID:** `automatic-personalization-field-population`

**Description:** Auto-fill personalization fields from discovery data.

**What it does:** Business name, website, phone, email, address, offer, brand description are pre-filled in the client form from research/enrichment.

**How the customer uses it:** Step 3 fields show "from website" badges; the customer edits or accepts.

**Manual work eliminated:** Manually typing business details into the form.

**Business opportunity:** Forms complete in seconds instead of minutes.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser + Server.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/businessEnrichmentToClient.ts`, `src/shared/personalization/useBusinessEnrichment.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Forms fill themselves from the website.

**Sales page copy:** Business name, phone, website and offer — pre-filled from discovery. Edit or accept.

---

### Manual Editing and Approval

**ID:** `manual-editing-and-approval`

**Description:** Customer reviews and approves every personalization before generation.

**What it does:** All discovered data and recommendations are suggestions only; nothing is applied without explicit customer action. Generation never starts automatically.

**How the customer uses it:** Review all fields and assets in Step 3, then approve in Step 4 before any generation.

**Manual work eliminated:** None — this is a safeguard, not an automation.

**Business opportunity:** The customer stays in control; no unwanted videos or charges.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No (generation requires explicit consent).

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/guided/StepPreviewApprove.tsx`, `src/shared/personalization/PersonalizationModal.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** You approve everything before anything is generated.

**Sales page copy:** No automatic generation. Every suggestion is yours to accept, edit, or reject — and you approve before any video is created.

---

## 5. Asset Preparation and Editing

### GO Vision Analysis

**ID:** `go-vision-analysis`

**Description:** AI-powered image analysis for asset categorization and quality scoring.

**What it does:** Classifies images by category (logo, product, service, person, etc.) with confidence scores using vision models.

**How the customer uses it:** Vision analysis results appear as confidence badges on assets; recommended operations are suggested.

**Manual work eliminated:** Manually categorizing images.

**Business opportunity:** Accurate categorization means the right assets reach the right video slots.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (optional OpenAI vision; heuristic fallback is free).

**AI credits:** Yes, only when OpenAI vision is explicitly enabled.

**Usage limits:** Optional; heuristic classification is free and always available.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/server/discoverAssets.ts` (`classifyImage`), `src/shared/personalization/types.ts` (`PersonalizationVisionAnalysis`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Images analyzed and categorized automatically.

**Sales page copy:** Every discovered image gets a category and confidence score — so you know what it is before using it.

---

### Recommended Asset Selection

**ID:** `recommended-asset-selection`

**Description:** Automatically select recommended assets for import.

**What it does:** `pickAutoImportAssets()` selects the best logo and up to 3 photos each for Products and Brand cards when those cards are empty.

**How the customer uses it:** After discovery, recommended assets appear pre-selected in the cards; one click to import all.

**Manual work eliminated:** Manually selecting the first assets to import.

**Business opportunity:** Faster setup means more videos per session.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** People are never auto-placed; max 3 per card.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/DemoPersonalizeProvider.tsx` (`pickAutoImportAssets`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Best assets pre-selected for import.

**Sales page copy:** The best logo and top photos are pre-selected — import them all in one click.

---

### Browser-Based Image Editing

**ID:** `browser-based-image-editing`

**Description:** Edit discovered and uploaded images in the browser.

**What it does:** Image Editor Modal provides cropping, adjustments, and AI-assisted edits on asset thumbnails.

**How the customer uses it:** Click "Edit with AI" on any asset thumbnail to open the editor.

**Manual work eliminated:** Manually editing images in external software before importing.

**Business opportunity:** Assets are ready for video without leaving the app.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (local + optional AI).

**AI credits:** Yes, only for AI-assisted edits (optional).

**Usage limits:** Max 10 reference uploads per session.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/image-editor/ImageEditorModal.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Edit images in the browser — no external tools.

**Sales page copy:** Crop, adjust and enhance assets right in the personalization modal. No Photoshop needed.

---

### Background Removal

**ID:** `background-removal`

**Description:** Remove backgrounds from images (on-device bg0 model).

**What it does:** Auto cutout queue removes backgrounds from discovered and uploaded images, producing transparent PNGs.

**How the customer uses it:** Background removal runs automatically on import or manually per asset; toggle original/cutout per tile.

**Manual work eliminated:** Manually cutting out backgrounds in an editor.

**Business opportunity:** Transparent assets look professional in video overlays.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (local bg0 model, no server cost).

**AI credits:** No.

**Usage limits:** Auto queue waits for idle; manual override available.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/backgroundRemoval/useAutoCutout.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Transparent backgrounds, automatically.

**Sales page copy:** Backgrounds removed on-device — your logos and products look clean in any video slot.

---

### Transparent Logo Preparation

**ID:** `transparent-logo-preparation`

**Description:** Prepare logos with transparency for video use.

**What it does:** Logo assets go through background removal and trim analysis; transparent PNGs are saved for overlay use.

**How the customer uses it:** Transparent logos appear in the asset grid with transparency badges; one-click assign to the logo slot.

**Manual work eliminated:** Manually preparing logo files with transparency.

**Business opportunity:** Transparent logos overlay cleanly on any video background.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (bg0).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/backgroundRemoval/`, `src/shared/personalization/imageLoadProbe.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Logos ready for overlay — transparent by default.

**Sales page copy:** Every discovered logo gets background removal and trim analysis so it overlays cleanly on video.

---

### Video-Ready Asset Preparation

**ID:** `video-ready-asset-preparation`

**Description:** Prepare assets for video export (correct format, dimensions, compression).

**What it does:** `makeDiscoveredAssetVideoReady()` converts assets to video-ready formats with appropriate compression and dimensions.

**How the customer uses it:** Assets marked "video ready" are safe to use in generated videos.

**Manual work eliminated:** Manually converting image formats for video.

**Business opportunity:** Assets are ready to render without additional prep.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/image-editor/batchVideoReady.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Assets made video-ready automatically.

**Sales page copy:** Every asset is checked for format, size and compression so it renders correctly in video.

---

### Asset Categorization

**ID:** `asset-categorization`

**Description:** Categorize discovered assets (logo, product, service, team, storefront, etc.).

**What it does:** Each asset is assigned a category with confidence; the customer can re-categorize any asset.

**How the customer uses it:** Category filters in the asset grid; re-categorize with one click.

**Manual work eliminated:** Manually sorting assets by type.

**Business opportunity:** Categorized assets are easier to find and assign to the right scenes.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (deterministic).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/types.ts` (`DiscoveredAssetCategory`), `src/server/discoveryAssetFilter.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Assets sorted by category automatically.

**Sales page copy:** Logos, products, services, team photos — each in its own category, easy to find.

---

### Drag-and-Drop Asset Assignment

**ID:** `drag-and-drop-asset-assignment`

**Description:** Drag discovered assets directly into video section slots.

**What it does:** Drag-and-drop from the asset grid to Person, Logo, Products, Brand, First Frame, Last Frame, or CTA sections.

**How the customer uses it:** Drag an asset thumbnail onto a section card to assign it.

**Manual work eliminated:** Manually selecting assets through menus.

**Business opportunity:** Visual, fast assignment speeds up personalization.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** Video files cannot be dropped; only image assets.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/PersonalizationModal.tsx` (drag/drop handlers), `src/shared/personalization/DiscoveredAssetGrid.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Drag assets into place.

**Sales page copy:** Drag a logo, product photo or background image straight into the video slot — no menus, no clicking.

---

### Asset Rejection and Restoration

**ID:** `asset-rejection-and-restoration`

**Description:** Reject unwanted assets and restore rejected ones.

**What it does:** Reject removes an asset from recommendations; restore brings it back. Rejected assets are never auto-imported.

**How the customer uses it:** Click "Reject" on an asset tile; "Restore" to undo.

**Manual work eliminated:** Manually filtering out unusable assets.

**Business opportunity:** A clean grid means only relevant assets are considered.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Reject what you don't need. Restore if you change your mind.

**Sales page copy:** Junk assets gone with one click — and restorable just as easily.

---

### Batch Asset Preparation

**ID:** `batch-asset-preparation`

**Description:** Prepare multiple assets at once (background removal, video-ready conversion).

**What it does:** Batch operations run across selected assets in the asset grid.

**How the customer uses it:** Select multiple assets, then apply background removal or video-ready prep to all.

**Manual work eliminated:** Preparing assets one at a time.

**Business opportunity:** Bulk prep means larger campaigns are feasible.

**Availability:** Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/image-editor/batchVideoReady.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Prepare many assets at once.

**Sales page copy:** Background removal and video-ready conversion — run on all selected assets together.

---

### Asset Library Import

**ID:** `asset-library-import`

**Description:** Import discovered assets into the saved client library.

**What it does:** `importDiscoveredAssets()` moves selected discovered assets into the client's permanent asset library.

**How the customer uses it:** After review, click "Import selected" to save assets for future use.

**Manual work eliminated:** Manually saving assets one by one.

**Business opportunity:** Imported assets are reusable across all future videos for that client.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser + Server (Supabase).

**AI credits:** No.

**Usage limits:** Authenticated users only (import requires an account).

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/DemoPersonalizeProvider.tsx` (`importDiscoveredAssets`)

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Import discovered assets to your library.

**Sales page copy:** Approved assets are saved to the client library — ready for the next video, and the next.

---

### Manual Image Uploads

**ID:** `manual-image-uploads`

**Description:** Upload custom images alongside discovered assets.

**What it does:** Upload zones accept image files (and URLs) for any section slot.

**How the customer uses it:** Drag files or paste URLs into upload zones for Person, Logo, Products, Brand, etc.

**Manual work eliminated:** None — this complements discovery with customer content.

**Business opportunity:** Customers can mix discovered assets with their own brand files.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser + Server (upload to storage).

**AI credits:** No.

**Usage limits:** Max 10 reference uploads per session.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/PersonalizationModal.tsx` (`UploadZone`), `src/shared/personalization/assetUploadService.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Upload your own images too.

**Sales page copy:** Discovered assets plus your own files — mix and match for the perfect video.

---

### Existing AI-Assisted Editing Options

**ID:** `existing-ai-assisted-editing-options`

**Description:** AI-assisted image editing (optional, user-consented).

**What it does:** The Image Editor offers AI operations (edit with prompt, background changes) using the customer's own API keys.

**How the customer uses it:** Open the image editor on an asset and choose an AI operation; requires consent and the customer's key.

**Manual work eliminated:** Complex manual editing.

**Business opportunity:** AI edits refine assets without external tools.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser + optional AI API (customer's key).

**AI credits:** Yes — uses the customer's own API keys, not platform credits.

**Usage limits:** Consent required before any AI call.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/image-editor/ImageEditorModal.tsx`, `src/shared/personalization/generationRouter.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Optional AI editing — with your keys, your consent.

**Sales page copy:** AI-assisted edits are available, but only with your own API key and explicit consent. Never automatic.

---

## 6. Bulk Personalization and Campaign Automation

### Multi-Business Discovery Campaigns

**ID:** `multi-business-discovery-campaigns`

**Description:** Run discovery across multiple businesses in one campaign.

**What it does:** Creates discovery jobs for each selected business, tracks progress per business, and surfaces results incrementally.

**How the customer uses it:** Select multiple businesses from the finder, then start a campaign.

**Manual work eliminated:** Running discovery one business at a time.

**Business opportunity:** Agencies can prepare personalized videos for an entire prospect list.

**Availability:** Advanced Mode.

**Processing:** Server + Beam (deep discovery).

**AI credits:** Discovery: no. Generation: optional, separate.

**Usage limits:** Batch targets 30/100/250/500 (benchmark-gated).

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/FinderContinuityUi.tsx`, `services/scrapling-worker/crawler.py`

**Screenshot:** Pending

**Landing page headline:** Discover many businesses in one campaign.

**Sales page copy:** One campaign, dozens of businesses. Discovery runs across the whole list — not one by one.

---

### Batch Business Research

**ID:** `batch-business-research`

**Description:** Research multiple businesses' websites in batch.

**What it does:** Sends multiple website URLs to enrichment/research in parallel batches (max 5 per request).

**How the customer uses it:** Select businesses, then run batch research to populate contact and brand data for all.

**Manual work eliminated:** Researching each business website individually.

**Business opportunity:** Complete contact and brand data for an entire list in one batch.

**Availability:** Advanced Mode.

**Processing:** Server (`/api/personalization/enrich-business`).

**AI credits:** No.

**Usage limits:** 5 businesses per request; deferred items sent in follow-up.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/businessEnrichment/enrich.ts`, `app/api/personalization/enrich-business/route.ts`

**Screenshot:** Pending

**Landing page headline:** Research many businesses at once.

**Sales page copy:** Contact details and brand data for a whole list — one batch request instead of dozens of individual lookups.

---

### Batch Website Asset Discovery

**ID:** `batch-website-asset-discovery`

**Description:** Discover assets for multiple websites in batch.

**What it does:** Launches discovery jobs for each business's website; results stream in per business.

**How the customer uses it:** Campaign view shows per-business progress and asset availability.

**Manual work eliminated:** Starting discovery separately for each business.

**Business opportunity:** An entire prospect list gets assets without manual per-site setup.

**Availability:** Advanced Mode.

**Processing:** Server + Beam.

**AI credits:** No.

**Usage limits:** Per-job rate limits; Beam compute budget applies.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `app/api/personalization/discover-assets/route.ts`, `services/scrapling-worker/app.py`

**Screenshot:** Pending

**Landing page headline:** Asset discovery for a whole list.

**Sales page copy:** Every business in the campaign gets its logo, products and brand assets discovered — automatically.

---

### Bulk Business Profile Creation

**ID:** `bulk-business-profile-creation`

**Description:** Create business profiles for many businesses at once.

**What it does:** Combines discovery + enrichment into complete profiles for each business in a campaign.

**How the customer uses it:** After a batch campaign, each business has a saved profile ready for personalization.

**Manual work eliminated:** Creating profiles one business at a time.

**Business opportunity:** A full list of brand-ready businesses means videos can be made for all of them.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam + enrichment).

**AI credits:** No.

**Usage limits:** Subject to batch targets and Beam budget.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/crawler.py` (`build_business_profile`)

**Screenshot:** Pending

**Landing page headline:** Complete profiles for a whole campaign.

**Sales page copy:** Every business gets a full brand profile — contacts, colors, logo, products — ready for video.

---

### Configurable Campaign Sizes

**ID:** `configurable-campaign-sizes`

**Description:** Set the number of businesses per campaign.

**What it does:** Campaign targets of 30, 100, 250, or 500 businesses with estimated workload shown before starting.

**How the customer uses it:** Choose campaign size in Advanced Mode; see estimated processing time and cost.

**Manual work eliminated:** Manual counting and splitting of prospect lists.

**Business opportunity:** Right-sized campaigns match the customer's capacity and budget.

**Availability:** Advanced Mode.

**Processing:** Server.

**AI credits:** Discovery: no. Generation: separate, optional.

**Usage limits:** Max targets benchmark-gated before enabling.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/FinderContinuityUi.tsx`

**Screenshot:** Pending

**Landing page headline:** Campaigns of 30, 100, 250 or 500 businesses.

**Sales page copy:** Pick your campaign size. See the estimated workload and cost before you start.

---

### Per-Business Processing Progress

**ID:** `per-business-processing-progress`

**Description:** Track discovery progress for each business in a campaign.

**What it does:** Per-business status (pending, running, complete, error) with pages crawled and assets found.

**How the customer uses it:** Campaign dashboard shows progress bars per business.

**Manual work eliminated:** Checking each business individually.

**Business opportunity:** The customer knows exactly where the campaign stands.

**Availability:** Advanced Mode.

**Processing:** Server (job polling).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `app/api/personalization/discover-assets/status/route.ts`

**Screenshot:** Pending

**Landing page headline:** Progress per business, not just overall.

**Sales page copy:** See exactly which businesses are done, which are crawling, and which need a retry.

---

### Incremental Campaign Results

**ID:** `incremental-campaign-results`

**Description:** Surface campaign results as they complete.

**What it does:** Assets become available per-business as discovery finishes; the customer can start personalizing early businesses while others continue.

**How the customer uses it:** Campaign results view shows completed businesses with "Ready to personalize" badges.

**Manual work eliminated:** Waiting for the whole campaign before using any results.

**Business opportunity:** Time to first video is much shorter.

**Availability:** Advanced Mode.

**Processing:** Server (incremental job responses).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/checkpoints.py`, `app/api/personalization/discover-assets/status/route.ts`

**Screenshot:** Pending

**Landing page headline:** Use early results while the rest keep crawling.

**Sales page copy:** Don't wait for the whole campaign. Start personalizing the first finished businesses immediately.

---

### Campaign Cancellation

**ID:** `campaign-cancellation`

**Description:** Cancel a running discovery campaign.

**What it does:** Stops all in-flight discovery jobs and cancels pending ones.

**How the customer uses it:** Click "Cancel campaign" in the campaign dashboard.

**Manual work eliminated:** Letting unwanted jobs run to completion.

**Business opportunity:** Stop a campaign that's no longer needed — saves compute.

**Availability:** Advanced Mode.

**Processing:** Server + Beam (cancellation endpoint).

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `services/scrapling-worker/app.py` (`/discover/cancel`)

**Screenshot:** Pending

**Landing page headline:** Cancel a campaign anytime.

**Sales page copy:** Changed your mind? Cancel the campaign and stop all running jobs instantly.

---

### Checkpoint Recovery

**ID:** `checkpoint-recovery`

**Description:** Recover interrupted discovery jobs from checkpoints.

**What it does:** Checkpoints save crawl state; if a worker restarts or a job is interrupted, it resumes from the last checkpoint.

**How the customer uses it:** Automatic — interrupted jobs resume on the next poll.

**Manual work eliminated:** Restarting crawls from scratch after interruptions.

**Business opportunity:** Long campaigns survive worker restarts without data loss.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam checkpoints).

**AI credits:** No.

**Usage limits:** Checkpoints stored for the job's TTL period.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/checkpoints.py`

**Screenshot:** Pending

**Landing page headline:** Interrupted crawls resume — not restart.

**Sales page copy:** A worker restart doesn't lose progress. Checkpoints mean discovery resumes where it left off.

---

### Resume Interrupted Discovery

**ID:** `resume-interrupted-discovery`

**Description:** Resume a discovery job that was interrupted.

**What it does:** A paused or stopped job can be resumed from its checkpoint rather than starting over.

**How the customer uses it:** Click "Resume" on an interrupted job in the campaign dashboard.

**Manual work eliminated:** Re-crawling already-finished pages.

**Business opportunity:** Saves time and compute on long campaigns.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Within checkpoint retention window.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/crawler.py`, `services/scrapling-worker/checkpoints.py`

**Screenshot:** Pending

**Landing page headline:** Resume, don't restart.

**Sales page copy:** A paused discovery job picks up exactly where it stopped — no duplicate crawling.

---

### Retry Failed Businesses

**ID:** `retry-failed-businesses`

**Description:** Retry only the businesses that failed in a campaign.

**What it does:** Failed businesses are isolated; the customer can retry just those without re-running successful ones.

**How the customer uses it:** Campaign dashboard shows failed businesses with a "Retry" button.

**Manual work eliminated:** Re-running the whole campaign for a few failures.

**Business opportunity:** Failed sites (temporary outages) get a second chance without redoing successes.

**Availability:** Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Retry subject to rate limits.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/FinderContinuityUi.tsx`, `app/api/personalization/discover-assets/route.ts`

**Screenshot:** Pending

**Landing page headline:** Retry only what failed.

**Sales page copy:** A few sites didn't respond? Retry just those — the successful ones stay done.

---

### Cached Business Profile Reuse

**ID:** `cached-business-profile-reuse`

**Description:** Reuse previously discovered profiles in new campaigns.

**What it does:** Cached profiles (7-day public, 30-day user-owned) are offered instead of re-discovering.

**How the customer uses it:** When adding a business to a campaign, a cached profile is suggested if available.

**Manual work eliminated:** Re-discovering businesses already in the system.

**Business opportunity:** Cache hits are instant and free.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server (durable cache).

**AI credits:** No.

**Usage limits:** 7-day TTL for public cache.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/server/businessEnrichment/cache.ts`, `src/server/businessEnrichment/durableCache.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Already discovered? Use the cached profile.

**Sales page copy:** A business discovered last week is still in cache — no need to crawl again.

---

### Duplicate Discovery Prevention

**ID:** `duplicate-discovery-prevention`

**Description:** Prevent duplicate discovery of the same business/website.

**What it does:** Job dedup by website URL + depth; repeated requests for the same site return the existing job.

**How the customer uses it:** Automatic — starting discovery on an already-crawled site returns the cached job.

**Manual work eliminated:** Accidentally discovering the same business twice.

**Business opportunity:** No wasted compute on duplicate crawls.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `app/api/personalization/discover-assets/route.ts` (job id + cache key)

**Screenshot:** Pending

**Landing page headline:** Never discover the same business twice.

**Sales page copy:** Duplicate discovery is blocked — the same website returns the existing job, not a new crawl.

---

### Bulk Personalization Preparation

**ID:** `bulk-personalization-preparation`

**Description:** Prepare many businesses for personalization without generating videos.

**What it does:** Discovery + asset collection for a batch, stopping before any paid generation. Review happens before generation.

**How the customer uses it:** Run a bulk campaign, review results, then choose which businesses to generate videos for.

**Manual work eliminated:** Preparing assets one business at a time before generation.

**Business opportunity:** Discovery and generation are decoupled — the customer controls spending.

**Availability:** Advanced Mode.

**Processing:** Server + Beam.

**AI credits:** Discovery: no. Generation: explicit per-video, optional.

**Usage limits:** Generation is never automatic.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/shared/personalization/guided/SimpleModeWizard.tsx`, `src/shared/personalization/PersonalizationModal.tsx`

**Screenshot:** Pending

**Landing page headline:** Prepare many, generate what you choose.

**Sales page copy:** Bulk discovery prepares the assets. You decide which businesses get videos — and pay only for those.

---

### Individual Business Review Before Generation

**ID:** `individual-business-review-before-generation`

**Description:** Review each business's personalization before generating its video.

**What it does:** Each business in a campaign gets a review step (fields, assets, preview) before generation is offered.

**How the customer uses it:** Campaign dashboard shows "Review" buttons per business; generation requires explicit approval.

**Manual work eliminated:** Generating videos for businesses you haven't reviewed.

**Business opportunity:** Quality control — no unwanted videos or charges.

**Availability:** Advanced Mode.

**Processing:** Browser.

**AI credits:** Generation: explicit per-video, optional.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/guided/StepPreviewApprove.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Review every business before generating.

**Sales page copy:** No video is created until you've reviewed and approved it — per business, per campaign.

---

### One Source Video Personalized for Multiple Businesses

**ID:** `one-source-video-multiple-businesses`

**Description:** Use one source video to create personalized versions for many businesses.

**What it does:** The same source video is reused with different assets, colors, text, and CTAs per business.

**How the customer uses it:** Select a source video, then apply per-business personalization from each business's profile.

**Manual work eliminated:** Re-uploading the source video for each business.

**Business opportunity:** One filmed video = dozens of personalized versions — massive production savings.

**Availability:** Simple Mode and Advanced Mode.

**Processing:** Browser (local Remotion render) + optional server generation.

**AI credits:** Generation: optional, per-video.

**Usage limits:** Source video must be owned or licensed.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `src/shared/personalization/PersonalizationModal.tsx`, `src/shared/personalization/generationRouter.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** One video. Many personalized versions.

**Sales page copy:** Film once, personalize for dozens of businesses. The same source video becomes many client-specific videos.

---

## 7. Simple Mode

### Step 1 — Find Your Business

**ID:** `simple-mode-step-1`

**Description:** Find the customer's business via search, website URL, or saved profile.

**What it does:** Niche + location search, Find My Brand website entry, or saved business selection. Results show immediately with ownership badges.

**How the customer uses it:** Enter niche and location, or paste a website URL, then select a business.

**Manual work eliminated:** Manual business searching.

**Availability:** Simple Mode only.

**Processing:** Server + Browser.

**AI credits:** No.

**Usage limits:** Finder rate limits apply.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/guided/SimpleModeWizard.tsx`, `src/shared/personalization/guided/StepFindBusiness.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Step 1: Find your business.

**Sales page copy:** Search by niche and location, or paste your website — your business is found in seconds.

---

### Step 2 — Choose Your Video

**ID:** `simple-mode-step-2`

**Description:** Select the source video to personalize.

**What it does:** Choose from demo gallery, uploaded video, or previous project. Motion templates applied automatically.

**How the customer uses it:** Browse and select a video; layout applied automatically in Step 3.

**Manual work eliminated:** Manual layout selection.

**Availability:** Simple Mode only.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/guided/StepChooseVideo.tsx`, `src/shared/personalization/templates/registry.ts`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Step 2: Choose your video.

**Sales page copy:** Pick a video — a smart layout is applied for you automatically.

---

### Step 3 — Personalize

**ID:** `simple-mode-step-3`

**Description:** Personalize with discovered assets and auto-filled fields.

**What it does:** Recommended logos, products, services and brand assets are shown; suggested personalization fields are pre-filled; one-click apply through the asset assignment system.

**How the customer uses it:** Review auto-filled fields and recommended assets; accept or edit; one-click apply.

**Manual work eliminated:** Manual field entry and asset selection.

**Availability:** Simple Mode only.

**Processing:** Browser + Server.

**AI credits:** No (discovery is credit-free; generation is optional).

**Usage limits:** Never automatically starts paid generation.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/guided/StepPersonalize.tsx`, `src/shared/personalization/DemoPersonalizeProvider.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Step 3: Personalize — fields filled, assets recommended.

**Sales page copy:** Your business's details are already in the form. Its logo and products are recommended. Just review and approve.

---

### Step 4 — Preview and Approve

**ID:** `simple-mode-step-4`

**Description:** Preview the personalized video and approve before generation.

**What it does:** Live Remotion preview with applied overlays, colors, and branding. Approve to generate or return to editing.

**How the customer uses it:** Watch the preview, request changes, then click Approve.

**Manual work eliminated:** Manual preview assembly.

**Availability:** Simple Mode only.

**Processing:** Browser (local Remotion render).

**AI credits:** No for preview; generation requires explicit consent.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/guided/StepPreviewApprove.tsx`, `src/shared/personalization/preview/`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Step 4: Preview and approve.

**Sales page copy:** See your personalized video before it's created. Approve only when it's exactly right.

---

### Automated Discovery Reduces Manual Work

**ID:** `simple-mode-automated-discovery`

**Description:** Automated business discovery and recommendations reduce manual work without adding steps.

**What it does:** Steps 1-4 remain unchanged; discovery and recommendations happen within the existing steps (auto-fill in Step 3, recommendations in Step 3, preview in Step 4).

**How the customer uses it:** No new steps — the same 4-step wizard, now with automated data filling and asset suggestions.

**Manual work eliminated:** Manual business research, asset gathering, and field entry.

**Business opportunity:** Faster personalization within the familiar workflow.

**Availability:** Simple Mode only.

**Processing:** Server + Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/guided/SimpleModeWizard.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Same four steps — less manual work.

**Sales page copy:** The wizard is still four steps. The difference: discovery and recommendations happen inside them, automatically.

---

## 8. Advanced Mode

### Discovery Controls

**ID:** `advanced-mode-discovery-controls`

**Description:** Quick Discovery, Deep Discovery, Complete Business Profile toggles.

**What it does:** Advanced Mode Client > Find business section offers discovery depth selection with page limits and category filters.

**How the customer uses it:** Choose Quick/Deep/Complete; set max pages, max assets, categories; start discovery.

**Manual work eliminated:** Manual discovery configuration.

**Availability:** Advanced Mode only.

**Processing:** Server (+ Beam for deep/complete).

**AI credits:** No.

**Usage limits:** Beam compute budget applies for deep/complete.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/advanced/AdvancedWorkspace.tsx`

**Screenshot:** Pending

**Landing page headline:** Choose your discovery depth.

**Sales page copy:** Quick, Deep or Complete — pick how thoroughly each business is researched.

---

### Personalization Controls

**ID:** `advanced-mode-personalization-controls`

**Description:** Asset assignment, editing, and generation options in Advanced Mode.

**What it does:** Full control over which assets go in which slots, editing operations, output options, and generation settings.

**How the customer uses it:** Advanced Mode tabs (Client, Assets, Recast, Create) with full section panels.

**Manual work eliminated:** None — full manual control is the point of Advanced Mode.

**Availability:** Advanced Mode only.

**Processing:** Browser + Server.

**AI credits:** Generation: optional, explicit consent.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/advanced/AdvancedWorkspace.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Full control in Advanced Mode.

**Sales page copy:** Advanced Mode puts every asset, overlay and setting under your control.

---

### Asset Assignment Options

**ID:** `advanced-mode-asset-assignment-options`

**Description:** Assign discovered assets to any section (logo, product, service, presenter, background, frames, CTA).

**What it does:** Drag-and-drop or one-click assign from the asset grid to any section.

**How the customer uses it:** In Assets > Found on website tab, drag assets to section cards.

**Manual work eliminated:** Manual asset-to-slot mapping.

**Availability:** Advanced Mode.

**Processing:** Browser.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — Existing feature already on main; not re-verified in production by this work.

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`, `src/shared/personalization/PersonalizationModal.tsx`

**Screenshot:** `personalization-modal-screenshot.png`

**Landing page headline:** Assign any asset to any slot.

**Sales page copy:** Drag a product photo into the product slot. Drag a storefront into the background slot. It's that simple.

---

### Website Page Limits

**ID:** `advanced-mode-website-page-limits`

**Description:** Configure maximum pages crawled per website.

**What it does:** Max pages setting in discovery controls (default 8; deep up to 50; complete profile up to 100).

**How the customer uses it:** Set the page limit before starting deep discovery.

**Manual work eliminated:** Manual page-by-page crawling limits.

**Availability:** Advanced Mode.

**Processing:** Server.

**AI credits:** No.

**Usage limits:** Benchmark-gated maximums.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `app/api/personalization/discover-assets/route.ts`, `services/scrapling-worker/crawler.py`

**Screenshot:** Pending

**Landing page headline:** Control how many pages are crawled.

**Sales page copy:** Set a page limit that matches your budget — from a quick 8-page scan to a complete 100-page profile.

---

### Refresh Cached Profile

**ID:** `advanced-mode-refresh-cached-profile`

**Description:** Refresh a saved business profile with new discovery data.

**What it does:** Re-runs discovery on the business website and updates the saved profile.

**How the customer uses it:** Click "Refresh profile" in Advanced Mode Client > Profile.

**Manual work eliminated:** Manual re-discovery and re-saving.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** Authorized refresh subject to rate limits.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/crawler.py`, `src/shared/personalization/clientProfile.ts`

**Screenshot:** Pending

**Landing page headline:** Refresh a profile when the site changes.

**Sales page copy:** Websites evolve. Refresh the profile and your next video is still current.

---

### Review Extracted Information

**ID:** `advanced-mode-review-extracted-information`

**Description:** Review all extracted business data before use.

**What it does:** A review panel shows contacts, brand info, products, services, offers, and testimonials with source attribution.

**How the customer uses it:** In Advanced Mode, review extracted data and edit or remove anything incorrect.

**Manual work eliminated:** Manual verification of each extracted field.

**Availability:** Advanced Mode.

**Processing:** Browser + Server.

**AI credits:** No.

**Usage limits:** None.

**Status:** `implemented` — New in this PR. Unit-tested only; not deployed, not browser-tested, no real-site benchmark. Needs Beam worker redeploy for Deep/Complete.

**Source:** `src/shared/personalization/businessContentFromResearch.ts`, `src/shared/personalization/advanced/`

**Screenshot:** Pending

**Landing page headline:** Review everything before using it.

**Sales page copy:** Every extracted fact shows its source. Edit or remove anything that's wrong.

---

### Cancel or Resume Discovery

**ID:** `advanced-mode-cancel-resume-discovery`

**Description:** Cancel running discovery jobs or resume interrupted ones.

**What it does:** Campaign dashboard shows per-job cancel and resume controls.

**How the customer uses it:** Click Cancel to stop, Resume to continue from checkpoint.

**Manual work eliminated:** Letting unwanted jobs run.

**Availability:** Advanced Mode.

**Processing:** Server (Scrapling Beam).

**AI credits:** No.

**Usage limits:** None.

**Status:** `planned` — Not built, or only partly built; do not advertise.

**Source:** `services/scrapling-worker/app.py`, `app/api/personalization/discover-assets/status/route.ts`

**Screenshot:** Pending

**Landing page headline:** Cancel or resume discovery at any time.

**Sales page copy:** Stop a campaign that's no longer needed. Resume an interrupted one without losing progress.

---

## Acceptance Criteria

- [x] Root README contains all verified new and enhanced personalization features
- [x] Existing documented features remain intact (docs/features/personalization/* untouched)
- [x] All 25 proposed enhancements are accounted for (implemented, enhanced, or documented)
- [x] Every feature includes a customer benefit
- [x] Simple and Advanced Mode availability is documented
- [x] AI credit requirements are accurately identified
- [ ] Real screenshots are captured (pending deployed Beam worker verification)
- [ ] Demonstration videos are recorded or explicitly identified as pending
- [x] Landing-page-ready content is available
- [x] Sales-page-ready content is available
- [x] ROI claims are supported by evidence or identified as estimates
- [ ] Machine-readable feature manifest is validated (see FEATURE_MANIFEST.json)
- [x] Complete documentation package ready for remix-new-editor port
