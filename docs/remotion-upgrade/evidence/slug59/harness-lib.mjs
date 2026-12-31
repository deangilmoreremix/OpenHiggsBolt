import { chromium } from '/home/user/OpenHiggsBolt/node_modules/playwright/index.mjs'
import fs from 'node:fs'
export const BASE = process.env.BASE ?? 'http://localhost:5959'
export const FXD = '/tmp/claude-0/s/642985684886/scratchpad/s59/fx'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const LOCAL = /^(127\.0\.0\.1|localhost)$/
export async function launch(opts = {}) {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true })
  await ctx.addCookies([{ name: '__e2e_auth_bypass', value: '1', url: BASE }])
  const page = await ctx.newPage()
  const log = { external: [], api: [], ai: [], pageErrors: [], console: [], media: [], mediaFail: [] }
  page.on('pageerror', (e) => log.pageErrors.push(e.message.slice(0, 300)))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.console.push(m.type() + ': ' + m.text().slice(0, 300)) })
  const AI_RE = /muapi|openai|anthropic|together|replicate|elevenlabs|fal\.run|fal\.ai|beam\.cloud|generate-image|text-to-speech|\/api\/personalization\/(personalize|generate|recast|image-)/i
  await ctx.route('**/*', async (route) => {
    const req = route.request(); const u = new URL(req.url())
    if (!LOCAL.test(u.hostname)) { if (u.protocol.startsWith('http')) log.external.push(u.hostname + u.pathname.slice(0, 40)); if (/remotion\.pro/.test(u.hostname)) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}', headers: { 'access-control-allow-origin': '*' } }); return route.abort() }
    if (u.pathname.startsWith('/api/')) {
      if (AI_RE.test(req.url())) { log.ai.push(req.method() + ' ' + u.pathname); return route.abort() }
      log.api.push(req.method() + ' ' + u.pathname)
      const h = opts.api?.(u.pathname, req, route)
      if (h) return h
      return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"stub"}' })
    }
    if (u.pathname.startsWith('/__fx/')) return route.fulfill({ status: 200, path: FXD + '/' + u.pathname.slice(6), headers: { 'access-control-allow-origin': '*' } })
    if (/\.(webm|mp4)$/.test(u.pathname)) log.media.push(req.method() + ' ' + u.pathname + ' range=' + (req.headers()['range'] ?? '-'))
    return opts.media?.(u, req, route) ?? route.continue()
  })
  return { browser, ctx, page, log }
}
export const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
