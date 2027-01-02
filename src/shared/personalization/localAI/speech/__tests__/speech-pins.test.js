import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// Voice files must come from a fixed Hugging Face commit and CDN scripts must name a version, so a moving branch can never change a voice that was tested.
const root = path.resolve(__dirname, '..')
const walk = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '__tests__' || e.name === 'node_modules') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out); else if (/\.(js|mjs|ts|tsx)$/.test(e.name)) out.push(p)
  }
  return out
}
const files = walk(root).map((f) => ({ f: path.relative(root, f), text: fs.readFileSync(f, 'utf8') }))
const VOICE_HOSTS = /huggingface\.co\/(diffusionstudio|rhasspy|csukuangfj|Supertone)\/[\w.-]+\/resolve\/([\w.-]+)/g

describe('speech dependency pins', () => {
  it('fetches every voice file from a 40-character commit, never a moving branch', () => {
    const found = files.flatMap(({ f, text }) => [...text.matchAll(VOICE_HOSTS)].map((m) => ({ f, rev: m[2] })))
    expect(found.length).toBeGreaterThan(0)
    expect(found.filter((x) => !/^[0-9a-f]{40}$/.test(x.rev))).toEqual([])
  })
  it('pins Piper voices to the tested revision', () => {
    const vits = files.find((x) => x.f.endsWith('vendor/piper/vits-web.js')).text
    expect(vits).toContain('diffusionstudio/piper-voices/resolve/840e38a7e26d813bd6221b78cfbaefa3585b3f71')
  })
  it('names a version in every CDN script address', () => {
    const cdn = files.flatMap(({ f, text }) => [...text.matchAll(/https:\/\/(?:cdn\.jsdelivr\.net\/npm\/|cdnjs\.cloudflare\.com\/ajax\/libs\/|unpkg\.com\/)[^"'`\s]+/g)].map((m) => ({ f, url: m[0] })))
    expect(cdn.filter((c) => !/@\d+\.\d+\.\d+|\/\d+\.\d+\.\d+\/|\$\{/.test(c.url))).toEqual([])
  })
})
