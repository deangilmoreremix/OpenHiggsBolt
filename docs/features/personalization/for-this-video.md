---
name: For this video (role table and end screen)
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization > Personalize > For this video
code:
  - src/shared/personalization/roleSuggestions.ts
  - src/shared/personalization/VideoRolesPanel.tsx
  - src/shared/personalization/guided/StepPersonalize.tsx
---

## What it does
Lists what this video has room for (logo, name, headline, offer, call to action, product and service photos, end screen,
spokesperson, voiceover) and suggests a sourced replacement for each from the business profile, each with a Use button. Nothing is
applied until clicked. A spokesperson is never filled in for you. The "End screen" block shows exactly what will change (end card
on, logo, phone, call to action) before you apply it.

## Where in the app
Personalization window > Personalize, above "What will be placed on your video".

## Depends on
A discovered or saved business profile. No new service. The roles come from the layers and options you have turned on, not from
analysing the video's footage.

## How to test
Find a business with a Deep profile, open Personalize: rows read "suggested" with a source link. Click Use on one: the video
preview updates. Click Apply end screen: the end card appears with the logo and phone, and hours are never added.
