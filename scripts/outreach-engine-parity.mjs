#!/usr/bin/env node
// Keeps the Video Outreach bundle's copy of the personalized-thumbnail engine from silently drifting away from the authoritative one.
//
//   AUTHORITATIVE: components/social-publishing/thumbnail/designer/personalized/            (the host designer; edit here first)
//   BUNDLE COPY:   apps/video-outreach/src/features/personalization/components/social-publishing/thumbnail/designer/personalized/
//   OPTIONAL:      REMIX_NEW_EDITOR=/path/to/remix-new-editor  also checks that repo's copy has the same 30 template ids, in the same order.
//
//   node scripts/outreach-engine-parity.mjs          check (exit 1 on drift)       npm run check:outreach-engine
//   node scripts/outreach-engine-parity.mjs --sync   copy the shared files over     (only SHARED_FILES; adapters are never overwritten)
//
// Two kinds of files:
//  - SHARED_FILES are plain logic (templates, data, scoring, saved designs). They must match the authoritative copy, apart from the import lines in
//    IMPORT_REWRITES, which point at the bundle's own modules.
//  - ADAPTER_FILES differ ON PURPOSE (the bundle has no local MediaPipe model, uses its own GIF encoder and URL sanitizer, and has no account sync).
//    They are listed so a new, unlisted difference fails the check; changing one needs the same change made by hand in the other copy.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const REL = 'components/social-publishing/thumbnail/designer/personalized'
const AUTH = path.join(root, REL)
const BUNDLE = path.join(root, 'apps/video-outreach/src/features/personalization', REL)
const REMIX = process.env.REMIX_NEW_EDITOR ? path.join(process.env.REMIX_NEW_EDITOR, 'src/features/personalization', REL) : ''

const SHARED_FILES = ['templates.ts', 'compile.ts', 'looks.ts', 'recommend.ts', 'resize.ts', 'gifPlan.ts', 'playButton.ts', 'brandFont.ts', 'templateFonts.ts', 'faceZones.ts', 'abTest.ts', 'batchQueue.ts', 'exportHistory.ts', 'data.ts', 'quality.ts', 'savedDesigns.ts', 'outreachBridge.ts']
// Files that exist only in the authoritative copy, or differ by design (see the header).
const ADAPTER_FILES = ['emailHtml.ts', 'exportMedia.ts', 'framePick.ts', 'videoFrames.ts', 'qr.ts', 'index.ts', 'cloudDesigns.ts', 'safeUrl.ts', 'tips.ts', 'useTemplateFonts.ts', 'cloudClient.ts', 'branding.ts', 'annotations.ts', 'motionRegistry.ts', 'projectDiff.ts', 'exportMp4.ts', 'exportMp4.test.ts']
// The authoritative import line -> the lines the bundle copy uses instead.
const IMPORT_REWRITES = {
  'data.ts': [[
    "import { resolveToken, resolveTokensInText, TOKEN_PATTERN } from '../../../../../src/components/personalize/tokenSchema.js'",
    "// @ts-expect-error plain JS module\nimport { resolveToken, resolveTokensInText, TOKEN_PATTERN } from '../../../../../../../components/personalize/tokenSchema.js'",
  ]],
}
const norm = (file, text) => (IMPORT_REWRITES[file] || []).reduce((t, [from, to]) => t.split(from).join(to), text)

export function templateIds(dir) {
  const src = fs.readFileSync(path.join(dir, 'templates.ts'), 'utf8')
  return [...src.matchAll(/T\(\{ id: '([a-z0-9-]+)'/g)].map((m) => m[1])
}

export function check({ sync = false } = {}) {
  const problems = []
  const read = (dir, f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : null)
  for (const f of SHARED_FILES) {
    const a = read(AUTH, f); const b = read(BUNDLE, f)
    if (a == null) { problems.push(`${f}: missing from the authoritative copy`); continue }
    const want = norm(f, a)
    if (b === want) continue
    if (sync) { fs.writeFileSync(path.join(BUNDLE, f), want); console.log(`synced ${f}`) } else problems.push(`${f}: the bundle copy differs from the authoritative copy (run: node scripts/outreach-engine-parity.mjs --sync)`)
  }
  const known = new Set([...SHARED_FILES, ...ADAPTER_FILES])
  for (const dir of [AUTH, BUNDLE]) for (const f of fs.readdirSync(dir)) {
    if (!/\.(ts|tsx|js)$/.test(f) || known.has(f)) continue
    problems.push(`${f}: not listed in SHARED_FILES or ADAPTER_FILES (${path.relative(root, dir)}). Decide which it is.`)
  }
  const ids = templateIds(AUTH); const bundleIds = templateIds(BUNDLE)
  if (ids.length !== 30) problems.push(`the authoritative copy has ${ids.length} template ids, expected 30`)
  if (new Set(ids).size !== ids.length) problems.push('the authoritative template ids are not unique')
  if (JSON.stringify(ids) !== JSON.stringify(bundleIds)) problems.push(`the bundle's template ids differ from the authoritative ones (${bundleIds.length} vs ${ids.length})`)
  if (REMIX) {
    if (!fs.existsSync(REMIX)) problems.push(`REMIX_NEW_EDITOR copy not found at ${REMIX}`)
    else { const r = templateIds(REMIX); if (JSON.stringify(r) !== JSON.stringify(ids)) problems.push(`remix-new-editor has ${r.length} template ids; they differ from the authoritative ${ids.length}`) }
  }
  return { problems, templates: ids.length }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { problems, templates } = check({ sync: process.argv.includes('--sync') })
  if (problems.length) { console.error(`Personalized-thumbnail engine parity FAILED (${problems.length}):\n - ${problems.join('\n - ')}`); process.exit(1) }
  console.log(`Personalized-thumbnail engine parity OK: ${templates} templates, ${SHARED_FILES.length} shared files identical${REMIX ? ', remix-new-editor ids match' : ''}.`)
}
