---
name: Motion Director people and testimonials choice
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#350
route: Studio > Motion Director > storyboard
code:
  - src/apps/motion-director/lib/pictureCatalogue.ts
  - src/apps/motion-director/lib/givenNames.ts
  - src/apps/motion-director/lib/assignPictures.ts
  - src/apps/motion-director/lib/filmPipeline.ts
  - src/apps/motion-director/lib/designSpec.ts
  - src/apps/motion-director/lib/filmReview.ts
  - src/apps/motion-director/components/FilmDirectorChat.tsx
---

## What it does
Upstream video-shotcraft's data rule (0.3, D1/D2): pictures of people and customer testimonials are only shown when the person confirms them. When the captured site has such pictures (portraits, team photos, labelled headshots, quote cards), the storyboard asks "Show them in the film?" with two buttons. Until the person says "Show people and testimonials", those pictures are left out of every scene, the people gallery and the styleframes. The answer is written into the design spec's data rules, and review check D2 counts "show" as asked.

## Where in the app
Studio > Motion Director: make a storyboard from a site with people or testimonials. The question sits above the styleframes; "Leave them out" is selected until changed.

## Depends on
- `peoplePictureUrls(capture)` finds the pictures (asset finder categories person/team, labels like "headshot" or "Our team", labels that are only a person's name such as "darren", "bob-reynold" or "David-q", crops with portraits or quotes, including a customer speaking without quote marks such as "Since working with Connections, we have…").
- `assignPictures(plan, catalogue, { people })` and `buildFilmProject({ people })`.
- `isNameLabel(label)` (lib/givenNames.ts): a label is a name when it is a common given name, optionally with one surname and a one-letter tag. Labels that also say what the picture shows ("mario-kart-banner", "Help Desk Support") are not names. Added after the 11 Dec production run, where connections.com's customer headshots were labelled "darren", "rob" and similar and filed as work photos.
- Known limit: an unusual given name that is not in the list, used alone as a label, still counts as a photo unless the asset finder marked it as a person.

## How to test
`npx vitest run src/apps/motion-director/__tests__/peoplePolicy.test.ts src/apps/motion-director/__tests__/filmReview.test.ts`
