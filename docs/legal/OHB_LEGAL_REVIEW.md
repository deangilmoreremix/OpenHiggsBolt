# SmartVideo GO AI: legal pages review checklist

**These pages are drafts. A lawyer must review them before anyone relies on them.** They were adapted from the sibling app's (SmartVideo AI, smartvid.app) Terms and Privacy Policy and from what this repo's code does. They are not legal advice.

Pages: `/terms`, `/privacy`, `/support` on go.smartvid.app. Copy lives in `src/legal/legalPages.js`.

## Naming
The application is **SmartVideo GO AI**. "OpenHiggsBolt" is only the repository name and must not appear in user-facing text.

## Items to confirm before launch

- [TO CONFIRM] **Support address.** The pages use `support@smartvid.app`, the same address as smartvid.app. The owner must confirm that this address is right for SmartVideo GO AI, or give a go.smartvid.app address.
- [TO CONFIRM] **Legal entity.** The pages say "SmartVideo GO AI ("we", "us")". The sibling pages name an operator; no operator name, address or registration number is stated here because none is recorded in this repo. Add the correct legal operator if one is needed.
- [TO CONFIRM] **Governing law.** The Terms say Hong Kong law and courts, copied word for word from the sibling app. Confirm it applies to this service.
- [TO CONFIRM] **Refunds and plans.** The sibling app has specific refund windows and named plans. They were NOT copied, because the plans of this app are not documented in the repo. The Terms only say refunds are handled as stated at purchase. Confirm the real policy and plan names.
- [TO CONFIRM] **Retention periods.** No retention periods are stated beyond "within a reasonable time after you ask". The sibling's numbers (such as 90 days for viewer data) relate to features and storage that were not verified for this app. Confirm and add real periods if wanted.
- [TO CONFIRM] **Stored keys.** The Privacy Policy says a MuAPI or OpenAI key you give us is stored encrypted (the code encrypts them in `app_users`) and can be removed in account settings. Confirm the wording and where removal happens in the UI.
- [TO CONFIRM] **Provider list.** Clerk, Supabase, MuAPI, OpenAI (customer-supplied key) and Netlify are named. Other services used by individual studios (for example payments, email, scraping, stock media) are not listed; check whether they apply and should be added.
- [TO CONFIRM] **Paid access wording.** "One-time purchase or a subscription" is generic. Confirm which applies.
- [TO CONFIRM] **Automatic posting.** The Terms say nothing is posted without explicit approval, matching the SmartSocial pages. Confirm no scheduled-publish feature posts without a per-post approval.
- [TO CONFIRM] **Data-protection wording** for the EU, UK and California (rights, complaints, international transfers), and any compliance claims. None are claimed beyond what the sibling pages say.
- [TO CONFIRM] **Last updated date** (December 26, 2026) and a process for changing it.
- [TO CONFIRM] **Cookies and consent.** Confirm whether a cookie banner is needed.
