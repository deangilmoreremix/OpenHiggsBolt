# SmartVideo GO AI — Scrapling + Beam Benchmark

**Canonical commit:** `87d744f85`
**Status:** Pending (Phase 14 benchmark not yet executed)

## Benchmark Plan

Benchmark a representative set of 100 permitted public business websites comparing the existing TypeScript discovery engine against native Scrapling.

## Website Categories

| Category | Examples |
|----------|----------|
| Restaurants | Local restaurants with menus |
| Real estate | Agencies and listings |
| Automotive | Dealerships and service shops |
| Fitness | Gyms and studios |
| Beauty | Salons and spas |
| E-commerce | Online stores |
| Local service | Plumbers, electricians, cleaners |
| Professional services | Lawyers, accountants, consultants |

## Metrics to Record

| Metric | Definition |
|--------|-----------|
| Successful website discoveries | Sites where assets were found |
| Failed/blocked discoveries | Sites blocked by robots.txt, CAPTCHA, or unreachable |
| Pages analyzed | Pages crawled per site |
| Unique usable assets | Images passing validation and classification |
| Logos found | Logo-category assets |
| Product images | Product-category assets |
| Service images | Service-category assets |
| Contact information | Emails, phones, addresses extracted |
| Useful business facts | Hours, offers, testimonials, etc. |
| Incorrect classifications | Mis-categorized assets |
| Average runtime | Mean discovery duration |
| Median runtime | 50th percentile duration |
| 95th-percentile runtime | Tail latency |
| CPU and memory usage | Worker resource consumption |
| Cache hit rate | Percentage of repeat discoveries served from cache |
| Billable Beam worker time | Compute time billed by Beam |
| Estimated vs. actual cost | Cost estimates vs. Beam billing |

## Evaluation Criteria

Native Scrapling is justified only if it demonstrates measurable improvement in:
1. Discovery quality (more relevant assets per site)
2. Coverage (more sites successfully discovered)
3. Reliability (fewer failures/blocks)

## Results (Pending)

| Metric | TypeScript Engine | Scrapling Beam | Improvement |
|--------|------------------|----------------|-------------|
| Successful discoveries | TBD | TBD | TBD |
| Unique usable assets per site | TBD | TBD | TBD |
| Average runtime (ms) | TBD | TBD | TBD |
| 95th-percentile runtime (ms) | TBD | TBD | TBD |
| Cache hit rate | TBD | TBD | TBD |
| Estimated cost per 100 businesses | TBD | TBD | TBD |

## Guidelines

- Do not assume Scrapling is more effective without measured results
- Only use permitted public business websites
- Respect robots.txt and access restrictions
- Stop on CAPTCHA, auth walls, and explicit blocks
- Treat estimated costs as estimates, not actual billing
