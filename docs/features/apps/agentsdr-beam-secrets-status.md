# SmartAgentSDR — Beam secrets status & deployment readiness (SDR-02)

Read-only status document. No Beam commands were run, nothing was deployed, and no secrets were created.

## (a) Required vs present secrets

`apps/agentsdr/beam/app.py:13` defines `SECRETS` — Beam requires every listed secret to exist before the pod can start:

| # | Secret | Present? | Notes |
|---|---|---|---|
| 1 | `BETTER_AUTH_SECRET` | Yes | |
| 2 | `INTEGRATION_CREDENTIALS_KEY` | **No** (missing) | Encrypts customer Gmail/Unipile/enrichment keys; back it up |
| 3 | `UNSUBSCRIBE_SECRET` | Yes | |
| 4 | `SMARTAGENTSDR_SSO_SECRET` | Yes | Must match SmartVideo servers; >= 32 chars |
| 5 | `SMARTAGENTSDR_OPERATOR_EMAILS` | **No** (missing) | Comma-separated operator emails; do not leave a placeholder |

`apps/agentsdr/beam/entrypoint.sh:8-12` validates at startup (every pod wake, including from scale-to-zero):
```
for v in BETTER_AUTH_SECRET INTEGRATION_CREDENTIALS_KEY UNSUBSCRIBE_SECRET APP_URL SMARTAGENTSDR_SSO_SECRET SMARTAGENTSDR_OPERATOR_EMAILS; do
  [ -n "${!v:-}" ] || { echo "agentsdr: missing required secret $v" >&2; exit 1; }
done
[ "${#SMARTAGENTSDR_SSO_SECRET}" -ge 32 ] || { ... exit 1; }
case "${BETTER_AUTH_SECRET}${INTEGRATION_CREDENTIALS_KEY}${UNSUBSCRIBE_SECRET}" in *changeme*|*CHANGEME*) ... exit 1;; esac
```

**Result:** 3 of 5 present, 2 missing. `INTEGRATION_CREDENTIALS_KEY` and `SMARTAGENTSDR_OPERATOR_EMAILS` are not in Beam, so `entrypoint.sh` will `exit 1` the next time the pod wakes from zero. Deployment is blocked until both are created.

## (b) Live vs repo config discrepancy

`config/beam-services.json` (agentsdr entry, last tracked in `52300bee5 fix: Beam deployment infrastructure`; the file is no longer in the working tree):

| Field | Repo value | Status |
|---|---|---|
| `name` | `agentsdr` | |
| `status` | `MISSING` | **Stale** |
| `deployment_id` | `null` | |
| `active` | `false` | |
| `idle_timeout_seconds` / `keep_warm_seconds` | `1800` | Committed Dec 06 |
| `scale_to_zero` | `true` | |
| `deployment_status` | `MISSING` | |
| `verification_status` | `NOT_DEPLOYED` | |

Live Beam state (from prior investigation): **Active v3, deployed Dec 08.**

Discrepancy: `v3` was deployed Dec 08, before `keep_warm_seconds` changed from `1800` to `300` (committed Dec 15). So the live pod (v3) is still running with `keep_warm_seconds=1800` (30 min warm window), while the repo now has `300` (5 min). The pod will keep sleeping/waking on the 1800 schedule until it is redeployed.

Current repo `apps/agentsdr/beam/app.py:31`: `keep_warm_seconds=300` (not yet deployed).

## (c) SDR-01 deployment status

- Commit: `913f92e15`
- Branch: `claude/epic-mayer-nn7qa3`
- Deployed: **No** (not deployed)

## (d) Exact commands needed (approval required)

Run on a Beam-authenticated machine (`beam login`). Do **not** execute without approval.

```bash
# 1. Create the two missing Beam secrets
beam secret create INTEGRATION_CREDENTIALS_KEY <value>
beam secret create SMARTAGENTSDR_OPERATOR_EMAILS <emails>

# 2. Stop the currently running agentsdr deployment (exactly one instance)
beam deployment stop <current agentsdr id>

# 3. Deploy (from the repository root)
beam deploy apps/agentsdr/beam/app.py:pod
```

**Approval warning:** These commands create production secrets, stop a live deployment, and redeploy SmartAgentSDR. Requires explicit approval before execution. `INTEGRATION_CREDENTIALS_KEY` must be backed up (it encrypts customer keys — losing it makes them unreadable), and `SMARTAGENTSDR_SSO_SECRET` must match the value configured in SmartVideo.
