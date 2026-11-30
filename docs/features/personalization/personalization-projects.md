---
name: Personalization Projects (Resume)
area: personalization
status: live
added: 2026-10-28
pr: TBD
route: Personalization modal > resume banner
code:
  - src/shared/personalization/ResumeProjectBanner.tsx
  - src/shared/personalization/supabaseProjectPersistence.ts
  - src/shared/personalization/projectRestore.ts
  - app/api/personalization/project
---

## What it does
When the personalizer opens with an empty form and you have a saved project for the same source, a banner offers it back instead of loading it unasked. Work is saved as a project in Supabase.

## Where in the app
Inside the Personalization modal.

## Depends on
`/api/personalization/project`; Supabase.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
