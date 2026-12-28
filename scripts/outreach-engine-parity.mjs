#!/usr/bin/env node
// Keeps the Video Outreach bundle's copy of the thumbnail designer engine from silently drifting away from the authoritative one.
//
//   AUTHORITATIVE: components/social-publishing/thumbnail/designer/                 (the host designer; edit here first)
//                  components/social-publishing/thumbnail/designer/personalized/
//   BUNDLE COPY:   apps/video-outreach/src/features/personalization/<same path>
//   OPTIONAL:      REMIX_NEW_EDITOR=/path/to/remix-new-editor  also checks that repo's copy has the same 30 template ids, in the same order.
//
//   node scripts/outreach-engine-parity.mjs                  check (exit 1 on drift)             npm run check:outreach-engine
//   node scripts/outreach-engine-parity.mjs --sync           rewrite SHARED and ADAPTER_PATCH files from the host
//   node scripts/outreach-engine-parity.mjs --update-patches regenerate the adapter patches from the bundle files as they are now
//
// EVERY .ts/.tsx file in both folders (the __tests__ folders aside; tests run from the host) must be listed below as one of:
//  - SHARED       the bundle file is byte-identical to the host file after the mechanical rewrites in forBundle() (import aliases, plain-JS
//                 import paths, and the lime<->cyan colour swap: the studio is written lime and recoloured cyan by apps/video-outreach/vite.config.mjs).
//  - ADAPTER_PATCH differs ON PURPOSE. The difference is kept as a patch in scripts/outreach-engine-adapters/<name>.diff and the bundle file must
//                 equal patch(forBundle(host)). If the host changes a line the patch touches, the check fails and the adapter is reconciled by hand.
//  - BUNDLE_ONLY  exists only in the bundle (a stand-in for something the host does differently).
//  - HOST_ONLY    exists only in the host, with the reason it is not in the bundle.
// A file that is in neither folder's list fails the check, so a new engine file cannot be added to one copy and forgotten in the other.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const REL = 'components/social-publishing/thumbnail/designer'
const BUNDLE_BASE = path.join(root, 'apps/video-outreach/src/features/personalization')
const ADAPTER_DIR = path.join(root, 'scripts/outreach-engine-adapters')
const REMIX = process.env.REMIX_NEW_EDITOR ? path.join(process.env.REMIX_NEW_EDITOR, 'src/features/personalization', REL, 'personalized') : ''

/** Files directly in designer/ (paths are relative to designer/; personalized/ files are prefixed "personalized/"). */
export const SHARED = [
  // engine
  'model.ts', 'render.ts', 'measure.ts', 'coverFit.ts', 'exportImage.ts', 'designerAssets.ts', 'pictureTools.ts', 'canvasSurface.ts', 'cropMath.ts', 'groupOps.ts', 'layerOps.ts', 'snapGuides.ts',
  // panels the bundle mounts unchanged
  'BackgroundControls.tsx', 'BrandControls.tsx', 'BulkPanel.tsx', 'CropTool.tsx', 'DesignerStage.tsx', 'ExportPanel.tsx', 'Inspector.tsx', 'LayerPanel.tsx', 'MyTemplates.tsx', 'PersonalizePanel.tsx',
  'PictureTools.tsx', 'PlayButtonPanel.tsx', 'QualityPanel.tsx', 'SavedDesignsPanel.tsx', 'TemplateLibrary.tsx', 'VideoFramesPanel.tsx', 'WebsitePictures.tsx', 'designerUi.tsx',
  // personalized/
  ...['abTest', 'annotationMotion', 'annotations', 'assetPrefs', 'assetScope', 'batchQueue', 'brandColor', 'brandFont', 'brandKit', 'brandPresets', 'branding', 'bulk', 'bulkJobs', 'cloudDesigns', 'compile', 'customTemplates',
    'data', 'deviceFrames', 'exportHistory', 'exportMp4', 'faceZones', 'favoritesSync', 'fieldText', 'framePick', 'gifPlan', 'index', 'looks', 'motionRegistry', 'outreachBridge', 'playButton', 'projectDiff', 'quality',
    'recommend', 'renderWorker', 'resize', 'savedDesigns', 'shortlist', 'siteScan', 'templateFonts', 'templatePreview', 'templates', 'tips', 'useTemplateFonts', 'videoFrames', 'websiteDiscovery', 'workerRender',
  ].map((n) => `personalized/${n}.ts`),
]
/** Host modules from src/shared/ that the shared designer files import through @ohb/shared; the bundle keeps a byte-identical vendored copy (src/shared/<name> -> <bundle>/shared/<name>). */
export const VENDORED_SHARED = ['personalization/backgroundRemoval/loadImageBlob.ts']
export const ADAPTER_PATCH = {
  'ThumbnailDesigner.tsx': 'the bundle hosts the designer inside Video Outreach: no visual-asset-tools disclosure (host-only bizintel component), optional `graphics`/`compact` props, and the saved-designs remote is the bundle client',
  'EditRegionPanel.tsx': 'the bundle talks to its own refine endpoint with the Images 2.6 native markup layer (@ohb/lib/openaiImageOptions)',
  'personalized/emailHtml.ts': 'the bundle sanitises URLs with its own lib/security.js instead of the host safeUrl.ts',
  'personalized/exportMedia.ts': 'the bundle encodes GIFs with its own lib/outreach/thumbnail.js encoder instead of the host gifClient',
  'personalized/qr.ts': 'the qrcode package ships no types in the bundle build',
  'libraryPictures.ts': 'the bundle lists pictures from its own asset library (lib/assetLibrary.js, as the signed-in caller) instead of the host Video Pages library reader',
}
export const BUNDLE_ONLY = {
  'personalized/cloudClient.ts': 'the bundle signs designs in with its own Supabase client (lib/supabase.js); the host does this in its own account layer',
}
export const HOST_ONLY = {
  'personalized/safeUrl.ts': 'the bundle uses lib/security.js (see emailHtml.ts)',
  'personalized/exportMp4.test.ts': 'a test; tests run from the host',
}

// The studio is written lime and recoloured cyan at build time (vite.config.mjs RECOLOUR); the host source is already cyan, so keep the bundle copy lime.
const LIME = [[/#22d3ee/gi, '#d9ff00'], [/#06b6d4/gi, '#c4e600'], [/#67e8f9/gi, '#e5ff4d'], [/34,\s*211,\s*238\b/g, '217,255,0'], [/6,\s*182,\s*212\b/g, '196,230,0']]
const PLAIN_JS = "// @ts-expect-error plain JS module\n"
/** The mechanical rewrites that turn a host file into what the bundle copy should contain. */
export function forBundle(file, text) {
  let t = text
    .replace(/((?:from|import\()\s*)'@\/(?:src\/)?shared\//g, "$1'@ohb/shared/").replace(/((?:from|import\()\s*)'@\/lib\//g, "$1'@ohb/lib/")
    .replace(/((?:from|import\()\s*)'(?:\.\.\/)+src\/shared\//g, "$1'@ohb/shared/")
  if (file.startsWith('personalized/')) {
    // Plain-JS modules of the studio: five folders up in the host (src/...), seven in the bundle (src/ is next to features/).
    t = t.replace(/^(import [^\n]* from )'(?:\.\.\/){5}src\/((?:components|lib)\/[^']+\.js)'/gm, `${PLAIN_JS}$1'../../../../../../../$2'`)
      .replace(/^(import [^\n]* from )'@vo\/(lib\/[^']+\.js)'/gm, `${PLAIN_JS}$1'../../../../../../../$2'`)
  } else {
    // Panels in designer/ itself: six folders up reaches the bundle's src/.
    t = t.replace(/^(import [^\n]* from )'@vo\/(lib\/[^']+\.js)'/gm, `${PLAIN_JS}$1'../../../../../../$2'`)
  }
  for (const [from, to] of LIME) t = t.replace(from, to)
  return t
}

const listFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f)) : [])
const rel = (dir, f) => (dir.endsWith('personalized') ? `personalized/${f}` : f)
const hostPath = (f) => path.join(root, REL, f)
const bundlePath = (f) => path.join(BUNDLE_BASE, REL, f)
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null)
const patchPath = (f) => path.join(ADAPTER_DIR, `${f.replace(/\//g, '__')}.diff`)

function applyPatch(f, base) {
  const pp = patchPath(f)
  if (!fs.existsSync(pp)) return { error: `no adapter patch at ${path.relative(root, pp)} (run: node scripts/outreach-engine-parity.mjs --update-patches)` }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-parity-'))
  try {
    const target = path.join(tmp, 'target'); fs.writeFileSync(target, base)
    execFileSync('patch', ['--quiet', '--no-backup-if-mismatch', '-s', target, pp], { stdio: 'pipe' })
    return { text: fs.readFileSync(target, 'utf8') }
  } catch (e) {
    return { error: `the adapter patch no longer applies cleanly to the host file (${String(e.stdout || e.message).split('\n')[0]}); reconcile by hand, then --update-patches` }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}

export function templateIds(dir) {
  const src = fs.readFileSync(path.join(dir, 'templates.ts'), 'utf8')
  return [...src.matchAll(/T\(\{ id: '([a-z0-9-]+)'/g)].map((m) => m[1])
}

export function check({ sync = false } = {}) {
  const problems = []
  const hostFiles = [...listFiles(path.join(root, REL)), ...listFiles(path.join(root, REL, 'personalized')).map((f) => `personalized/${f}`)]
  const bundleFiles = [...listFiles(path.join(BUNDLE_BASE, REL)), ...listFiles(path.join(BUNDLE_BASE, REL, 'personalized')).map((f) => `personalized/${f}`)]
  const known = new Set([...SHARED, ...Object.keys(ADAPTER_PATCH), ...Object.keys(BUNDLE_ONLY), ...Object.keys(HOST_ONLY)])
  for (const f of new Set([...hostFiles, ...bundleFiles])) if (!known.has(f)) problems.push(`${f}: not classified in outreach-engine-parity.mjs (SHARED, ADAPTER_PATCH, BUNDLE_ONLY or HOST_ONLY). Decide which it is.`)
  for (const f of SHARED) {
    const a = read(hostPath(f)); const b = read(bundlePath(f))
    if (a == null) { problems.push(`${f}: SHARED but missing from the host designer`); continue }
    const want = forBundle(f, a)
    if (b === want) continue
    if (sync) { fs.mkdirSync(path.dirname(bundlePath(f)), { recursive: true }); fs.writeFileSync(bundlePath(f), want); console.log(`synced ${f}`) } else problems.push(`${f}: the bundle copy differs from the host (run: node scripts/outreach-engine-parity.mjs --sync)`)
  }
  for (const v of VENDORED_SHARED) {
    const a = read(path.join(root, 'src/shared', v)); const bp = path.join(BUNDLE_BASE, 'shared', v); const b = read(bp)
    if (a == null) { problems.push(`src/shared/${v}: VENDORED_SHARED but missing from the host`); continue }
    if (a === b) continue
    if (sync) { fs.mkdirSync(path.dirname(bp), { recursive: true }); fs.writeFileSync(bp, a); console.log(`synced shared/${v}`) } else problems.push(`shared/${v}: the vendored copy differs from src/shared/${v} (run --sync)`)
  }
  for (const f of Object.keys(ADAPTER_PATCH)) {
    const a = read(hostPath(f)); const b = read(bundlePath(f))
    if (a == null || b == null) { problems.push(`${f}: ADAPTER_PATCH file missing from the ${a == null ? 'host' : 'bundle'}`); continue }
    const r = applyPatch(f, forBundle(f, a))
    if (r.error) { problems.push(`${f}: ${r.error}`); continue }
    if (r.text === b) continue
    if (sync) { fs.writeFileSync(bundlePath(f), r.text); console.log(`synced ${f} (host + adapter patch)`) } else problems.push(`${f}: the bundle copy is not the host file plus its adapter patch (host changed, or the bundle was edited: --sync, or --update-patches if the bundle edit is intended)`)
  }
  for (const f of Object.keys(BUNDLE_ONLY)) if (read(bundlePath(f)) == null) problems.push(`${f}: BUNDLE_ONLY but missing from the bundle`)
  for (const f of Object.keys(HOST_ONLY)) if (read(hostPath(f)) == null) problems.push(`${f}: HOST_ONLY but missing from the host`)
  const ids = templateIds(path.join(root, REL, 'personalized')); const bundleIds = templateIds(path.join(BUNDLE_BASE, REL, 'personalized'))
  if (ids.length !== 30) problems.push(`the authoritative copy has ${ids.length} template ids, expected 30`)
  if (new Set(ids).size !== ids.length) problems.push('the authoritative template ids are not unique')
  if (JSON.stringify(ids) !== JSON.stringify(bundleIds)) problems.push(`the bundle's template ids differ from the authoritative ones (${bundleIds.length} vs ${ids.length})`)
  if (REMIX) {
    if (!fs.existsSync(REMIX)) problems.push(`REMIX_NEW_EDITOR copy not found at ${REMIX}`)
    else { const r = templateIds(REMIX); if (JSON.stringify(r) !== JSON.stringify(ids)) problems.push(`remix-new-editor has ${r.length} template ids; they differ from the authoritative ${ids.length}`) }
  }
  return { problems, templates: ids.length, shared: SHARED.length, adapters: Object.keys(ADAPTER_PATCH).length }
}

/** Regenerates scripts/outreach-engine-adapters/*.diff from the bundle files as they stand (use after editing an adapter file on purpose). */
function updatePatches() {
  fs.mkdirSync(ADAPTER_DIR, { recursive: true })
  for (const f of Object.keys(ADAPTER_PATCH)) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-parity-'))
    try {
      const base = path.join(tmp, 'target'); fs.writeFileSync(base, forBundle(f, fs.readFileSync(hostPath(f), 'utf8')))
      let out = ''
      try { execFileSync('diff', ['-u', '--label', 'a', '--label', 'b', base, bundlePath(f)], { stdio: 'pipe' }) } catch (e) { if (e.status === 1) out = String(e.stdout); else throw e }
      if (out) { fs.writeFileSync(patchPath(f), out); console.log(`wrote ${path.relative(root, patchPath(f))}`) } else if (fs.existsSync(patchPath(f))) { fs.rmSync(patchPath(f)); console.log(`${f}: no difference left; remove it from ADAPTER_PATCH`) }
    } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--update-patches')) updatePatches()
  const { problems, templates, shared, adapters } = check({ sync: process.argv.includes('--sync') })
  if (problems.length) { console.error(`Thumbnail designer engine parity FAILED (${problems.length}):\n - ${problems.join('\n - ')}`); process.exit(1) }
  console.log(`Thumbnail designer engine parity OK: ${templates} templates, ${shared} shared files identical, ${adapters} adapters match their patches${REMIX ? ', remix-new-editor ids match' : ''}.`)
}
