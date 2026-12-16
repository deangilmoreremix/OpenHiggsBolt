/**
 * Drives the REAL Personalization modal (real provider, real components) in headless Chromium, built by scripts/modal-browser-check.
 * Only the network is faked: /api/personalization/* answer from a saved worker output (a plumber fixture site's crawl) and every remote
 * image address answers with a generated picture. Run: npx tsx scripts/check-modal-browser.mts [--shots <dir>]
 * The page it drives is a build of the CURRENT source, so rebuild after changing the modal (dist is not committed):
 *   bash scripts/build-modal-browser-check.sh
 */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'
import { normalizeBeamResult } from '../src/server/discoveryBeamPoll'
import plumber from '../src/shared/personalization/__tests__/fixtures/plumber-worker.json'

const require = createRequire(import.meta.url); const { chromium } = require('playwright')
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); const DIST = `${ROOT}/scripts/modal-browser-check/dist`
const arg = (n: string, d: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d }
const SHOTS = arg('--shots', `${ROOT}/docs/personalization/evidence/modal-browser`); fs.mkdirSync(SHOTS, { recursive: true })
const TMP = fs.mkdtempSync('/tmp/modal-browser-'); const VIDEO = `${TMP}/src.mp4`
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', VIDEO])
// Each picture must look different: the modal's on-device copy check hides near-identical photos (flat colours would all count as one).
const png = (i: number) => execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `gradients=size=480x320:seed=${i + 11}:speed=0.01:nb_colors=5`, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1 << 24 })
const mime: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' }
const srv = http.createServer((q, r) => { const u = decodeURIComponent((q.url ?? '/').split('?')[0]); const f = u === '/src.mp4' ? VIDEO : path.join(DIST, u === '/' ? 'index.html' : u)
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
  const size = fs.statSync(f).size; const range = q.headers.range; const type = u.endsWith('.mp4') ? 'video/mp4' : mime[path.extname(f)] ?? 'application/octet-stream'
  if (range) { const [a, b] = range.replace('bytes=', '').split('-'); const s = Number(a), e = b ? Number(b) : size - 1; r.writeHead(206, { 'content-type': type, 'content-range': `bytes ${s}-${e}/${size}`, 'accept-ranges': 'bytes', 'content-length': e - s + 1 }); fs.createReadStream(f, { start: s, end: e }).pipe(r) }
  else { r.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': size }); fs.createReadStream(f).pipe(r) } }).listen(0)
const port = (srv.address() as { port: number }).port
const result = normalizeBeamResult(plumber as never) as Record<string, unknown>

const log: string[] = []; const fail = (m: string) => { log.push('FAIL ' + m); console.log('FAIL', m) }; const ok = (m: string) => { log.push('ok   ' + m); console.log('ok  ', m) }
const check = (c: unknown, m: string) => (c ? ok(m) : fail(m))
const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors: string[] = []; page.on('pageerror', (e: Error) => errors.push((e.stack ?? String(e)).slice(0, 700)))
const calls: string[] = []; let img = 0
await page.route('**/*', (rt: any) => { const u = new URL(rt.request().url()); if (u.hostname === 'localhost') return rt.fallback(); if (/\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(u.pathname) || rt.request().resourceType() === 'image') return rt.fulfill({ status: 200, contentType: 'image/png', body: png(img++) }); return rt.fulfill({ status: 404, body: '' }) })
await page.route('**/api/**', (rt: any) => { const u = new URL(rt.request().url()); const key = `${rt.request().method()} ${u.pathname}`; calls.push(key)
  const json = (b: unknown, s = 200) => rt.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) })
  if (u.pathname.endsWith('/discover-assets/status')) return json({ status: 'complete', pagesCrawled: (plumber as any).pages_crawled, result })
  if (u.pathname.endsWith('/discover-assets')) return json({ jobId: 'job-1', status: 'processing', discoveredAssets: [], providerUsed: 'scrapling_beam' }, 202)
  if (u.pathname.endsWith('/research-business')) return json({ research: { canonicalUrl: 'https://riverside.example/', finalUrl: 'https://riverside.example/', reachable: true, statusCode: 200, title: 'Riverside Plumbing', description: 'Licensed plumbers serving the riverside district.', socialLinks: {}, jsonLd: [], openGraph: {}, twitterCard: {}, contactInfo: { phones: [], emails: [], addresses: [] } } })
  return json({ ok: true, projects: [], profiles: [], clients: [], results: [] }) })
await page.goto(`http://localhost:${port}/`); await page.waitForFunction('window.ready === true'); await page.addStyleTag({ content: fs.readFileSync(`${DIST}/app.css`, 'utf8') }).catch(() => undefined)
await page.click('[data-testid=open-modal]'); await page.waitForSelector('text=Find your business')
const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${n}.png` })

// ── Step 1: Find your business ─────────────────────────────────────────────
await page.fill('input[placeholder="Your business name"]', 'Riverside Plumbing'); await page.fill('input[placeholder="https://yourbusiness.com"]', 'https://riverside.example/')
await page.click('text=/find business assets/i')
await page.waitForSelector('[data-testid=found-content-tabs], [data-testid=found-business-card]', { timeout: 30000 }).catch(() => undefined)
await page.waitForTimeout(7000); await shot('01-find-business')
const bodyText = async () => ((await page.evaluate(() => document.body.innerText)) as string).replace(/\s+/g, ' ')
const ctx = <T,>(f: string): Promise<T> => page.evaluate(`(() => { const c = window.__ctx; return (${f})(c) })()`) as Promise<T>

// ── Step 1: what was found, shown ─────────────────────────────────────────
let t = await bodyText()
check(/Riverside Plumbing/.test(t) && /\+1 813 555 0142/.test(t) && /riverside\.example/.test(t), 'step 1 shows the business name, phone and website from the crawl')
check(/Logos 1 · 1 already placed on your video/.test(t) && /Photos 7 · 6 already placed/.test(t), 'step 1 counts the logo and photos that were placed on the video automatically (not "No logo found yet")')
check(/Services & products 3/.test(t) && /Offers 1/.test(t), 'step 1 lists 3 services and 1 offer from the profile')
for (const tab of ['Photos', 'Services & offers', 'Brand', 'Contact & hours', 'Reviews & questions']) check(await page.locator(`[data-testid=found-content-tabs] >> text=${tab}`).first().isVisible().catch(() => false), `step 1 has the "${tab}" tab`)
await page.click('[data-testid=found-content-tabs] >> text=Services & offers'); await page.waitForTimeout(400)
t = await bodyText(); check(/Leak repair/.test(t) && /Drain cleaning/.test(t) && /Water heater installation/.test(t), 'the Services & offers tab shows the three services found')
await shot('01b-services-tab')
const lib1 = await ctx<{ logos: number; products: number; services: number }>('(c) => ({ logos: c.assets.logos.length, products: c.assets.products.length, services: 0 })')
check(lib1.logos >= 1, `the logo is in the video's asset library (${lib1.logos})`)

// ── Step 2: Your video ────────────────────────────────────────────────────
await page.click('button:has-text("STEP 2")'); await page.waitForTimeout(2000); await shot('02-your-video')
check(await page.locator('[data-testid=video-check]').first().isVisible().catch(() => false), 'step 2 shows the free on-device video check')
check(await page.locator('[data-testid=subject-tracking]').first().isVisible().catch(() => false), 'step 2 shows the follow-the-subject panel')
t = await bodyText(); check(/Local business promo/.test(t) && /SELECTED/.test(t), 'step 2 keeps the opened video selected')

// ── Step 3: Personalize ───────────────────────────────────────────────────
await page.click('button:has-text("STEP 3")'); await page.waitForSelector('[data-testid=personalization-plan]'); await page.waitForTimeout(1500)
check(await page.locator('[data-testid=free-content]').first().isVisible().catch(() => false), 'step 3 offers the free content generator')
t = await bodyText()
check(/already on your video/.test(t) && !/No logo was found on the website/.test(t), 'step 3 says the logo is already on the video instead of "No logo was found"')
check(/Oswald 700/.test(t) && /Poppins/.test(t), 'step 3 proposes the website fonts (Oswald headings, Poppins text) matched to embedded fonts')
await page.click('[data-testid="pick-services-Leak repair"]').catch(() => undefined); await page.waitForTimeout(800); await shot('03-personalize')
check(errors.length === 0, 'picking a service to feature does not crash the panel')
const altIds = await page.$$eval('[data-testid^="alt-"]', (els: Element[]) => els.map((e) => ({ id: (e as HTMLElement).dataset.testid as string, options: Array.from((e as HTMLSelectElement).options).map((o) => o.textContent) })))
console.log('choose-another pickers on step 3:', JSON.stringify(altIds).slice(0, 700))
await page.click('[data-testid=apply-plan]'); await page.waitForTimeout(3500)
const after = await ctx<{ fonts: unknown; form: Record<string, string>; cta: string | undefined }>('(c) => ({ fonts: c.previewSettings && c.previewSettings.brandFonts, form: { businessName: c.clientForm.businessName, phone: c.clientForm.phone, website: c.clientForm.website, ctaHeadline: c.clientForm.ctaHeadline, offer: c.clientForm.offer }, cta: c.clientForm.callToAction })')
check(JSON.stringify(after.fonts ?? {}).includes('Oswald'), `applying the plan sets the heading brand font on the video (${JSON.stringify(after.fonts)})`)
check(/Riverside Plumbing/.test(after.form.businessName ?? '') && /813/.test(after.form.phone ?? ''), `the business name and phone are in the personalization fields (${JSON.stringify(after.form)})`)
await shot('03b-after-apply')

// ── Change one picture on the video (Choose another): the layer and the preview must really change ──────
const productLayer = () => ctx<{ url: string | null; visible: boolean }>('(c) => { const l = c.previewSettings.layers.find((x) => x.kind === "productImage"); return { url: l ? (l.imageUrl || null) : null, visible: l ? !!l.visible : false } }')
console.log('layers:', JSON.stringify(await ctx('(c) => c.previewSettings.layers.map((l) => ({ id: l.id, kind: l.kind, visible: l.visible, img: l.imageUrl ? String(l.imageUrl).slice(-20) : null }))')).slice(0, 900))
const before = await productLayer()
const rows = await page.$$eval('[data-testid^="asset-usage-"][data-state]', (els: Element[]) => els.map((e) => ({ id: (e as HTMLElement).dataset.testid as string, state: (e as HTMLElement).dataset.state as string, label: (e.querySelector('button[aria-label$="as the product image"]') as HTMLElement | null)?.getAttribute('aria-label') ?? '' })))
console.log('pictures listed in "Your pictures in the video":', rows.length, '| product layer before:', before.url)
const other = rows.find((r) => r.label && r.state !== 'rendered')
check(rows.length >= 2 && Boolean(other), 'step 3 lists the pictures with their state, including one that is not in the video yet')
if (other) {
  await page.click(`button[aria-label="${other.label}"]`); await page.waitForTimeout(1500)
  const afterPick = await productLayer()
  check(afterPick.visible && afterPick.url !== null && afterPick.url !== before.url, `pressing the product button for another picture changes the product image layer (${before.url?.slice(-24)} -> ${afterPick.url?.slice(-24)})`)
  await shot('03c-after-choose-another')
  const bytesA = await page.locator('[data-testid=player-view-wrapper]').first().screenshot().catch(() => null)
  check(Boolean(afterPick.url) && (await page.$$eval('img', (imgs: Element[], u: string) => imgs.some((i) => (i as HTMLImageElement).src === u), afterPick.url as string)), 'the chosen picture is drawn in the page (the list thumbnail and the video layer use it)')
  void bytesA
}
// ── Step 4: Preview and approve ───────────────────────────────────────────
await page.click('button:has-text("STEP 4")'); await page.waitForTimeout(5000); await shot('04-preview')
const toggle = page.locator('[role=button]:text-is("Before"), [role=button]:text-is("After")').first()
console.log('toggle before click:', await toggle.innerText().catch(() => 'none'), '| mode buttons:', JSON.stringify(await page.$$eval('button', (b: Element[]) => b.map((x) => (x as HTMLElement).innerText.trim()).filter((x) => /^(compare|switch|before|after|side by side|original|personalized)/i.test(x)))))
await toggle.click().catch(() => undefined); await page.waitForTimeout(2500)
console.log('toggle after click:', await page.locator('[role=button]:text-is("Before"), [role=button]:text-is("After")').first().innerText().catch(() => 'none'))
await page.locator('[data-testid=player-view-wrapper]').scrollIntoViewIfNeeded().catch(() => undefined)
// play past the first second so timed text appears, then pause and capture the frame
await page.click('button[aria-label*="Play" i], button:has(svg.lucide-play)').catch(() => undefined); await page.waitForTimeout(1800); await shot('04b-after-view')
// Step 4 panels added from the parity port: one-click fixes, final checks, and the viewer's frame tools.
check(await page.locator('[data-testid=fix-center]').first().isVisible().catch(() => false), 'step 4 shows the one-click fixes panel')
check(await page.locator('[data-testid=final-checks]').first().isVisible().catch(() => false), 'step 4 shows the final checks panel')
await page.locator('[data-testid=player-view-wrapper]').first().scrollIntoViewIfNeeded().catch(() => undefined)
check(await page.locator('[data-testid=preview-frames-toggle]').first().isVisible().catch(() => false), 'the viewer offers Frame tools next to Advanced picture tools')
check(!(await page.locator('[data-testid=preview-frame-tools]').first().isVisible().catch(() => false)), 'frame tools stay closed until asked for')
await page.click('[data-testid=preview-frames-toggle]'); await page.waitForTimeout(500)
await page.click('button[aria-label="Pause preview"]').catch(() => undefined); await page.waitForTimeout(500)   // frame stepping is for a paused video
const f0 = (await page.locator('[data-testid=preview-frame-label]').first().innerText()).trim()
await page.click('button[aria-label="Next frame"]'); await page.waitForTimeout(500)
const f1 = (await page.locator('[data-testid=preview-frame-label]').first().innerText()).trim()
const n = (x: string) => Number(/Frame (\d+)/.exec(x)?.[1] ?? NaN)
check(n(f1) === n(f0) + 1, `Next frame moves the preview exactly one frame (${f0} -> ${f1})`)
await page.click('button[aria-label="Jump to first frame"]'); await page.waitForTimeout(300)
check(n((await page.locator('[data-testid=preview-frame-label]').first().innerText()).trim()) === 1, 'Jump to first frame goes to frame 1')
await shot('04c-frame-tools')
// Capture frame and Make GIF in the real browser: the same Remotion renderer the download uses draws the finished frame; the file must be a real picture, not blank.
{
  const readDownload = async (testid: string) => { const dl = page.waitForEvent('download', { timeout: 90000 }); await page.click(`[data-testid=${testid}]`); const d = await dl; const f = `${TMP}/${d.suggestedFilename()}`; await d.saveAs(f); return { name: d.suggestedFilename() as string, bytes: fs.readFileSync(f) } }
  await page.click('[data-testid=preview-section-readout]').catch(() => undefined)
  const still = await readDownload('preview-capture').catch((e: Error) => { fail('Capture frame did not download a file: ' + e.message.slice(0, 160)); return null })
  if (still) {
    const isPng = still.bytes.slice(0, 8).toString('hex') === '89504e470d0a1a0a'
    check(isPng && /^personalized-frame-\d+\.png$/.test(still.name), `Capture frame downloads a real PNG (${still.name}, ${still.bytes.length} bytes)`)
    fs.writeFileSync(`${SHOTS}/04d-captured-frame.png`, still.bytes)
    const px = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', `${SHOTS}/04d-captured-frame.png`, '-vf', 'scale=32:32,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 20 })
    const vals = Array.from(px as Uint8Array); const spread = Math.max(...vals) - Math.min(...vals)
    check(spread > 40, `the captured frame has real picture content (grey spread ${spread} of 255), not a blank image`)
  }
  check(/Saved frame/.test(await page.locator('[data-testid=preview-capture-status]').first().innerText().catch(() => '')), 'the Frame tools say which frame was saved')
  // The captured frame must contain the personalization itself (the overlays), not just the raw video: capture the same moment with and without the overlay layers.
  {
    const seek = async (f: number) => { await page.locator('input[aria-label="Seek preview"]').first().evaluate((el: HTMLInputElement, v: number) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(v)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }, f); await page.waitForTimeout(600) }
    const gray = (file: string) => execFileSync('ffmpeg', ['-loglevel', 'error', '-i', file, '-vf', 'scale=480:270,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 22 })
    await seek(75)
    const withOverlays = await readDownload('preview-capture').catch(() => null)
    const layerIds = await ctx<string[]>('(c) => c.previewSettings.layers.filter((l) => l.visible).map((l) => l.id)')
    await page.evaluate(`(() => { const c = window.__ctx; for (const id of ${JSON.stringify(layerIds)}) c.updatePreviewLayer(id, { visible: false }) })()`); await page.waitForTimeout(800)
    const withoutOverlays = await readDownload('preview-capture').catch(() => null)
    await page.evaluate(`(() => { const c = window.__ctx; for (const id of ${JSON.stringify(layerIds)}) c.updatePreviewLayer(id, { visible: true }) })()`); await page.waitForTimeout(500)
    if (withOverlays && withoutOverlays) {
      fs.writeFileSync(`${TMP}/a.png`, withOverlays.bytes); fs.writeFileSync(`${TMP}/b.png`, withoutOverlays.bytes); fs.writeFileSync(`${SHOTS}/04g-captured-with-overlays.png`, withOverlays.bytes)
      const a = gray(`${TMP}/a.png`), b = gray(`${TMP}/b.png`); let differing = 0
      for (let i = 0; i < a.length; i += 1) if (Math.abs(a[i]! - b[i]!) > 40) differing += 1
      check(layerIds.length > 0 && differing > 400, `the captured frame includes the overlays: ${differing} of ${a.length} pixels differ from the same moment captured with the ${layerIds.length} overlay layers hidden`)
    } else fail('could not capture the frame with and without overlays')
  }
  const gifFile = await readDownload('preview-gif').catch((e: Error) => { fail('Make GIF did not download a file: ' + e.message.slice(0, 160)); return null })
  if (gifFile) {
    check(gifFile.bytes.slice(0, 6).toString('ascii') === 'GIF89a' && gifFile.bytes.length > 2000 && gifFile.name.endsWith('.gif'), `Make GIF downloads a real animated GIF (${gifFile.name}, ${(gifFile.bytes.length / 1024).toFixed(0)} KB)`)
    fs.writeFileSync(`${SHOTS}/04e-preview.gif`, gifFile.bytes)
  }
  const pipSupported = await page.evaluate(() => 'documentPictureInPicture' in window) as boolean
  const popoutShown = await page.locator('[data-testid=preview-popout]').first().isVisible().catch(() => false)
  check(popoutShown === pipSupported, `Pop out is offered exactly when the browser supports floating windows (browser support: ${pipSupported}, button shown: ${popoutShown})`)
  await page.click('[data-testid=preview-mini]'); await page.waitForTimeout(500)
  const miniPos = await page.locator('[data-testid=player-view-wrapper]').first().evaluate((el: HTMLElement) => getComputedStyle(el.parentElement!).position)
  check(miniPos === 'fixed', 'Mini player turns the same stage into a small fixed window'); await shot('04f-mini-player')
  await page.click('[data-mini-restore]'); await page.waitForTimeout(300)
  check((await page.locator('[data-testid=player-view-wrapper]').first().evaluate((el: HTMLElement) => getComputedStyle(el.parentElement!).position)) === 'relative', 'Restore puts the player back in the page')
}
// The preview is a DOM stage drawn over the playing video. Find the smallest element holding each text and read the font it is really drawn in.
const drawn = await page.evaluate(() => {
  const out: Record<string, { family: string; weight: string; w: number }> = {}
  const stage = Array.from(document.querySelectorAll('canvas')).map((c) => c.getBoundingClientRect()).find((r) => r.width > 300 && r.top < 1000)
  if (!stage) return out
  for (const want of ['Riverside Plumbing', 'Learn more about Leak repair']) {
    let best: HTMLElement | null = null
    for (const el of Array.from(document.querySelectorAll('div,span,p,h1,h2,h3')) as HTMLElement[]) {
      if (!(el.textContent ?? '').includes(want)) continue
      const r = el.getBoundingClientRect(); if (r.left < stage.left - 4 || r.right > stage.right + 4 || r.top < stage.top - 4 || r.bottom > stage.bottom + 4) continue
      if (!best || el.getElementsByTagName('*').length < best.getElementsByTagName('*').length) best = el
    }
    if (best) { const cs = getComputedStyle(best); out[want] = { family: cs.fontFamily, weight: cs.fontWeight, w: Math.round(best.getBoundingClientRect().width) } }
  }
  return out
})
console.log('drawn over the video:', JSON.stringify(drawn))
check(Boolean(drawn['Riverside Plumbing']), 'the personalized preview draws the business name over the video')
check(Boolean(drawn['Learn more about Leak repair']), 'the personalized preview draws the headline built from the featured service')
check(/Oswald/.test(drawn['Riverside Plumbing']?.family ?? ''), `the business name is drawn in the website's heading font (${drawn['Riverside Plumbing']?.family?.slice(0, 40)}, weight ${drawn['Riverside Plumbing']?.weight})`)
// ── Advanced Editing: same business, same video, denser controls ─────────────
await page.click('button:has-text("Advanced Editing")'); await page.waitForTimeout(3000); await shot('05-advanced')
t = await bodyText()
check(/Selected: riverside\.example/.test(t) && /Research complete/i.test(t), 'Advanced Editing opens on the Client step with the business already selected and researched')
check(/WHAT SMARTVIDEO WILL USE/i.test(t) && /10 assets assigned/i.test(t), 'Advanced Editing lists the assets assigned from what Simple Mode found (10 assets)')
check((await page.locator('text=/live preview/i >> visible=true').count()) > 0, 'Advanced Editing shows the live preview of the personalized video')
await page.click('button:has-text("Full Body Recast")'); await page.waitForTimeout(1500)
check((await page.locator('text=/source clip/i >> visible=true').count()) > 0 && (await page.locator('video >> visible=true').count()) > 0, 'the Advanced step that needs a video shows a playable source clip')
await shot('05b-advanced-video-step')
await page.click('button:has-text("Client")'); await page.waitForTimeout(800)
t = await bodyText()
check(/Riverside Plumbing/.test(t) && /Leak repair/.test(t), 'Advanced Editing keeps the business and the services found in Simple Mode')
const adv = await ctx<{ mode: string; fonts: unknown; name: string }>('(c) => ({ mode: c.viewMode, fonts: c.previewSettings && c.previewSettings.brandFonts, name: c.clientForm ? c.clientForm.businessName : "" })').catch(() => ({ mode: '?', fonts: null, name: '' }))
check(JSON.stringify(adv.fonts ?? {}).includes('Oswald'), `the brand font applied in Simple Mode is still applied after switching to Advanced (${JSON.stringify(adv.fonts)})`)
await page.click('button:has-text("Simple Mode")'); await page.waitForTimeout(1500)
check(/Riverside Plumbing/.test(await bodyText()), 'switching back to Simple Mode keeps the business')
console.log('errors', JSON.stringify(errors)); check(errors.length === 0, 'no page errors in the whole run')
fs.writeFileSync(`${SHOTS}/run.log`, log.join('\n')); await browser.close(); srv.close()
if (log.some((l) => l.startsWith('FAIL'))) process.exit(1)
