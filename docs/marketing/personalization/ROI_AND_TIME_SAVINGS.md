> **DRAFT: do not publish.** Features below are not production verified. See `FEATURE_MANIFEST.json` (`status`, `statusNote`) and `docs/personalization/IMPLEMENTATION_STATUS.md`. Only `implemented` features exist in code, and none has been browser-tested or run on a live Beam worker.

# SmartVideo GO AI — Personalization ROI and Time Savings

**Important:** All metrics below are either verified through measurement or clearly identified as illustrative estimates. No customer results, revenue statistics, or time savings are invented.

---

## Verified Metrics (from Phase 14 benchmarking)

**Status:** Benchmarking in progress. Real website benchmark results will be documented here once Phase 14 benchmarking of 100 real websites is complete.

### To be documented after Phase 14:

| Metric | Verified Value | Source | Status |
|--------|---------------|--------|--------|
| Average relevant assets discovered per website | TBD | Phase 14 benchmark | Pending |
| Additional useful assets vs. previous engine | TBD | Phase 14 benchmark | Pending |
| Website discovery success rate | TBD | Phase 14 benchmark | Pending |
| Average discovery duration | TBD | Phase 14 benchmark | Pending |
| Cache reuse hit rate | TBD | Phase 14 benchmark | Pending |
| Manual steps eliminated | TBD | Phase 14 benchmark | Pending |
| Measured preparation time savings | TBD | Phase 14 benchmark | Pending |
| Processing cost per business | TBD | Phase 14 benchmark | Pending |
| Processing cost per 100 businesses | TBD | Phase 14 benchmark | Pending |
| Processing cost per 1,000 businesses | TBD | Phase 14 benchmark | Pending |

---

## Credit-Free Discovery (Verified Architecture Fact)

**Verified:** Website discovery (quick and deep) does not consume AI generation credits. This is an architectural fact of the implementation — discovery runs through HTTP fetching and DOM parsing, not generative AI models.

| Activity | AI Credits Required | Basis |
|----------|-------------------|-------|
| Business discovery by niche/location | No | OpenStreetMap/Nominatim queries |
| Website crawling and asset extraction | No | Scrapling CoreEngine (static HTTP) |
| JS-rendered site discovery | No | Playwright browser automation (no generative AI) |
| Contact enrichment (email, phone, address) | No | DOM parsing and regex extraction |
| Brand color/typography extraction | No | CSS and meta tag parsing |
| Asset categorization (heuristic) | No | Deterministic URL/alt-text matching |
| Asset categorization (GO Vision) | Optional | Only when OpenAI vision explicitly enabled |
| Image editing (crop, adjust, background removal) | No | Local bg0 model and browser canvas |
| Local voiceover (Kokoro) | No | On-device model, downloaded after user consent |
| Video/image generation (MuAPI) | Yes (your own keys) | Optional, explicit per-video consent |

---

## Illustrative Estimates (NOT Verified)

The following are illustrative examples only. They are NOT verified measurements and should not be presented as guaranteed results.

### Example: Time saved per business (illustrative)

| Task | Manual (estimate) | With SmartVideo GO AI (estimate) | Savings (estimate) |
|------|------------------|----------------------------------|-------------------|
| Find business website | 5 min | <1 min | ~4 min |
| Discover logo and photos | 15 min | <1 min | ~14 min |
| Extract contact info | 10 min | <1 min | ~9 min |
| Prepare assets for video | 20 min | 2 min | ~18 min |
| **Total per business** | **~50 min** | **~4 min** | **~46 min (~92%)** |

**Status:** Illustrative estimate only. Not verified through measurement. Actual time saved varies by website, user skill, and prior process.

### Example: Videos per hour (illustrative)

| Scenario | Manual (estimate) | With SmartVideo GO AI (estimate) |
|----------|------------------|----------------------------------|
| Single personalized video | ~60 min | ~10 min |
| Batch of 10 videos | ~600 min | ~60 min (discovery + review) |

**Status:** Illustrative estimate only. Not verified through measurement.

---

## Cost Structure

**Discovery:** Credit-free. No AI generation credits consumed.

**Generation:** Optional. Uses the customer's own MuAPI API keys. Pricing depends on the model chosen.

**Beam Cloud compute (for deep discovery):** Subject to Beam pricing. Admin pilot budget of $10 incremental compute (subject to owner approval). Treated as estimates, not actual billing.

**Browser tools (image editing, background removal, local voiceover):** No server cost. Local models downloaded after user consent.

---

## What We Do NOT Claim

- No guaranteed time savings percentages
- No guaranteed revenue or earnings
- No invented customer results or case studies
- No claim that all personalization or video generation is free
- No claim that Scrapling is categorically better without measured Phase 14 results

All unmeasured figures are labeled as illustrative estimates.
