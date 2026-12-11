#!/usr/bin/env node
/**
 * Publishes each Motion Director recipe's source as plain text, so the browser can send it to the
 * shot-adapter agent (the model rewrites a recipe for the person's site, as upstream's coding agent
 * does). Output: `public/motion-studio/sources/<Stem>.tsx.txt`, the recipe's shot card in full as
 * `<Stem>.card.md` (upstream's agent reads the card before it edits the shot), and `index.json` ({ Stem: bytes }).
 * Legacy recipes are skipped. Run by `prebuild`; the output is generated, not committed.
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve('src/apps/motion-director/demosrc')
const OUT = path.resolve('public/motion-studio/sources')
const CARDS = path.resolve('.claude/skills/video-shotcraft/references/shots')
// The English translation of the cards (docs/video-shotcraft-en), used when it exists.
const CARDS_EN = path.resolve('docs/video-shotcraft-en/references/shots')

const files = []
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (!['_fixtures', '_generated', '_legacy', '_textures'].includes(e.name)) walk(p)
    } else if (e.name.endsWith('.tsx')) files.push(p)
  }
}
walk(ROOT)

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })
const factsSource = fs.readFileSync(path.resolve('src/apps/motion-director/demosrc/_generated/shotFacts.ts'), 'utf8')
/** The generated facts of a recipe as readable text ("" when it has none). */
const shotFactsOf = (stem) => {
  const m = factsSource.match(new RegExp(`\\n "${stem}": \\{([\\s\\S]*?)\\n \\}`))
  return m ? m[1].split('\n').map((l) => l.trim()).filter(Boolean).join('\n') : ''
}
const stubbed = []
const index = {}
let cards = 0
for (const file of files.sort()) {
  const stem = path.basename(file, '.tsx')
  if (!new RegExp(`export\\s+(?:const|function)\\s+${stem}\\b`).test(fs.readFileSync(file, 'utf8'))) continue
  const text = fs.readFileSync(file, 'utf8')
  if (text.length > 60_000) continue
  fs.writeFileSync(path.join(OUT, `${stem}.tsx.txt`), text)
  index[stem] = text.length
  // demosrc/<category>/<slug>/<Stem>.tsx <-> references/shots/<category>/<slug>.md
  const rel = path.relative(ROOT, path.dirname(file)).split(path.sep)
  const english = path.join(CARDS_EN, `${rel.join('/')}.md`)
  const card = fs.existsSync(english) ? english : path.join(CARDS, `${rel.join('/')}.md`)
  if (rel.length === 2 && fs.existsSync(card)) {
    fs.copyFileSync(card, path.join(OUT, `${stem}.card.md`))
    cards++
  } else if (rel.length === 2) {
    // No shot card file upstream for this recipe: publish what the build knows (its generated facts), so the adapter
    // still reads a card, and say so. The build never ships a recipe with no card at all.
    const facts = shotFactsOf(stem)
    fs.writeFileSync(path.join(OUT, `${stem}.card.md`), `---\nname: ${rel[1]}\n---\n（no upstream card file; generated from the build's shot facts）\n\n${facts}\n`)
    cards++
    stubbed.push(stem)
  }
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index))
console.log(`gen-demo-sources: ${Object.keys(index).length} recipes, ${cards} shot cards${stubbed.length ? ` (${stubbed.length} generated from shot facts: ${stubbed.join(', ')})` : ''}`)

// The film's runtime for the "Download Remotion project" zip: every file the main composition
// imports (found by esbuild's import graph), as text, at its repo path. `@/x` imports are turned
// into relative paths so the unpacked project needs no path alias. The package versions are this
// app's. Output: `runtime.json` ({ files: { path: text }, deps: { name: version } }), fetched only
// when someone downloads a project.
{
  const { createRequire } = await import('node:module')
  const requireFromRoot = createRequire(path.resolve('package.json'))
  const esbuild = createRequire(requireFromRoot.resolve('tsx/package.json'))('esbuild')
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'))
  const NPM = ['remotion', '@remotion/media', '@remotion/motion-blur', '@remotion/zod-types', 'zod', 'react', 'react-dom', 'typescript', 'zustand']
  const result = await esbuild.build({
    entryPoints: [path.resolve('src/apps/motion-director/preview/Composition.tsx')],
    bundle: true,
    write: false,
    metafile: true,
    platform: 'browser',
    format: 'esm',
    alias: { '@': path.resolve('src') },
    external: [...NPM, '@remotion/*', 'react/*', 'three', '@react-three/*'],
    loader: Object.fromEntries(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.css', '.woff2', '.ttf', '.otf', '.mp3', '.wav', '.mp4'].map((e) => [e, 'empty'])),
    logLevel: 'error',
  })
  const files = {}
  const deps = {}
  const all = { ...pkg.dependencies, ...pkg.devDependencies }
  for (const [input, info] of Object.entries(result.metafile.inputs)) {
    for (const imp of info.imports) {
      if (!imp.external) continue
      const name = imp.path.startsWith('@') ? imp.path.split('/').slice(0, 2).join('/') : imp.path.split('/')[0]
      if (all[name]) deps[name] = all[name]
    }
    if (!input.startsWith('src/')) continue
    let text = fs.readFileSync(path.resolve(input), 'utf8')
    text = text.replace(/(from\s+|import\s*\(\s*|import\s+)(['"])@\/([^'"]+)\2/g, (_, lead, q, rest) => {
      let rel = path.relative(path.dirname(input), path.join('src', rest)).split(path.sep).join('/')
      if (!rel.startsWith('.')) rel = `./${rel}`
      return `${lead}${q}${rel}${q}`
    })
    files[input] = text
  }
  // esbuild drops type-only imports, so the files they name (types.ts and the like) are added by following
  // every relative import of the collected files, until nothing new is found.
  const resolveRel = (from, spec) => {
    const base = path.join(path.dirname(from), spec)
    for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}.json`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
      if (fs.existsSync(path.resolve(c)) && fs.statSync(path.resolve(c)).isFile()) return c.split(path.sep).join('/')
    }
    return null
  }
  for (let grew = true; grew; ) {
    grew = false
    for (const [file, text] of Object.entries(files)) {
      for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const hit = resolveRel(file, m[1])
        if (!hit || files[hit] || /\.(png|jpe?g|webp|svg|css|woff2|ttf|otf|mp3|wav|mp4)$/.test(hit)) continue
        files[hit] = fs.readFileSync(path.resolve(hit), 'utf8').replace(/(from\s+|import\s*\(\s*|import\s+)(['"])@\/([^'"]+)\2/g, (_, lead, q, rest) => {
          let rel = path.relative(path.dirname(hit), path.join('src', rest)).split(path.sep).join('/')
          if (!rel.startsWith('.')) rel = `./${rel}`
          return `${lead}${q}${rel}${q}`
        })
        grew = true
      }
    }
  }
  for (const n of NPM) if (all[n] && !deps[n]) deps[n] = all[n]
  fs.writeFileSync(path.join(OUT, 'runtime.json'), JSON.stringify({ entry: 'src/apps/motion-director/preview/Composition.tsx', files, deps }))
  console.log(`gen-demo-sources: film runtime ${Object.keys(files).length} files, ${Object.keys(deps).length} packages`)
}
