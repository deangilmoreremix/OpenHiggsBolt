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
