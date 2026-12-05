#!/usr/bin/env node
/**
 * Build artifact verifier — runs as `postbuild` so an incomplete or broken
 * Next.js build FAILS the build and can never be published.
 *
 * Why this exists:
 *   A CLI deploy of a stale/partial `.next` directory publishes raw server
 *   output as a static site. Every route then returns 404 because there are
 *   no prerendered pages and no Netlify Functions. This script asserts the
 *   artifact actually contains the routes the product depends on, so the
 *   failure happens at build time (loud, local) instead of at runtime
 *   (silent, in production).
 *
 * Exit code 0 = artifact is complete and safe to publish.
 * Exit code 1 = artifact is missing critical routes — do not deploy.
 */

import { existsSync, statSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const NEXT = join(ROOT, '.next')

const failures = []
const warnings = []

function requirePath(label, relPath) {
  const abs = join(NEXT, relPath)
  if (!existsSync(abs)) {
    failures.push(`${label}: missing ${relPath}`)
    return false
  }
  try {
    if (statSync(abs).size === 0) {
      failures.push(`${label}: ${relPath} exists but is empty (0 bytes) — build was interrupted?`)
      return false
    }
  } catch {
    failures.push(`${label}: ${relPath} is not readable`)
    return false
  }
  return true
}

// ── 1. Core build outputs ────────────────────────────────────────────────────
requirePath('build id', 'BUILD_ID')
requirePath('server runtime', 'server/webpack-runtime.js')
requirePath('app path manifest', 'server/app-paths-manifest.json')
requirePath('middleware bundle', 'server/middleware.js')

// ── 2. Critical product routes (these 404'ed in production after the bad
//       CLI deploy — the exact routes the release smoke tests cover) ────────
const CRITICAL_ROUTES = [
  { label: 'Landing page /', path: 'server/app/page.js' },
  { label: '/personalization-demo', path: 'server/app/personalization-demo/page.js' },
  { label: '/studio', path: 'server/app/studio/[[...slug]]/page.js' },
  { label: '/sign-in', path: 'server/app/sign-in/[[...rest]]/page.js' },
  { label: 'API /api/personalization/find-businesses', path: 'server/app/api/personalization/find-businesses/route.js' },
  { label: 'API /api/personalization/discover-assets', path: 'server/app/api/personalization/discover-assets/route.js' },
  { label: 'API /api/v1/[...slug]', path: 'server/app/api/v1/[...slug]/route.js' },
  { label: 'API /api/api/v1/[[...path]]', path: 'server/app/api/api/v1/[[...path]]/route.js' },
  { label: 'API /api/webhooks/clerk', path: 'server/app/api/webhooks/clerk/route.js' },
  { label: 'API /api/stripe/checkout', path: 'server/app/api/stripe/checkout/route.js' },
]

for (const route of CRITICAL_ROUTES) {
  requirePath(route.label, route.path)
}

// ── 3. Route manifest sanity ────────────────────────────────────────────────
const manifestPath = join(NEXT, 'server/app-paths-manifest.json')
if (existsSync(manifestPath)) {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const keys = Object.keys(manifest)
    if (!keys.includes('/')) {
      failures.push('app-paths-manifest.json: root route "/" is not registered')
    }
    if (!keys.includes('/personalization-demo')) {
      failures.push('app-paths-manifest.json: "/personalization-demo" is not registered')
    }
    const apiKeys = keys.filter((k) => k.startsWith('/api/'))
    if (apiKeys.length < 10) {
      warnings.push(`app-paths-manifest.json: only ${apiKeys.length} API routes registered — expected many more`)
    }
  } catch (err) {
    failures.push(`app-paths-manifest.json is not valid JSON: ${err.message}`)
  }
} else {
  failures.push('app-paths-manifest.json: missing — build did not complete')
}

// ── 4. Client assets ────────────────────────────────────────────────────────
// The Netlify Next.js plugin needs these to emit the static asset layer.
// A missing static dir usually means the build was killed mid-way.
if (!existsSync(join(NEXT, 'static'))) {
  warnings.push('.next/static is missing — client assets may not be published (build may have been interrupted)')
}

// ── 5. Required server-side functions (Netlify Functions are generated from
//       these route bundles by @netlify/plugin-nextjs) ───────────────────────
const functionRoutes = CRITICAL_ROUTES.filter((r) => r.label.startsWith('API '))
const missingFunctions = functionRoutes.filter((r) => !existsSync(join(NEXT, r.path)))
if (missingFunctions.length) {
  failures.push(
    `Required server-side functions missing from the artifact: ${missingFunctions
      .map((m) => m.label)
      .join(', ')}`
  )
}

// ── Report ──────────────────────────────────────────────────────────────────
if (warnings.length) {
  console.log('\n[verify-build-artifact] WARNINGS')
  for (const w of warnings) console.log(`  - ${w}`)
}

if (failures.length) {
  console.error('\n[verify-build-artifact] FAILED — artifact is incomplete, DO NOT DEPLOY')
  for (const f of failures) console.error(`  - ${f}`)
  console.error('')
  process.exit(1)
}

console.log(`[verify-build-artifact] PASS — ${CRITICAL_ROUTES.length} critical routes present in .next`)
