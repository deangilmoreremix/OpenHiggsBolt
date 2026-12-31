# SmartWarmupAI upgrade page audit

Page: `/upgrades/smartwarmupai/` on the December sale site. Tested on production (go.smartvid.app, `/studio/smartwarmupai`) with a QA test account, 31 December 2026. No mailbox connected, nothing sent.

**The dashboard on the live site is a demo.** `package.json` builds it with `VITE_DEMO=1`: every request is answered from recorded sample data and changes are kept in memory only. It shows a sandbox user, not the signed-in account. No feature that needs a real mailbox or server can work there, so no dashboard videos were made.

## Confirmed, with a video (`videos/<slug>.mp4`)

| Slug | What was seen |
|---|---|
| warmup-help-guides | The help site and its Getting started guide, with guides for mailboxes, domains, warm-up and campaigns |
| warmup-help-search | Searching "SPF" lists matching articles |

## No video

All dashboard features: connecting and inviting mailboxes, warm-up and ramp settings, sending window, warm-up mail folder, domain checks, campaigns, contacts, lead finder, templates and forms, inbox, CRM, automations, integrations, analytics, deliverability, placement tests, reports, settings, API keys, audit log.

## Page claims not backed up by the live site

- That it warms up your mailboxes and shows your deliverability and campaigns.
- "The dashboard signs you in with your SmartVideo account."
- Connecting Gmail, Outlook or SMTP mailboxes, client invite links and CRM connections.
