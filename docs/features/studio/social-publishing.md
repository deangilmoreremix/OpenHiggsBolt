---
name: Social Publishing
area: studio
status: live
added: 2026-08-13
pr: TBD
route: Publish modal inside studios (the /studio/social-publishing link opens Image Studio)
code:
  - components/SocialPublishModal.tsx
  - components/SocialPublishProvider.tsx
  - components/social-publishing/SocialPublishStepper.tsx
---

## What it does
Step-by-step flow to connect accounts, write copy, pick a thumbnail, review and publish a generated video to social platforms.

## Where in the app
Publishing is a modal opened from the image and video studios (the shell comment says old links to `/studio/social-publishing` land in Image Studio). TBD: list exactly which studios show the Publish action.

## Depends on
Social account connections and copy/thumbnail step components under `components/social-publishing/`.

## How to test
Generate a result, click Publish, and walk the stepper to the review step.
