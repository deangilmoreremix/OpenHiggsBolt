> **DRAFT: do not publish.** Features below are not production verified. See `FEATURE_MANIFEST.json` (`status`, `statusNote`) and `docs/personalization/IMPLEMENTATION_STATUS.md`. Only `implemented` features exist in code, and none has been browser-tested or run on a live Beam worker.

# SmartVideo GO AI — Personalization Landing Page Content

Customer-facing landing page sections for the personalization system.
Infrastructure terms (Scrapling, Beam, Python, route names) do NOT appear in primary customer copy.

---

## 1. Intelligent Business Finder

**Headline:** Find any local business by niche and location — in seconds.

**Description:** Search by niche (plumber, restaurant, dentist, etc.) and location to discover local businesses. Each result shows ownership type (independent, franchise, chain), contactability score, and video opportunity rating. Save searches for reuse.

**Feature cards:**
- Business discovery by niche and location
- Independent business identification
- Website discovery and verification
- Contact, email and phone enrichment
- Social media profile discovery
- Multi-location business identification
- Business hours discovery
- Bulk business selection
- Saved business searches
- Deep business research
- Persistent business profiles
- Cached business information

**Screenshot:** `personalization-modal-screenshot.png` — Step 1 finder interface

**Demonstration video:** Pending (requires deployed Beam worker verification)

**Business use case:** A marketing agency needs 20 plumbers in Austin for a personalized video campaign. Instead of searching Google Maps one by one, they search "plumber" + "Austin, TX" and get a ranked list of 30 independents with contact scores in under 30 seconds.

**Measurable benefit:** Finder returns default 30 results per search; radius 5–50 miles. Discovery is credit-free.

---

## 2. Advanced Website Asset Discovery

**Headline:** See a business's assets in seconds. Go deeper with one click.

**Description:** Quick discovery pulls a business's logo, photos and brand images from their website in under 30 seconds. Deep discovery crawls more pages, finds more images, and extracts richer business information — products, services, offers, testimonials and more.

**Feature cards:**
- Quick website discovery
- Deep website discovery
- Complete business profile discovery
- Multi-page website crawling
- JavaScript-rendered website discovery
- Sitemap discovery
- Product image discovery
- Service image discovery
- Company logo discovery
- Alternative logo discovery
- Team and spokesperson image discovery
- Storefront image discovery
- Interior and exterior imagery
- Website gallery discovery
- Website video discovery
- Product catalog discovery
- Context-aware asset categorization
- Duplicate asset detection
- Asset quality ranking
- Source-aware recommendations
- Incremental discovery results

**Screenshot:** `personalization-modal-screenshot.png` — Discovered asset grid

**Demonstration video:** Pending

**Business use case:** A roofing company's website has 12 pages. Quick discovery finds 8 images on the homepage. Deep discovery crawls all 12 pages and finds 47 assets — including crew photos, before/after roofs, and the company logo in multiple formats.

**Measurable benefit:** Deep discovery crawls up to 3× more pages than quick discovery. Cache hits return results instantly with zero compute cost.

---

## 3. Automatic Brand Intelligence

**Headline:** A brand profile builds itself from the website.

**Description:** One crawl extracts brand colors, typography, logo variations, messaging, slogans, headlines, selling points, offers, testimonials, and differentiators. The result is a reusable brand profile attached to the client.

**Feature cards:**
- Automatic brand profile creation
- Brand color extraction
- Brand typography extraction
- Brand logo variations
- Brand personality analysis
- Tone-of-voice analysis
- Brand messaging discovery
- Company slogan discovery
- Business headline discovery
- Product and service selling points
- Published offers and promotions
- Published product pricing
- Customer testimonial discovery
- Business differentiator discovery
- Booking and reservation link discovery
- Business CTA discovery
- Reusable brand profiles
- Brand profile refresh

**Screenshot:** `personalization-modal-screenshot.png` — Brand colors and profile

**Demonstration video:** Pending

**Business use case:** A boutique fitness studio's website is researched once. The brand profile saves their colors (emerald green, cream), logo, class schedule, and "First class free" offer. Every future video for that studio uses the same brand kit automatically.

**Measurable benefit:** 7-day public cache means repeat discovery is free and instant.

---

## 4. One Video, Multiple Personalized Versions

**Headline:** One video. Many personalized versions.

**Description:** Film one source video once, then create personalized versions for dozens of businesses. Each version uses that business's own logo, colors, products, contact details, and messaging.

**Feature cards:**
- One source video personalized for multiple businesses
- Product and service personalization
- Location-based personalization
- Business offer personalization
- Personalized voiceover variables
- Personalized opening scenes
- Personalized closing scenes
- Personalized intros and outros
- Personalized landing-page content mapping

**Screenshot:** `personalization-modal-screenshot.png` — Before/after preview

**Demonstration video:** Pending

**Business use case:** A marketing consultant films one intro video about local SEO. She then personalizes it for 15 different businesses — each version shows that business's logo, name, phone number, and specific offer.

**Measurable benefit:** One source video = dozens of personalized versions. Discovery is credit-free; generation is optional and explicit.

---

## 5. Intelligent Asset-to-Video Matching

**Headline:** Assets matched to scenes automatically.

**Description:** The system recommends which discovered logo, product photo, service image, or background belongs in each video slot. One-click apply through the existing asset assignment system. You review and approve every change.

**Feature cards:**
- Automatic asset-to-scene recommendations
- Automatic logo matching
- Product replacement recommendations
- Service replacement recommendations
- Background replacement recommendations
- Authorized spokesperson replacement recommendations
- Business-specific headline suggestions
- Business-specific CTA suggestions
- Brand color personalization
- Business contact information personalization
- Business offer personalization
- Product and service personalization
- Location-based personalization
- Personalized voiceover variables
- Personalized opening scenes
- Personalized closing scenes
- Personalized intros and outros
- Personalized landing-page content mapping
- Automatic personalization field population
- Manual editing and approval

**Screenshot:** `personalization-modal-screenshot.png` — Asset recommendations

**Demonstration video:** Pending

**Business use case:** A dentist's website is discovered. The system recommends the office logo for the logo slot, a teeth-whitening photo for the product slot, and the office exterior for the background. The dentist approves all three with one click each.

**Measurable benefit:** Deterministic, credit-free matching — no AI generation credits used for recommendations.

---

## 6. Automated Business Research

**Headline:** Deep research on any business website — one click.

**Description:** Crawl a business website deeply and extract structured data: contact info, brand colors, page text, social profiles, products, services, offers, testimonials, and hours. Falls back to browser rendering for JavaScript-only sites.

**Feature cards:**
- Deep business research
- Multi-page website crawling
- JavaScript-rendered website discovery
- Sitemap discovery
- Published offers and promotions
- Customer testimonial discovery
- Business differentiator discovery
- Booking and reservation link discovery
- Business CTA discovery
- Published product pricing
- Business hours discovery

**Screenshot:** `personalization-modal-screenshot.png` — Research results panel

**Demonstration video:** Pending

**Business use case:** A restaurant's website has a menu page and a reservations page. Deep research extracts the menu items, prices, and the OpenTable booking link — all ready to use in a personalized video promoting the restaurant.

**Measurable benefit:** Up to 100 pages crawled for complete profiles; 7-day cache TTL.

---

## 7. Personalized Marketing Campaigns

**Headline:** One campaign, dozens of businesses. Personalize at scale.

**Description:** Select multiple businesses from the finder, run batch discovery and research, review each business's assets and fields, then choose which ones get videos. Discovery and generation stay separate — you control spending.

**Feature cards:**
- Multi-business discovery campaigns
- Batch business research
- Batch website asset discovery
- Bulk business profile creation
- Configurable campaign sizes
- Per-business processing progress
- Incremental campaign results
- Campaign cancellation
- Checkpoint recovery
- Resume interrupted discovery
- Retry failed businesses
- Cached business profile reuse
- Duplicate discovery prevention
- Bulk personalization preparation
- Individual business review before generation
- One source video personalized for multiple businesses

**Screenshot:** `personalization-modal-screenshot.png` — Campaign dashboard

**Demonstration video:** Pending

**Business use case:** An agency selects 50 local dentists from the finder. Batch discovery runs overnight. Each dentist gets a saved profile with their logo, office photo, and phone number. The agency reviews 10 and generates videos for those — paying only for 10 videos.

**Measurable benefit:** Campaign targets of 30, 100, 250, 500 (benchmark-gated). Per-business progress tracked independently.

---

## 8. Simple and Advanced Editing

**Headline:** Same four steps — less manual work. Or full control in Advanced Mode.

**Description:** Simple Mode is a four-step wizard: Find your business → Choose your video → Personalize → Preview and approve. Discovery and recommendations happen inside the existing steps. Advanced Mode adds discovery depth controls, asset category filters, page limits, profile refresh, and full section-level editing.

**Feature cards:**
- Simple Mode (4 steps)
- Advanced Mode discovery controls
- Asset assignment options
- Website page limits
- Refresh cached profile
- Review extracted information
- Cancel or resume discovery
- GO Vision analysis
- Browser-based image editing
- Background removal
- Transparent logo preparation
- Video-ready asset preparation
- Drag-and-drop asset assignment
- Asset rejection and restoration
- Batch asset preparation
- Manual image uploads

**Screenshot:** `personalization-modal-screenshot.png` — Simple Mode wizard and Advanced Mode workspace

**Demonstration video:** Pending

**Business use case:** A freelancer uses Simple Mode to personalize a video for a client in 10 minutes. An agency uses Advanced Mode to fine-tune every asset and overlay before generating.

**Measurable benefit:** Simple Mode preserves the exact 4-step workflow — no new steps added.

---

## 9. Bulk Personalization

**Headline:** Prepare many, generate what you choose.

**Description:** Bulk discovery prepares assets for an entire list of businesses. You review each business's personalization before any video is generated. Discovery does not consume AI generation credits; generation is optional and explicitly approved per video.

**Feature cards:**
- Multi-business discovery campaigns
- Batch business research
- Batch website asset discovery
- Bulk business profile creation
- Configurable campaign sizes
- Per-business processing progress
- Incremental campaign results
- Campaign cancellation
- Checkpoint recovery
- Resume interrupted discovery
- Retry failed businesses
- Cached business profile reuse
- Duplicate discovery prevention
- Bulk personalization preparation
- Individual business review before generation
- One source video personalized for multiple businesses

**Screenshot:** `personalization-modal-screenshot.png` — Bulk campaign view

**Demonstration video:** Pending

**Business use case:** A SaaS company prepares 100 localized videos for their customers. Bulk discovery runs once, assets are collected, and each customer's video is reviewed before generation — ensuring quality and controlling costs.

**Measurable benefit:** Discovery is credit-free. Generation requires explicit per-video approval.

---

## 10. Credit-Free Discovery and Existing Browser Tools

**Headline:** Discovery is free. You pay only when you choose to generate.

**Description:** Website discovery (quick and deep) does not consume AI generation credits. All browser tools — image editing, background removal, transparent logo preparation, local voiceover — run without server costs. AI generation (video/image through MuAPI) requires your own API keys and explicit consent.

**Feature cards:**
- Credit-free website discovery
- Browser-based image editing
- Background removal (on-device)
- Transparent logo preparation
- Local voiceover variables (Kokoro, on-device)
- Manual editing and approval
- No automatic paid generation

**Screenshot:** `personalization-modal-screenshot.png` — Credit-free indicators

**Demonstration video:** Pending

**Business use case:** A small business owner discovers 20 businesses, edits their logos, removes backgrounds, and records personalized voiceovers — all without spending a single AI credit. They only pay when they choose to generate a video.

**Measurable benefit:** Discovery and browser tools are credit-free. Generation is opt-in with the customer's own API keys.

---

## 11. Before-and-After Demonstrations

**Headline:** See the difference personalization makes.

**Description:** Before-and-after reels show a generic video next to the same video personalized for a specific business — with their logo, colors, products, phone number, and messaging.

**Screenshot:** `before-screenshot-desktop-1920.png` (generic) and `after-screenshot-desktop-1920.png` (personalized)

**Demonstration video:** Pending

**Business use case:** A generic roofing video vs. the same video personalized for "Austin Roofing Co." with their logo, truck photo, phone number, and "Free estimate" offer.

**Measurable benefit:** Real customer examples (not invented statistics).

---
