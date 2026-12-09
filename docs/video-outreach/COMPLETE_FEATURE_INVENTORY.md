# Video Outreach: feature inventory for the research enhancements

The 104 enhancement items are not 104 features. Many are one capability seen from different screens. This page lists the **14 customer-facing features** that exist and are tested at this commit, and which items each covers. Items that only partly work are listed under "Limits". Items that were not built are not listed as features. Per-item status: [FEATURE_MATRIX.md](FEATURE_MATRIX.md).

Status key: everything below passed unit or simulated-browser tests. None has been verified on a live deployment.

| # | Feature | Covers | Where | Limits |
|---|---|---|---|---|
| 1 | Research a prospect's website, one or many | P01, P02, C01, C02, C03 | Prospects step > Research card | Tested with fixtures shaped like the worker output, not a live worker. |
| 2 | See what was found, with the page it came from, and approve it | P10, B09 | Research card > Details | Offers need an approval and a date (or same-day confirmation). |
| 3 | Fill in missing contact details from the research | P03 (partly), P06 (partly) | Research card > Contact details found | Business addresses only; never overwrites; undo. Quick scans find none. |
| 4 | Ideas for what to pitch, each with its evidence | P09, O01 to O05, O08, O09, O10, O14 (and O07, O11, O12 partly) | Research card > Ideas | Based only on the pages scanned; says "not checked" where it cannot tell. |
| 5 | Readiness at a glance | P12, C10 | Research card header and rows | |
| 6 | Progress, stop, resume and retry | C11, C12, C13, C14 | Research card | Cancel is tested against the route; recovery after a real worker restart is not. |
| 7 | Shared reads and duplicate awareness | C15, C16 | Automatic | Contacts at one business share one read; branches stay separate. |
| 8 | Business-specific scripts, subject lines, closings, call-to-action ideas | S01, S03, S04, S06, S07, S08, S10, S11, C07 | Research card > Script | Only approved facts. A sentence with a missing fact is left out. |
| 9 | Approved details in every message | S02 | Greeting, email, thumbnail text | Same `{{tokens}}` as before, now also businessname, product, service, industry, city, location, offer. |
| 10 | Website page as the video background | V01 to V05, V07, T06 | Research card > Images and background | Product, service, offer and location options appear only when the scan found such a page or image. |
| 11 | Their logo on the thumbnail | T01, B02, B03 (partly) | Research card > Logo | Only a logo you pick is used. |
| 12 | Landing page knows their city and industry | L01 | Page link | Not the prospect's own offer, by design. |
| 13 | Show prospects by approved industry, city or service | P11 | Research card > Show by | Uses only values you approved or typed. No saved tags. |
| 14 | Follow-up talking points | C09 | Follow-up list > Could mention | Approved facts only; the measured score is untouched. No screen test for the list line. |

## Unchanged and still working

Recording, the writer, thumbnails and GIFs, per-contact player links, page links, QR packs, analytics and follow-up scoring. `VO-T07`, `T08`, `T09`, `L05`, `L10`, `L12`, `L14`, `L15` are listed as existing so they are not counted twice.

## Counts

104 items: 8 existing, 8 enhanced, 46 new, 27 partial, 15 not implemented. Deduplicated customer-facing features: 14.
