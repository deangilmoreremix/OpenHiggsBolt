# White Label upgrade page audit

Page: `/upgrades/white-label/` on the December sale site. Tested on production (go.smartvid.app) with a QA test account, 31 December 2026.

## Confirmed, with a video (`videos/<slug>.mp4`)

| Slug | What was seen |
|---|---|
| whitelabel-academy | The Academy's "AI Freelancing & Agency Business" track: overview and a pricing lesson. It is part of the general Academy, not a White Label kit |

## No video

| Claim | Result |
|---|---|
| Your logo, name and custom domain | No setting for this found in the account pages or the code |
| Resale rights + client accounts | No client account feature found; resale rights are not something a video can test |
| Sales and launch kit | None found |
| Reseller training (`/academy/reseller`) | Locked for the test account; the page says purchases stay unavailable until checkout is wired |
| Every studio and tool | See the SmartAgentSDR and SmartWarmupAI audits: one is a locked preview for this account, the other is a demo |
| Personalization workflow | Works; already shown in the `modal-*` videos, so not repeated |

## Page claims to check

- The sale page says $499 one time; `go.smartvid.app/white-label` says $999/year.
