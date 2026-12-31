---
name: History, background colour, seasonal offers, demo videos and identity check
area: personalization
status: beta
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#373
route: Personalization window > Simple mode > Find your business
code:
  - services/scrapling-worker/business_extractor.py
  - services/scrapling-worker/brand_style.py
  - src/shared/personalization/businessIdentity.ts
  - src/shared/personalization/guided/FoundContentTabs.tsx
---

# Business history, page background, seasonal offers, demo videos and identity check

Everything here comes from what the website itself states. Nothing is calculated, searched for elsewhere or invented.

| Fact | Where it is read | Where it shows |
| --- | --- | --- |
| History ("Founded in 1987", "family owned") | JSON-LD `foundingDate`, or a sentence on the home, about, history, story, team or company page. Word for word, with its source. A future year is dropped. | Business overview, "History (their words)" |
| Page background colour | The `background` of `html`, `body` or `:root` in the site's CSS (a stated hex colour only) | Brand tab, with the other colours |
| Offer season | The offer's own words ("Black Friday", "winter", "back to school") | Services & offers tab, next to the offer |
| Demo videos on a product or service | `video` tags and YouTube/Vimeo embeds on a page about exactly one item | Services & offers tab, "demo video on its page" |
| Identity check | The picked business record compared with the site's name, phone, address and city | A line above the found-content tabs |

The check compares the search result the person picked, and remembers it when they then search that result's website. When only a website was typed there is nothing to compare, so no check is shown.

Limits: the worker fields need worker build 2026.12.14 or later, which is built but not deployed. Until it is, these rows simply do not appear. The identity check works today because it uses data the app already has.
