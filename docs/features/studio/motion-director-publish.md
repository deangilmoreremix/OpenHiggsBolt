---
name: Motion Director publish to social platforms
area: studio
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#413
route: go.smartvid.app > Motion Director > finished film > Publish…
code:
  - src/server/uploadPost.ts
  - app/api/motion-studio/publish/route.ts
  - app/api/motion-studio/publish/account/route.ts
  - app/api/motion-studio/publish/status/route.ts
  - app/api/motion-studio/lib/publishAccount.ts
  - src/apps/motion-director/components/PublishDialog.tsx
  - supabase/migrations/20261216000000_motion_publish_accounts.sql
---

## What it does
Upstream video-shotcraft's publishing step (references/publish-upload-post.md): the rendered film goes to TikTok, Instagram, YouTube, LinkedIn, Facebook, X, Threads or Bluesky through Upload-Post, now or scheduled. It is bring-your-own-key: each account saves its own Upload-Post API key and profile (checked with Upload-Post first, stored encrypted, shown masked, removable). Only the platforms connected to that profile are offered. Nothing is posted until the person sees the platforms, title and time on a second step and a dry run there has passed (upstream: confirm, then dry-run, then post): the dry run checks the key, the profile and that every chosen platform is connected, and shows how many fields would be sent, uploading nothing. "Yes, publish" stays off until it passes, and any change to the post needs a new check. The film is saved to the account's media folder and sent with an idempotency key; an upload whose outcome is unclear is reported as such and only looked up by its request id, never sent again. YouTube posts are private unless chosen otherwise, and posts are marked as AI-generated unless unticked. The dialog shows each platform's result and link as Upload-Post reports them. Pinterest is left to Upload-Post itself (it needs a board).

## Where in the app
go.smartvid.app > Motion Director > the finished film's card > "Publish…" (render the MP4 first).

## Depends on
- Table `motion_publish_accounts` (service role only; RLS denies every client role).
- `https://api.upload-post.com` with the account's own key (`Authorization: Apikey …`).

## How to test
- `npx vitest run tests/motion-studio-publish.vitest.test.ts src/apps/motion-director/__tests__/publishDialog.test.tsx`
- On production with the QA account: open "Publish…" on a finished film; without a key it explains how to get one and posts nothing. A real post needs the owner's own Upload-Post key and their OK.
