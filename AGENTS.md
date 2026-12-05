# AGENTS.md — SmartVideo GO AI (OpenHiggsBolt)

Working agreements for coding agents and automation in this repository.

---

## ⛔ CRITICAL: Production deployment rules

The production landing page at <https://go.smartvid.app> has been taken down
multiple times. The cause is always the same: **`netlify deploy --prod` run
without `--build`**.

That publishes the raw `.next` server output as a static site. It contains no
prerendered HTML and no Netlify Functions, so **every** route returns HTTP 404
(`/`, `/personalization-demo`, `/api/personalization/*`, `/api/v1/*`) and the
framework gets misdetected. Netlify still reports the deploy as `ready`.

### Hard rules

1. **NEVER** run `netlify deploy --prod` without `--build`.
2. **NEVER** run `netlify deploy --prod` as part of ordinary feature work.
   Deploying is a *release* action, not a build step.
3. **NEVER** run `netlify deploy` with `--no-build`, and never publish a
   hand-made or stale `.next` directory.
4. Production promotion requires an **explicit human release decision**. If the
   user has not asked for a production release in the current turn, do not
   deploy to production — even if the site looks broken.
5. **NEVER** use GitHub Actions to deploy this application.

### How to deploy correctly

Use the repository scripts — they enforce the rules above:

| Command | What it does |
|---|---|
| `npm run netlify:release` | Build → **preview** deploy (`--build`) → smoke-test the live preview → **stop** |
| `npm run netlify:deploy` | Explicitly approved production deploy (`--build --prod`) → verify production |
| `npm run netlify:verify` | Check production critical routes, never changes anything |
| `npm run netlify:canary` | Check production and **auto-roll back** to the last healthy deploy if broken |

Never invoke the `netlify` binary directly for a production deploy. Use the
scripts so the guards apply.

### Before you deploy anything

- `npm run build` must exit 0. The `postbuild` hook
  (`scripts/verify-build-artifact.mjs`) fails the build if any critical route
  is missing from the artifact, so a broken build can never be published.
- Confirm `git status` is clean and you know which commit you are shipping.

### If production breaks

```bash
npm run netlify:canary
```

This checks the landing page and critical routes, and automatically rolls
production back to the most recent deploy that actually serves the site.
Document what happened in the release log.

---

## Repository layout

- `app/` — Next.js 15 App Router routes (pages, API route handlers)
- `components/` — shared React components (incl. `components/landing/`)
- `src/` — shared server/client libraries, `src/server/` holds discovery + logging
- `packages/studio` — Video/Motion/Workflow/Agent/Academy studio workspace package
- `packages/Open-Poe-AI/packages/agents` — Agent Studio client (`ai-agent`)
- `packages/Vibe-Workflow` — **git submodule**; commit changes inside it separately
- `netlify/functions/` — legacy standalone Netlify Functions (not Next.js routes)
- `middleware.js` — Clerk auth + CSP. Public routes are not intercepted.
- `monitoring/` — canary state and health logs

## Conventions

- Package manager: **npm** (a `pnpm-lock.yaml` also exists; the Netlify build
  uses npm commands).
- Node 22.
- Never commit `.env.local`, `.env.production`, or any secret.
- Do not modify unrelated studio implementations — the studios are large and
  actively maintained.

## Protected features

Do not remove, replace, or regress: the landing page, the Personalization Modal
and wizard, Business Finder / asset discovery, Video Studio, Motion Studio and
its 150 recipes, Workflow Studio and thumbnails, Agent Studio, Academy Studio,
Thumbnail Maker, Social Publishing, Clerk authentication, Supabase integration,
Stripe purchase entitlements, and MuAPI functionality.

Never "fix" a production problem by replacing the app with a static page or by
removing functionality. Restore the real application.

---

## Ponytail coding standards (mode: FULL)

Ponytail is installed for this repository as a Kilo Code plugin
(`@dietrichgebert/ponytail` v5.3.2, skills sourced from the fork
`deangilmoreremix/ponytail` @ `09c434a`). The plugin injects the Ponytail
ruleset into every turn at level **full**; `/ponytail lite|full|ultra|off`
switches level for the session, and `/ponytail-review`, `/ponytail-audit`,
`/ponytail-debt` and `/ponytail-gain` are available as one-shot commands.

This section is this repository's binding interpretation of those rules. It
**adds to** the rules above and never weakens them. Where this section and an
earlier section in this file appear to conflict, the earlier section wins.

Ponytail is a coding-efficiency layer, not permission to reduce the requested
scope.

### Before you write

1. Read the existing implementation before you modify it.
2. Search for existing functions, components, services, utilities and
   dependencies before you write new ones.
3. Reuse existing implementations wherever possible — reuse them the way the
   surrounding code already does, not by adding a parallel path.

### How to change

4. Fix root causes rather than adding workarounds. Before editing a shared
   function, grep every caller of it.
5. Avoid creating duplicate systems. One implementation per concern.
6. Never remove required functionality to reduce code size. Deleting dead code
   is fine; deleting a feature is not.
7. Preserve existing integration contracts — component props, API route shapes,
   env vars, Supabase schema, Clerk hooks, webhook payloads.
8. Preserve authentication, authorization, data isolation, validation,
   security and accessibility. Never cut them to shorten a diff.
9. Complete all necessary changes, including affected callers and relevant
   tests. A change is not finished until its callers are updated.

### Before you report

10. Run focused tests and existing regression checks where appropriate.
11. Report changes, verification, skipped checks and residual risks.

### Never cut

Validation at trust boundaries, error handling that prevents data loss,
security, accessibility, the calibration real hardware needs, and anything the
user asked for. New non-trivial logic (a branch, a loop, a parser, money or
security, a whole new script) leaves one small test or an assert-based
self-check. A deliberate shortcut gets a `shortcut: <the limit>, <when to
upgrade>` comment.

### OpenHiggsBolt-specific constraints

- **Branding.** The customer-facing product is **SmartVideo GO AI**. Do not
  rename it, and do not introduce a second customer-facing product name.
- **Authentication and data.** Preserve the Clerk authentication flow and the
  Supabase integration. Never weaken a route, query, or entitlement check to
  make a feature work.
- **MuAPI.** Preserve MuAPI video functionality, including the existing
  request/response contract and the modules that call it.
- **User-supplied API keys.** The user-supplied API key architecture is the
  supported path. Do not replace it with a server-held key, and do not move
  user secrets server-side without an explicit instruction.
- **Find Business Assets.** Discovery and import must remain **free for all
  users, including unpaid users**. Do not put it behind a paid entitlement,
  and do not gate it behind a plan check.
- **No duplicate studios.** Do not re-implement the Personalization Modal, Lead
  Finder, Motion Studio or Template Studio. Extend the existing ones. If a
  request looks like one of them, find the existing implementation first and
  change it there.

### Repository-wide constraints (both target repositories)

- **No GitHub Actions.** Do not add, modify or rely on GitHub Actions for
  build, test or deploy.
- **No force-push.** Never force-push a branch.
- **No direct production changes.** Never edit, patch or hotfix production
  directly. All change goes through the repository and the release scripts.
- **No unrelated worktree merges.** Do not merge other worktrees' branches into
  this work.
- **No production lock changes.** Do not unlock or release a production lock
  without an explicit instruction.
- **No deploys without authorization.** Do not deploy without explicit
  authorization in the current conversation. When deployment *is* authorized,
  verify with local tests, a local build, and actual hosting-platform
  verification (`npm run netlify:release` for preview, `npm run netlify:verify`
  for read-only production checks) — never by publishing a hand-made build.
