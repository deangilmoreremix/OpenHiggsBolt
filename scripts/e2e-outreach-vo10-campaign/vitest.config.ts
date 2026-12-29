// Vitest config for the VO-10 campaign verification stages (node side). It reuses the repo's own aliases and setup and REPLACES the file list (a merge would add to the repo-wide list).
import { defineConfig } from 'vitest/config'
import base from '../../vitest.config'

export default defineConfig({ ...(base as object), test: { ...((base as any).test || {}), include: ['scripts/e2e-outreach-vo10-campaign/**/*.vt.test.{ts,tsx,js,jsx}'], exclude: ['**/node_modules/**'], testTimeout: 3_600_000, hookTimeout: 600000 } })
