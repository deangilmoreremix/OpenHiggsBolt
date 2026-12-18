# SmartVideo GO AI — Advanced Mode Features

Advanced Mode is the power-user view of the personalization modal. It adds discovery controls, personalization controls, asset assignment options, editing capabilities, and generation options on top of the existing Simple Mode workflow.

## Advanced Mode Tabs

### Client Tab

**Sections:**
- **Find business:** Search by niche/location, Find My Brand, saved profiles
- **Profile:** Client profile form (name, business, industry, location, product/service, offer, CTA, phone, website, email, social links)

**Discovery controls:**
- Quick Discovery (existing TypeScript engine — default)
- Deep Discovery (Scrapling on Beam Cloud — more pages, richer data)
- Complete Business Profile (coordinated crawl: brand + enrichment + assets)
- Asset category filters (logo, product, service, team, storefront, office, brand, person, etc.)
- Website page limits (max pages crawled)
- Refresh cached profile (authorized, rate-limited)
- Review extracted information (with source attribution)
- Cancel or resume discovery

**Manual work eliminated:** Manual discovery configuration and business research.

**AI credits:** None for discovery.

**Availability:** Advanced Mode only.

**Source:** `src/shared/personalization/advanced/AdvancedWorkspace.tsx`

---

### Assets Tab

**Sections:**
- **Your assets:** Uploaded identities, logos, products, brand references, frames, audio
- **Found on website:** Discovered assets from the business website (categorized, ranked, with source context)
- **Business content:** Pre-filled personalization fields from research/enrichment

**Asset features:**
- Search and filtering
- Selection (toggle individual assets)
- Recommendations (auto-selected based on score)
- Asset rejection and restoration
- Category changes
- Image editing (Edit with AI)
- Background removal (on-device bg0)
- Video-ready preparation
- Drag and drop into section slots
- Asset import to library
- Pagination
- Source information and discovery context per asset

**Manual work eliminated:** Manual asset sorting, downloading, categorizing, and assignment.

**AI credits:** None for discovery and categorization. Optional AI editing uses customer's own keys.

**Availability:** Advanced Mode.

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`

---

### Recast Tab

**Sections:**
- **Full Body Recast:** Put a person in a video (existing feature)

**Preserved:** All existing recast functionality unchanged.

**Availability:** Advanced Mode.

**Source:** `src/shared/personalization/recast/`

---

### Create Tab

**Sections:**
- **Overlays:** On-video layers, text overlays, captions
- **Prompt:** Personalized prompt editing
- **Output & engine:** Output type, generation options, engine selection

**Generation options:**
- Output type: prompt, image, video, everything
- Video modes: face_only, full_body, recreate, complete
- Image modes: keep_design, replace_face, replace_person, recreate, complete
- Model selection
- Resolution, quality, duration
- Consent required before generation

**Manual work eliminated:** None — full manual control is the point of Advanced Mode.

**AI credits:** Generation requires customer's own API keys and explicit consent. Discovery and preview are credit-free.

**Availability:** Advanced Mode.

**Source:** `src/shared/personalization/advanced/AdvancedWorkspace.tsx`

---

## Discovery Modes in Advanced Mode

### Quick Discovery
- Uses the existing TypeScript and Netlify engine
- Default behavior (unchanged)
- ~8 pages, ~60 assets, under 30 seconds

### Deep Discovery
- Uses native Scrapling on Beam Cloud
- Up to 3× more pages than quick discovery
- Handles JS-rendered sites
- Extracts richer business information
- Subject to Beam compute budget

### Complete Business Profile
- Coordinated crawl (brand + enrichment + assets in one pass)
- Up to 100 pages
- Complete reusable profile
- Subject to Beam compute budget

---

## Asset-to-Video Matching in Advanced Mode

**Deterministic, credit-free recommendations first.** Match assets using:
- Asset category
- Product or service name
- Surrounding website content
- Image dimensions
- Aspect ratio
- Transparency
- Existing scene role
- Brand relevance
- Source page relevance
- Existing recommendation scores

**Supported roles:**
- Logo
- Product
- Service
- Presenter
- Brand reference
- Background
- First frame
- Last frame
- Intro
- Outro
- CTA graphic
- Headline
- Captions and text overlays

**User approval required:** Users must approve proposed replacements. Rights and authorization required before using a person's likeness, third-party media, testimonials, or branding.

**Availability:** Advanced Mode.

**AI credits:** None (deterministic matching).

**Source:** `src/shared/personalization/DiscoveredAssetGrid.tsx`, `src/shared/personalization/DemoPersonalizeProvider.tsx`

---

## What Advanced Mode Preserves

- All existing Simple Mode features (shared state)
- Search and filtering
- Selection
- Recommendations
- Asset rejection and restoration
- Category changes
- Image editing
- Background removal
- Video-ready preparation
- Drag and drop
- Asset import
- Pagination
- Existing preview integration

**No duplicate modal:** Advanced Mode uses the same `PersonalizationModal` component as Simple Mode. Switching modes preserves results.

**Source:** `src/shared/personalization/PersonalizationModal.tsx`, `src/shared/personalization/advanced/AdvancedWorkspace.tsx`
