# Lead generation and qualification

- **Forms**: multi-step (up to 4), conditional boxes (`showIf`), qualification dropdowns (budget, timeframe, service). Hidden boxes are never validated or sent.
- **Scoring** (Leads tab): you write the rules and points; each lead shows its score, band and the reasons. It measures how well answers match your criteria — not how likely someone is to buy.
- **Source**: campaign tags and the referring site's host only (never its path or query).
- **Thank-you**: message with the visitor's name, then show a button, redirect, open a calendar, offer a download, or scroll to a section.
- **Duplicates / attribution storage**: the page sends a stable `submissionId` and attribution; the server does not store or de-duplicate them yet.
- Lead delivery and signed webhooks are the existing system, unchanged.
