# SmartAgentSDR upgrade page audit

Page: `/upgrades/smartagentsdr/` on the December sale site. Tested on production (go.smartvid.app, `/studio/agentsdr`) with a QA test account, 31 December 2026. Nothing generated, sent or bought.

The test account does not own SmartAgentSDR, so it only sees the locked preview. The app's source is in `apps/agentsdr/`, but no working session could be opened.

## Confirmed, with a video (`videos/<slug>.mp4`)

| Slug | What was seen |
|---|---|
| sdr-preview | Locked preview of the app showing a Leads screen with sample data |
| sdr-page-tips | Hovering a sidebar item shows a short explanation (12 items checked) |
| sdr-help | The public help site opens, with guides including importing leads |

## Not tested, no video

Leads database, companies, tables and enrichment, email, LinkedIn and WhatsApp campaigns, sequences, tasks, inbox and AI drafts, action queue, pipeline, analytics, knowledge base, mailbox connection, private workspace, single sign-in.

## Page claims to check

- The preview shows one screen (Leads); choosing other sidebar items does not change it.
- The preview's own tips say email needs a Google Workspace mailbox, LinkedIn needs an account connected through Unipile, and tables need your own data provider keys. The page does not name these.
- The preview's unlock dialog offers "Unlock SmartVideo GO" and links to the GO pricing section, not to the SmartAgentSDR offer.
- The help site describes the product as open source and self-hosted, which does not match the page's hosted private workspace.
