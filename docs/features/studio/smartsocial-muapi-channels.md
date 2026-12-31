---
name: SmartSocial MuAPI channels (YouTube, Instagram, TikTok, Facebook, LinkedIn, Pinterest, Threads, X)
area: studio
status: beta
added: 2026-12-27
pr: deangilmoreremix/OpenHiggsBolt#PORT-FIX-01
route: Social > SmartSocial composer, calendar, dashboard channels
code:
  - services/postmill/patches/0060-smartvideo-muapi-channels.patch
  - services/postmill/muapi/src/publish/muapiPublish.ts
  - src/lib/postmill/muapiNativePublish.ts
  - src/shared/personalization/PostmillBulkBridgeHost.tsx
---

## What it does
Accounts you connected through MuAPI now show up in the SmartSocial composer and calendar as channels you can pick, write drafts for and plan. The original SmartSocial agents can see and choose them. Publish Now asks for your approval first, then SmartVideo posts through MuAPI with your own key. Nothing is published on a schedule or automatically.

## Where in the app
Social > SmartSocial: composer channel picker, calendar, dashboard channels widget. Analytics, comments, the inbox and platform previews say "not available for this platform" because MuAPI does not provide them.

## Depends on
MuAPI key saved in the host app, Clerk sign-in, the host approvals endpoint (`/api/postmill/approvals`), Postmill patch 0060.

## How to test
Targeted suites: `services/postmill/muapi` vitest, `tests/postmill-muapi-native-publish.vitest.test.ts`, `src/shared/personalization/__tests__/PostmillBulkBridgeHost.muapiPublish.test.tsx`; Postmill specs in patch 0060 on a patched copy. Live MuAPI publishing is not verified.
