# Personalization

- Existing: name, company and city tokens (`{{firstname|there}}`), personal links, per-contact image token, preview as the first contact.
- New (logic + campaign preparation): per-contact variants (headline, logo, accent, hero image, services, products, offer text, button text — never the button link) built from that contact's own approved business profile. A contact with no profile is flagged, never filled from another business.
- New (works now): **section visibility** — show or hide any section by device, personal link, one personal field, or date window. In the editor hidden sections still show, with a "Hidden when…" badge.
- Variants are applied on the live page only after the deferred server wiring (see IMPLEMENTATION_GUIDE).
