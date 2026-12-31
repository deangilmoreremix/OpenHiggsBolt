---
name: SmartSocial menu entry, public page and demo
area: studio
status: live
added: 2026-12-26
pr: not opened (branch claude/stoic-ramanujan-5qq1d1)
route: Studio menu > Finish > Publish > SmartSocial; /smartsocial/; /smartsocial-demo/
code:
  - components/StandaloneShell.js
  - components/studioMenuGroups.js
  - app/social/page.tsx
  - components/social/SocialPreview.tsx
  - app/smartsocial/page.js
  - app/smartsocial-demo/page.tsx
  - app/smartsocial-demo/layout.tsx
  - src/smartsocial/renderSmartSocial.js
  - src/smartsocial/SmartSocialDemo.tsx
---

## What it does
SmartSocial (the Social workspace) is in the studio menu. People without full access (or signed out) see a locked preview of real screenshots and the upgrade prompt on any click; people with full access get the workspace. The public page (/smartsocial/) and the demo (/smartsocial-demo/, made-up data, no sign-in) are branded as SmartVideo GO AI with the cyan-violet SmartSocial icons.

## Where in the app
Studio header, Finish group, Publish section: SmartSocial (badge "Upgrade"). On the landing page menu it links to the public demo.

## Depends on
`useSmartVideoAccess` (existing paid-access provider), `/api` Postmill session client (`src/lib/postmill/sessionClient.ts`). Brand values live in `SMARTSOCIAL_HOST` (src/smartsocial/renderSmartSocial.js): Terms, Privacy and support links are empty because this app has no such pages yet, so none are shown.

## How to test
`npx vitest run tests/studio-menu-groups.vitest.test.ts tests/smartsocial-demo.vitest.test.tsx tests/smartsocial-page.vitest.test.ts tests/social-page-locked.vitest.test.tsx`; open /smartsocial-demo/ in a browser.
