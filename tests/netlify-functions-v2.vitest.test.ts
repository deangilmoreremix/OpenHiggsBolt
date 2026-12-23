import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { toResponse, toV1Event, v2 } from '../netlify/functions/_shared/v2.cjs'

/**
 * Every Netlify function must be a v2 function. A v1 (Lambda-compatibility) function makes Netlify send all of
 * the site's environment variables through AWS Lambda's 4 KB limit, and once they grew past it every production
 * deploy failed ("Your environment variables exceed the 4KB limit imposed by AWS Lambda"). Netlify treats a
 * function as v2 when it has a default export and no named `handler` export (zip-it-and-ship-it in_source_config).
 */
const DIR = path.resolve('netlify/functions')
const functionFiles = fs
  .readdirSync(DIR, { withFileTypes: true })
  .filter((e) => e.isFile() && /\.(?:js|cjs|mjs|ts|mts)$/.test(e.name))
  .map((e) => e.name)

describe('Netlify functions are all v2 (no AWS Lambda 4 KB environment limit)', () => {
  it('finds the functions', () => {
    expect(functionFiles.length).toBeGreaterThan(40)
  })

  it.each(functionFiles)('%s has a default export and no named handler export', (file) => {
    const src = fs.readFileSync(path.join(DIR, file), 'utf8')
    expect(src, 'named `handler` export (makes it v1)').not.toMatch(/^export (?:const|let|var|async function|function) handler\b|^export \{[^}]*\bhandler\b(?! as)[^}]*\}|^(?:module\.)?exports\.handler\s*=|^module\.exports\s*=\s*\{[^}]*\bhandler\s*[:,}]/m)
    expect(src, 'default export (v2)').toMatch(/^export default |^export \{[^}]* as default|^module\.exports\.default\s*=|^exports\.default\s*=/m)
  })

  it('keeps helper modules (no handler) out of the functions folder top level, where Netlify would deploy them', () => {
    for (const helper of ['_businessDiscovery.js', '_mapsBusinessScraper.cjs', '_personalizationAssets.js', 'cinegenProviders.js']) {
      expect(fs.existsSync(path.join(DIR, helper))).toBe(false)
      expect(fs.existsSync(path.join(DIR, '_shared', helper))).toBe(true)
    }
  })
})

describe('the v1 → v2 adapter', () => {
  it('rebuilds the v1 event: method, path, query, headers, text and binary bodies', async () => {
    const text = await toV1Event(new Request('https://go.smartvid.app/api/pexels/videos/search?query=office&page=2', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer t' }, body: '{"a":1}' }))
    expect(text).toMatchObject({ httpMethod: 'POST', path: '/api/pexels/videos/search', queryStringParameters: { query: 'office', page: '2' }, body: '{"a":1}', isBase64Encoded: false })
    expect(text.headers.authorization).toBe('Bearer t')
    const bin = await toV1Event(new Request('https://x.test/f', { method: 'POST', headers: { 'content-type': 'image/png' }, body: new Uint8Array([1, 2, 255]) }))
    expect(bin).toMatchObject({ isBase64Encoded: true, body: Buffer.from([1, 2, 255]).toString('base64') })
    const get = await toV1Event(new Request('https://x.test/f'))
    expect(get.body).toBeNull()
  })

  it('turns the v1 result into a Response: status, headers, cookies, base64 bodies, empty results', async () => {
    const r = toResponse({ statusCode: 201, headers: { 'content-type': 'application/json' }, multiValueHeaders: { 'set-cookie': ['a=1', 'b=2'] }, body: '{"ok":true}' })
    expect(r.status).toBe(201)
    expect(await r.json()).toEqual({ ok: true })
    expect(r.headers.get('set-cookie')).toContain('a=1')
    const bin = toResponse({ statusCode: 200, body: Buffer.from([9, 8]).toString('base64'), isBase64Encoded: true })
    expect(new Uint8Array(await bin.arrayBuffer())).toEqual(new Uint8Array([9, 8]))
    expect(toResponse(undefined).status).toBe(204)
    expect(toResponse({ statusCode: 202 }).status).toBe(202)
    expect(toResponse({ statusCode: 204, body: 'x' }).status).toBe(204)
  })

  it('runs a v1 handler end to end, passing the v2 context', async () => {
    const fn = v2(async (event: { httpMethod: string; queryStringParameters: Record<string, string> }, ctx: { site?: string }) => ({ statusCode: 200, headers: { 'x-site': ctx.site ?? '' }, body: `${event.httpMethod} ${event.queryStringParameters.q}` }))
    const res = await fn(new Request('https://x.test/f?q=hi'), { site: 'go' })
    expect(res.headers.get('x-site')).toBe('go')
    expect(await res.text()).toBe('GET hi')
  })
})
