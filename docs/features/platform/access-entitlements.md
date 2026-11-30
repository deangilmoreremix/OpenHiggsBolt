---
name: Access and Entitlements
area: platform
status: live
added: 2026-09-03
pr: TBD
route: Gates studios, API routes and upgrade prompts
code:
  - src/access/entitlements.ts
  - src/access/resolveAccess.ts
  - src/access/SmartVideoAccessProvider.tsx
  - src/access/UpgradeModal.tsx
  - src/access/PaidAction.tsx
  - src/access/PreviewModeBadge.tsx
  - src/access/apiRequireEntitlement.ts
  - app/api/access
---

## What it does
Decides what each signed-in user may use. Entitlement keys include `smartvideo_go`, `smartvideo_ai`, `smartvideo_viral`, `go_viral_ai` and `founders`; the reseller training track uses `apps_studio_training`. Studios show an upgrade modal or a preview-mode badge when access is missing, and API routes enforce the same entitlements on the server. TBD: full key list.

## Where in the app
Appears when a user opens a gated studio (for example GO-Viral), Brand Studio or Photo Studio.

## Depends on
`/api/access/resolve`, `/api/access/restore`; Supabase `user_entitlements`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
