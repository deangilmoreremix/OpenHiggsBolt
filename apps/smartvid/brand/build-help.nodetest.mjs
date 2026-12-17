// Run: node --test apps/smartvid/brand/build-help.nodetest.mjs
// The Help site must build, every page must be reachable from the menu, every internal link must land on a built page,
// and nothing may send people to upstream's website or tracker.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { buildHelp } from './build-help.mjs'
const brand = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'brand.json'), 'utf8'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'svd-help-'))
const urls = buildHelp(out)
const BASE = brand.help.path + '/'
const file = (url) => path.join(out, url.slice(BASE.length), 'index.html')
const page = (url) => fs.readFileSync(file(url), 'utf8')

test('builds every page with a title and the brand name', () => {
  assert.ok(urls.length >= 10)
  for (const url of urls) {
    const html = page(url)
    assert.match(html, /<title>[^<]+<\/title>/)
    assert.ok(html.includes(brand.name))
    assert.ok(html.includes(`href="${url}"`), `${url} is in the menu`)
  }
})

test('internal links resolve to built pages', () => {
  for (const url of urls) {
    for (const [, href] of page(url).matchAll(/<main>[\s\S]*?<\/main>/g).flatMap((m) => [...m[0].matchAll(/href="([^"#]+)"/g)])) {
      if (/^(https?:|mailto:)/.test(href)) continue
      const target = new URL(href, `https://x${url}`).pathname
      assert.ok(fs.existsSync(file(target)), `${url} links to missing ${href}`)
    }
  }
})

test('no page links to upstream or its tracker', () => {
  for (const url of urls) {
    const html = page(url)
    assert.doesNotMatch(html, /vidbee\.org/i, url)
    assert.doesNotMatch(html, /github\.com\/nexmoe/i, url)
  }
})

test('the app links only to built Help pages and never to vidbee.org', () => {
  const root = path.resolve(import.meta.dirname, '..')
  // Dead code that is never reached in this app (analytics, upstream cloud sign-in) keeps its original origin.
  const DEAD = /(desktop-analytics|auth-client|ai-model|ai-prompt-runner)\.ts$|\/lib\/url\.ts$/
  const files = []
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'out-web', 'dist', 'locales', 'host', '.output', '.wxt'].includes(e.name)) continue
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(tsx?|md)$/.test(e.name) && !/\.test\.|nodetest/.test(e.name)) files.push(p)
    }
  }
  for (const d of ['apps/desktop/src', 'apps/web/src', 'packages']) walk(path.join(root, d))
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8')
    if (!DEAD.test(f)) assert.doesNotMatch(text, /vidbee\.org/i, path.relative(root, f))
    for (const [, href] of text.matchAll(new RegExp(`${BASE}[a-z-]*/?`, 'g')).map((m) => [m[0], m[0]])) {
      const url = href.endsWith('/') ? href : `${href}/`
      assert.ok(url === BASE || fs.existsSync(file(url)), `${path.relative(root, f)} links to missing ${href}`)
    }
  }
})
