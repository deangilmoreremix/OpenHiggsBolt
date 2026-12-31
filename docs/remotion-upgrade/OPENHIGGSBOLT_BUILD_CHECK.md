# OpenHiggsBolt build, dev and lint check (agent-hb61)

Checked at commit 23159cdce (the checked-out branch head; b25fef695 is not an ancestor of it). Next 15.5.15.
The submodule packages/Open-Poe-AI is empty (cannot be fetched), so the `ai-agent` workspace package is missing.

## next build (webpack)
- Without ai-agent: "Failed to compile", 6 errors, all `Can't resolve 'ai-agent'` / `'ai-agent/dist/tailwind.css'`, in exactly
  app/agents/[agent_id]/AgentChatClient.js, app/agents/create/AgentCreateClient.js, app/agents/edit/[id]/AgentEditClient.js.
  No other module failed to resolve.
- With a TEMPORARY local stub of ai-agent (not committed, deleted afterwards): the webpack compile step finished
  ("Compiled with warnings in 4.0min"; warnings: `module.createRequire failed parsing` in src/lib/bizintel/audit/a11yRun.js).
  Then the type step stopped at src/server/firecrawlDiscovery.ts:251 (`cheerio.Element` not exported). That file is not changed by
  this branch (last touched by PR 299), so it is an existing failure, not from the personalization work.
- Full `tsc --noEmit -p tsconfig.json`: 2 errors in total (firecrawlDiscovery.ts above, and
  src/apps/motion-director/__tests__/mediaPersistence.test.ts). None in files changed by the branch, none under
  src/shared/personalization. A full `next build` to completion was therefore NOT achieved.

## next dev --turbopack
Cause: turbopack.resolveAlias arrays use only the first entry, so `@/components/*` went to ./components/* first.
Fix: removed the '@', '@/components', '@/components/*', '@/types', '@/types/*' entries from turbopack.resolveAlias so tsconfig paths apply.
Webpack config is untouched (git diff only removes those 5 lines inside `turbopack`).
Result: /personalization-demo compiled (126 s) and returned HTTP 200. Needed (local only, not committed): dummy Clerk keys, a
turbopack root covering the node_modules symlink, and the ai-agent stub.

## lint
`ESLINT_USE_FLAT_CONFIG=false npx eslint` printed "File ignored by default" because the worktree path contains the dot-folder
`.claude/`, which ESLint ignores by default. Use `--no-ignore --ignore-pattern 'vendor/postmill/**'` (or lint from a checkout outside a dot-folder).
Linting the 456 .ts/.tsx/.js files changed vs origin/main: 107 errors, 122 warnings. Errors: no-explicit-any 64,
react-hooks/rules-of-hooks 20 (all in PersonalizationModal.tsx, lines 1367-1471 and 3800), no-children-prop 8, no-unescaped-entities 7,
ban-ts-comment 3, prefer-const 3, display-name 1, jsx-key 1 (templates/designs/batch3h/RotatingCarouselDesign.tsx:91).
