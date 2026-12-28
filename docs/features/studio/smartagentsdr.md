---
name: SmartAgentSDR
area: studio
status: live
added: 2026-12-07
pr: deangilmorememix/OpenHiggsBolt#317
route: Studio tab bar > SmartAgentSDR (frames https://agentsdr.smartvid.app)
code:
  - src/apps/agentsdr/AgentSDR.jsx
  - app/api/smartagentsdr/session/route.ts
  - src/access/entitlements.ts
  - src/access/resolveAccess.ts
  - apps/agentsdr/beam/app.py
  - apps/agentsdr/Dockerfile.beam
  - apps/agentsdr/extensions/whatsapp-recorder/static/manifest.json
  - apps/agentsdr/services/call-worker/src/main.ts
---

## What it does

SmartAgentSDR is an AI sales development platform: lead database, email, LinkedIn and WhatsApp outreach, and an AI-assisted CRM, for teams that self-host. It runs as a standalone application inside SmartVideo GO at `/studio/agentsdr`, framed from its own Beam pod (`agentsdr.smartvid.app`). Customers sign in once with their SmartVideo Clerk account — there is no separate SmartAgentSDR login, no second password, and no new customer registration.

Vendored upstream commit `0eb81a2` (2026-12-17): adds Meetings (Google Calendar, Fathom), several pipelines with owners, deal fields and lead tasks. The pod
runs upstream's database migrations once each, after a dump (`apps/agentsdr/beam/migrations.txt`). Tooltips are in `apps/agentsdr/host/overlay/src/components/help/`.
Instructions: https://smartvid.app/smartagentsdr-help/ (built by remix-new-editor), linked from the studio.

## Who can use it

SmartAgentSDR is **sold separately** (its own Stripe product, entitlement `smart_agent_sdr`). Everyone can open the studio and look around: without the purchase they see a locked preview of the real app (sample data, read-only), and every action opens the "Unlock SmartAgentSDR" prompt. Only users with a `smart_agent_sdr` entitlement (a Stripe purchase with an active or lifetime status) and the super user get a live workspace. Base SmartVideo GO access (free for every signed-in user) does not unlock it, and no other studio purchase does either.

The server enforces this: `POST /api/smartagentsdr/session` answers 401 when signed out, 403 `PAYMENT_REQUIRED` without the purchase, and 403 `email_not_verified` without a Clerk-verified primary email — before issuing any sign-in token. The preview screen is not the security boundary.

## Where in the app

Studio tab bar > SmartAgentSDR. It frames `https://agentsdr.smartvid.app` inside the SmartVideo shell. The session endpoint (`/api/smartagentsdr/session`) runs on the SmartVideo origin and hands the customer a 60-second single-use signed token that the frame exchanges on the AgentSDR pod.

## Depends on

`POST /api/smartagentsdr/session` (Clerk sign-in plus the `smart_agent_sdr` entitlement plus verified email), Beam deployment `agentsdr` (PostgreSQL 16 + Next.js standalone on a durable disk), `SMARTAGENTSDR_URL` (pod origin, e.g. `https://agentsdr.smartvid.app`), `SMARTAGENTSDR_SSO_SECRET` (shared HMAC secret, >= 32 chars, same value on SmartVideo and Beam), `SMARTAGENTSDR_OPERATOR_EMAILS` (operator email list), Stripe (a price mapped to `smart_agent_sdr` in `STRIPE_PRODUCT_MAP`, and `NEXT_PUBLIC_SMART_AGENT_SDR_CHECKOUT_URL` for the buy button; see `.env.example`). Chrome extension: `apps/agentsdr/extensions/whatsapp-recorder/` (call recording via presigned R2 upload).

## Stripe setup (what to set on the host)

The webhook maps a Stripe **price** to entitlements through `STRIPE_PRODUCT_MAP`. Add an entry mapping a SmartAgentSDR price to `smart_agent_sdr`, and set `NEXT_PUBLIC_SMART_AGENT_SDR_CHECKOUT_URL` to a Payment Link for the product.

Beam secrets required on the `agentsdr` pod: `SMARTAGENTSDR_SSO_SECRET`, `SMARTAGENTSDR_OPERATOR_EMAILS`, `BETTER_AUTH_SECRET`, `INTEGRATION_CREDENTIALS_KEY`, `UNSUBSCRIBE_SECRET`.

## Existing buyers

Grant the account a `smart_agent_sdr` entitlement in `user_entitlements` (status `active` or `lifetime`) so `resolveSmartVideoAccessForUser` resolves `hasSmartAgentSdr: true`. Anyone who buys from now on is handled by the Stripe webhook once the price map is set.

## How to test

Unit: `npx vitest run tests/smartagentsdr`. E2E: sign in as a QA test account with the `smart_agent_sdr` entitlement and verified email, open `/studio/agentsdr`, verify the frame loads and the workspace opens. Without the purchase: the locked preview renders and clicks open the UpgradeModal. Manual sign-in is required — no synthetic token proves browser authentication.
