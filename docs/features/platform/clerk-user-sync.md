---
name: Clerk Sign-in and User Sync
area: platform
status: live
added: 2026-07-09
pr: TBD
route: /sign-in, /sign-up, Clerk webhook
code:
  - app/api/webhooks/clerk
  - app/api/workspace/provision
  - app/sign-in
  - app/sign-up
  - middleware.js
---

## What it does
Authentication through Clerk. A webhook mirrors user created and updated events into `app_users`, and removes a deleted user's `app_users` and `user_entitlements` rows. A provisioning endpoint prepares a workspace for the signed-in user. TBD: confirm what provisioning creates.

## Where in the app
Public sign-in and sign-up pages; the rest happens in the background.

## Depends on
Clerk; Supabase `app_users`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
