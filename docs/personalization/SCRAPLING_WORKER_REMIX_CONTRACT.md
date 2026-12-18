# Scrapling worker: contract for `remix-new-editor`'s copy (Task 03A-2)

The Video Pages editor in this repository (OpenHiggsBolt) and `remix-new-editor` both talk to the same Beam-hosted Scrapling worker. The worker source lives in
`services/scrapling-worker` here. This note lists what the copy in `remix-new-editor` must contain, so one deployed worker serves both clients.

Status: **built and tested here against recorded fixtures. Not verified against the live worker.** The owner deploys the shared worker; live verification is an external blocker (see the end).

## 1. What changed in the contract (all additive and backward compatible)

Every new field is optional with a null or empty default. An older worker that sends none of them, and a newer worker that sends extra unknown fields, are both accepted by the client
(`workerProfile.js`, `businessProfile.js normalizeDiscovery`) and by the Pydantic models.

| Model (`schemas.py`) | New fields | Notes |
| --- | --- | --- |
| `Offer` | `description`, `discount_percent` (float), `discount_amount` (str), `availability`, `image_url`, `url` | Published words only. `availability` is passed as published ("LimitedAvailability"), never turned into scarcity text. `method` may now also be `tracked-element`. `valid_from`, `valid_until`, `price`, `price_currency` already existed and are now filled from Schema.org and page text. |
| `ContactPoint` | `location_id`, `location_name`, `contact_type` | `kind` may now also be `address` and `hours`; `method` may also be `json-ld`, `html-address`, `text`. Older readers ignore unknown kinds. |
| `BusinessProfile` | none new | `video_items`, `offers` and `contact_points` already exist on the model; this task completes what feeds `offers` and `contact_points`. |

## 2. Exact changes for the `remix-new-editor` copy

Copy these files from `services/scrapling-worker` (they are self-contained; no new Python dependency):

1. `schemas.py`: the `Offer` and `ContactPoint` additions in the table above.
2. `business_extractor.py` (functions, in this order of dependency):
   - dates and discounts: `_MONTHS`, `_DATE_RES`, `_iso`, `_dates_after`, `_published_dates` (only complete dates that carry a year; relative or ambiguous dates such as "ends Friday" are ignored), `_discount_parts`, `_availability_word`
   - offers: `_offer_row` (a plain Product price is not an offer; it needs promo words, or for Event/Service/standalone Offer a dated window), `_json_ld_offers` (replaces the old inline JSON-LD offer block), `_OFFER_BLOCK_SEL`, `_offer_context` (link and picture only from the offer's own element or an offer/promo/banner/card parent; no logo or icon pictures; never header, nav or body)
   - the page-text offer scan now also reads banner/promo/coupon/sale/offer class blocks with dates, discount parts and context
   - contacts: `_add_contact` (dedupe, ties a detail to a branch), `_ld_contacts`, `_CONTACT_NODE_KINDS`; the main loop passes `node_loc` to `_ld_contacts`; `<address>` blocks add address and tel contact points tied to the location; location dicts gain `email`
3. `tests/test_offers_contacts_v2.py` (15 tests) and the regenerated scenario fixtures `plumber-worker.json`, `tea-shop-worker.json` (run `python3 tests/scenario_sites.py`).
4. `PARITY_MANIFEST.json`: regenerate with the repo script (`node scripts/worker-parity.mjs --write`, then `--check`). If `remix-new-editor` has no such script, copy this repository's manifest only after copying the files byte for byte.

Client side in `remix-new-editor` (only if it has its own Video Pages client): the same field mapping as `src/lib/landingPages/enhance/workerProfile.js` (`offer.description`, `discount_percent`, `discount_amount`, `availability`, `image_url` to image, `url`; contact point `location_id`, `contact_type`).

Tests that must pass there: worker `pytest` (353 passed here: 338 existing + 15 new), `tests/test_worker_parity.py`, `tests/test_scenario_fixtures_current.py`.
Client compatibility tests here: `src/lib/landingPages/__tests__/offerContactTask03a.test.js` with the recorded fixtures `fixtures/beamWorkerComplete.json` (older shape: no contact points, no new offer fields) and `fixtures/workerNewShape.json` (new shape plus unknown extra fields).

## 3. Rules the extractor follows (verify after deploy)

- Prices, discounts, dates and availability are copied from what the page prints. Nothing is calculated, guessed or completed (no end date is ever added; no countdown or "only N left" is ever produced).
- Contact details are the prospect business's own. The client never lets them replace the sender's booking link, button links, form destination or the sender's phone and email (`profilePatch.js SENDER_OWNED_KEY`, `restoreSenderOwned`, tested).

## 4. Deploy step the owner must run

The worker is deployed by the owner (no deploy was run from this task):

```
beam deploy services/scrapling-worker/<entry>    # as in docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md
```

Use the exact command and app name from `SCRAPLING_BEAM_DEPLOYMENT.md`. After the deploy, run one discovery on a real site that publishes an offer with dates and a contact page, and check that `business_profile.offers[*].valid_until` and `contact_points` appear in the response.

## 5. External blocker

Live verification needs the deployed worker and a real website, both outside this task. Until the owner deploys, the worker output is verified only from recorded fixtures and local HTML samples (pytest) and from the stand-in worker used by the browser specs. Nothing here claims a live run.

## 6. Task 04: locations (VP-010) and testimonials (VP-011)

Additive only: every new field is optional and absent output is valid, so an older client keeps working and the client tolerates older worker output.

Files to copy byte for byte into `remix-new-editor`: `services/scrapling-worker/business_extractor.py`, `schemas.py`, `crawler.py`, `tests/test_locations_testimonials.py`, the regenerated scenario fixtures (`python3 tests/scenario_sites.py`), then regenerate the manifest (`node scripts/worker-parity.mjs --write`, then `--check`).

1. Locations (`business_profile.locations[*]`, still free-form dicts). New optional keys: `region`, `postal_code`, `country`, `street`, `email`, `page_url` (the branch page), `map_url` (a maps link the page published; nothing is built from the street address), `latitude`, `longitude` (Schema.org `geo`), `opening_hours` rows and `hours` text (`openingHoursSpecification` / `openingHours`, copied as published), `timezone` only when the page publishes one (never guessed from the address), `parent_name` (`branchOf` / `parentOrganization`).
   - Sources: a business node's `location` Place children (not Event nodes), `department`, `branchOf`; `<address>` blocks (the name is the heading inside the block or just before it); locations merged by a normalised address key (`_addr_key`) so the same branch found twice is one record. A Place node never replaces the business name, address, phone or email (`branch_only`).
   - New helpers: `_ADDR_WORDS`, `_addr_key`, `_address_parts`, `_node_geo`, `_node_map`, `_hours_rows`, `_merge_location`, `_location_record`.
   - Crawler priority paths added: `/branches`, `/stores`, `/store-locator`, `/find-us`, `/our-locations`, `/testimonials`, `/reviews`, `/customer-stories`.
2. Testimonials (`business_profile.testimonials[*]`, pydantic `Testimonial`). New optional keys: `author_role`, `author_company`, `author_image`, `best_rating`, `published_by` (`site` or `third_party`), `source_name`, `platform` (google, yelp, trustpilot, facebook, tripadvisor, bbb, g2, capterra, amazon, yotpo, reviewsio). Existing `text`, `author`, `rating`, `date`, `source_url` are unchanged.
   - Sources: Schema.org `Review` / `AggregateRating` / `Testimonial` (author `jobTitle`, `worksFor`, `image`, `bestRating`, `publisher`), blockquote and review blocks, and "what customers say" sections (`_in_testimonial_section`). Quotes are copied verbatim; an author is split into name and role/company only on " at " or " @ " (`_split_attribution`); nothing is invented.
   - `_review_platform` reads the platform from the review URL or publisher; the client then asks for the platform's and the reviewer's permission.
3. `tests/test_locations_testimonials.py` (8 tests). Worker pytest: 361 passed here.

Client mapping (only if `remix-new-editor` has its own Video Pages client): the same field mapping as `src/lib/landingPages/enhance/workerProfile.js` (`postal_code`, `page_url`, `map_url`, `hours`, `latitude`/`longitude` to `geo`; testimonial `author_role`, `author_company`, `author_image`, `best_rating`, `published_by`, `source_name`, `platform`). Client tests: `src/lib/landingPages/__tests__/locationsTestimonials.test.js` (includes an old-shape worker payload).

Rules: hours are copied as published; "open now" is never computed by the worker; a rating is copied as published and never averaged or combined; a review from a platform is flagged, never treated as owned.

Deploy: not run from this task. The same owner deploy step as section 4 applies; after it, check one real site with a store-locator page and one with Review markup. Verification here is recorded fixtures and local HTML (pytest) only.

## Task 08 worker change (logo candidates, VP-023 / VP-024)

Backward compatible; no schema field was added. Not deployed from this task (same owner deploy step as above).

1. `crawler.py` `_extract_assets` now also reads `<link rel="icon" | "shortcut icon" | "mask-icon">` (context `site-icon`, the `sizes="WxH"` hint kept as width / height when plain numbers) and `<link rel="apple-touch-icon">` (context `apple-touch-icon`). They are always category `logo` and skip the favicon junk filter; an address that still looks like a tracking pixel (`pixel`, `beacon`, `tracking`, `spacer`, `1x1`) is still dropped.
2. An `<img>` that looks like the site's logo (class, id, alt or address says logo / wordmark / brandmark / navbar-brand) and sits inside a header, nav or footer gets context `header-logo` or `footer-logo` (new helper `_logo_region`). Ordinary pictures in a header keep their old classification and context.
3. The client reads these contexts in `src/lib/landingPages/enhance/logos.js` (`sourceOf`) as the logo's source: header, footer, site icon, apple-touch icon, share image (`opengraph`).
4. Tests: `tests/test_logo_candidates.py` (6 tests). The plumber scenario fixture was regenerated (`python3 tests/scenario_sites.py`) because its logo now carries `header-logo`; `PARITY_MANIFEST.json` was rewritten (`node scripts/worker-parity.mjs --write`). Worker pytest: 367 passed here.
