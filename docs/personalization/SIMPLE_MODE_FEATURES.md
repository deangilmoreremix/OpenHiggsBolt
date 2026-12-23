# SmartVideo GO AI — Simple Mode Features

Simple Mode is the default, customer-facing presentation of the personalization modal: a four-step wizard over the same provider state the full Advanced Editing view uses.

## The Four Steps (unchanged)

### Step 1 — Find your business

**Features:**
- Business search by niche and location
- Find My Brand (paste a website URL)
- Saved business profile selection
- Immediate quick results when available
- Optional deeper discovery when authorized and useful
- Meaningful progress and partial results during extended search
- Cancel an extended search at any time
- Ownership badges on results (independent, multi-location, franchise, national)

**Manual work eliminated:** Manual business searching through directories and Google Maps.

**AI credits:** None.

**Availability:** Simple Mode only.

---

### Step 2 — Your video

**Features:**
- Choose from demo gallery, uploaded video, or previous project
- Motion templates applied automatically
- No layout selection required (compatible layout applied automatically)

**Manual work eliminated:** Manual layout selection.

**AI credits:** None.

**Availability:** Simple Mode only.

---

### Step 3 — Personalize

**Features:**
- Recommended logos, products, services and brand assets displayed
- Suggested personalization fields pre-filled from discovery ("from website" badges)
- One-click application through the existing asset assignment system
- User editing and review preserved
- Never automatically starts paid generation
- Brand color swatches from website research
- Contact information pre-filled (phone, email, address)
- Business offer and headline suggestions
- CTA suggestions from discovered booking/contact links
- Personalized voiceover variables (business name, location, offer, phone)

**Manual work eliminated:** Manual field entry, asset selection, headline writing, CTA writing.

**AI credits:** None for discovery and field population. Voiceover uses local Kokoro model (no server credits) after user consent. Optional AI image editing uses the customer's own API keys with explicit consent.

**Availability:** Simple Mode only.

---

### Step 4 — Preview and approve

**Features:**
- Live Remotion preview with applied overlays, colors, and branding
- Before/after comparison
- Approve to generate or return to editing
- Approval state tracked (stale if changes made after approval)

**Manual work eliminated:** Manual preview assembly.

**AI credits:** None for preview (local Remotion render). Generation requires explicit consent.

**Availability:** Simple Mode only.

---

## Automated Discovery Within Simple Mode

**How automated discovery reduces manual work without adding steps:**

- **Step 1:** Quick results show immediately. Deeper discovery is offered when useful — within the same step, not as a new step.
- **Step 3:** Fields are pre-filled from discovery data. Recommended assets (logo, products, photos) are shown with one-click apply.
- **Step 4:** The preview reflects all personalization automatically.

The customer experience remains four steps. The difference is that steps 1-3 are populated with discovered data instead of being blank.

**Manual work eliminated:** Manual business research, asset gathering, and field entry — all within the existing four steps.

**AI credits:** None.

**Availability:** Simple Mode only.

**Source:** `src/shared/personalization/guided/SimpleModeWizard.tsx`

---

## What Simple Mode Does NOT Do

- Does not add a fifth step
- Does not automatically start paid generation
- Does not replace Advanced Mode (both share state)
- Does not require a separate login or domain
- Does not expose infrastructure terms (Scrapling, Beam, Python) to the customer
