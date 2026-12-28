# VO-05 worker local runs

**This is NOT production verification and NOT live-website verification.** No Beam call was made.

## What could not be done

The task asked for local runs against three small public websites. The sandbox's outbound proxy refused every host tried
(`example.com`, `books.toscrape.com`, `quotes.toscrape.com`: HTTP 403 "this session's network settings don't allow this host"), Playwright's
Chromium is not installed here, and the worker's own SSRF guard rejects loopback so a local web server cannot stand in. So **no real site and no
JavaScript-rendered site was read.** Those runs remain open.

## What did run

The real FastAPI app (`app.py`) was driven over its HTTP routes with `fastapi.testclient` (in process, not uvicorn on a port), with the worker's real
crawler, extractors, throttle, cache and checkpoint code, and with only the network fetch replaced by the two fixture sites in
`services/scrapling-worker/tests/scenario_sites.py` (a plumber site: services, JSON-LD business, reviews, offer, 4 pages; a tea shop: products with
prices, 2 pages). SSRF validation and robots were stubbed to allow the fake hosts. Result cache TTL 600 s. Script: not committed
(`/tmp/claude-0/run_local.py`, a 40-line driver). Timings are fixture timings with a 50 ms host delay, meaningless for real sites.

| Fixture | Mode | Status | Pages | Assets | Profile sections with facts (count, basis) | Repeat request |
|---|---|---|---|---|---|---|
| service | quick | complete | 4 | 8 | no profile in quick (by design) | cache hit, 0.0 s |
| service | deep | complete | 4 | 8 | business_name 1 extracted, description 1 extracted, logos 1 inferred, services 3 extracted, service_images 3 inferred, locations 1 extracted, offers 1 inferred, testimonials 2 extracted, contact 6 extracted, headlines 4 extracted, ctas 2 extracted, booking_purchase_links 1 extracted, other_assets 4 inferred | cache hit |
| service | complete_profile | complete | 4 | 8 | as deep plus brand_colors 1 extracted | cache hit |
| product | quick | complete | 2 | 4 | none (by design) | cache hit |
| product | deep | complete | 2 | 4 | business_name, products 3 extracted, product_images 3 inferred, product_prices 3 extracted, logos, contact 2, headlines 2, ctas 1, booking_purchase_links 1 | cache hit |
| product | complete_profile | complete | 2 | 4 | same as deep | cache hit |

Sections the fixtures do not publish (videos, people, products on the service site, services on the product site) came back with count 0 and basis `none`:
nothing was invented. These runs show the wiring (job start, status, provenance labels, result cache on the second identical request, `cache_hit: true`)
works end to end through the HTTP routes; they say nothing about how the extractors fare on real, messy sites.

## Test suite

`cd services/scrapling-worker && python -m pytest tests -q`: 370 passed before the change (after adding the two fixture folders the sparse
checkout needed), **386 passed** after (16 new tests in `tests/test_vo05_worker.py`; `tests/conftest.py` keeps the result cache off in every other test).
The saved scenario fixtures `plumber-worker.json` and `tea-shop-worker.json` were regenerated because worker output gained the new fields.
