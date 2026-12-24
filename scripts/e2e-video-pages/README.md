# Video Pages end-to-end checks

```bash
pnpm install
bash scripts/e2e-video-pages/run.sh      # or: npm run e2e:video-pages
```

What it runs (about 3 minutes, mostly the first Next.js compile):

| Spec | Checks |
|---|---|
| `public.cjs` | `/p/<slug>` renders on desktop and phone with no overflow; unpublished and malformed ids return 404; `?c=` greets the contact and never exposes their email; the lead form and view events reach the server routes |
| `studio.cjs` | Video Pages studio: page list, new-page flow in the picker dialog (library video, more than 30 designs, Save as my page, Publish), editor in the app's dark theme, save, publish, personal links (CSV import, mapping, skipped rows, remove), AI rewrite review/apply/undo (words only, structure unchanged), MailerLite connect and push, analytics |
| `enhancements.cjs` | Create from website (invalid site rejected, facts shown for review, nothing applied until approved), editor panels (Business profile, Quality check, Publish settings, Version history), reserved link names, four tabs intact; desktop, tablet and phone widths |
| `interactive.cjs` | A published page with chapters, timed button, hotspot and end screen playing a generated clip in a real `<video>` (needs `ffmpeg`) |
| `features-ab.cjs` | Live A/B tests: the editor builds a test; the HTML holds only the original; fresh visitors split by the saved shares; a visitor keeps its arm across visits (first-party id in localStorage) and each visit records one exposure; the arm is in the page (`data-ab-arm`) before the first view is sent and on every event; no wrong-arm flash; Do Not Track and personal links get the original; a lead counts for its arm; Insights shows the arms |
| `features-interactive-report.cjs` | Interactive-video report: cue shown/clicked and the box NAME last touched before leaving a form reach the stand-in by id/name only, and the Analytics tab shows the cue click rate and last-box table (with honest empty states) |
| `connected-features.cjs` | Interactive transcript, lazy video loading (network request measured), speed and quality menus, and the "Form and scoring" questions on the public form: editor controls -> save -> reopen -> published page -> phone width; results in `docs/video-pages/browser-results/results-scenarios-connected-features.json` |
| `features-cue-editor.cjs` | The visual cue editor in the Hero's "Interactive moments" field: add a cue, drag/resize/keyboard-nudge it, edit its text and link, place a hotspot on the preview, Advanced JSON in sync and visible errors, save, reopen, then the published page fires the cue at the saved time; reduced motion and a 300 px wide container with real touch events. Needs `harness-cue-editor.tsx` copied to `app/harness-e2e-cue/`. `PORT`, `BASE`, `SB` and `FAKE_PORT` can move the servers. |
| `features-profile-persist.cjs` | The reviewed business profile is saved with the page (`config.businessProfile`) through the real data layer, restored after a reload (approvals, picture rights, quote permission, Refresh-from-website baseline) and never present in the public page |
| `features-featured.cjs` | The Featured item picker: choose product B of 3 while creating from a website -> hero name, price, offer badge, picture and primary button come from B; change the choice (hand-typed headline kept, the design's own in-page button kept next to the featured one); the unapproved product is never listed or forced onto the hero; featured video; save, reopen, Refresh; public page (offer words gone once the stored end date has passed, no discovery fields leaked) at desktop and 390 px. Uses its own owner id. |
| `features-t08-analytics.cjs` | Task 08 analytics: controlled visitors (play, completion, button / booking / purchase clicks, two leads, a reload, a personal link, a Do Not Track visitor) -> stored events -> the Analytics tab cards, milestone and click tables equal them; a forged lead / confirmation is refused; the same event id sent twice is stored once; the owner routes refuse a signed-out caller. Needs `CLIP`. Owner routes are answered in the browser from the stored rows (stand-in). |
| `features-t09-bulk.cjs` | Task 09 bulk personalized pages: the real Personal links panel with 5 saved businesses (choose, add, a dropped answer then Retry, save with one failure then Retry, no duplicates, no discovery, hand-edited page kept, own booking/checkout links on request, no cross-business content in all pairs) and a 30-business batch (requests in flight stay within 5, Cancel, Resume, each save once). Stand-ins as listed in the file header; not production. |
| `features-t09-csv.cjs` | A CSV of 5 businesses goes through the existing Personal links importer (file chooser, mapping, preview, Import) into the bulk panel, then prepare, review, approve, save and each personal link shows only its own business (all 20 ordered pairs checked); the CSV e-mails never reach a public page; importing the same CSV again adds nothing. Same stand-ins as t09-bulk; not production. |
| `features-closeout.cjs` | Rows that had no browser run: personal links hide known boxes and still send them (VP-071), per-form after-send rules (button, redirect, no match, unsafe destination dropped; VP-090), reduced motion on a published page (VP-133), the branded social card and QR in the Publish panel (PNG size and pixels, QR modules vs an independent QR, pale accent fallback, tablet/phone fit; VP-114) and the Page type filter in the picker (VP-081..083). Stand-ins; not production. |

Everything external is faked: a small Supabase REST server (`fake-supabase.cjs`), dummy Clerk keys with signed-out cookies, and the OpenAI and MailerLite routes are mocked in the browser. `harness-page.tsx` is copied to `app/harness-e2e/` while the run lasts and removed afterwards, so nothing extra ships.

Not covered: real Clerk sign-in, real Supabase RLS (see the SQL assertions in the migration review), real OpenAI and MailerLite calls.

