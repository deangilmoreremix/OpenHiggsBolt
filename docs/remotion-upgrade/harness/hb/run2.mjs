// Usage: PORT=5524 CHROMIUM_PATH=... node run2.mjs <outDir>   transparent WebM (alpha decode), GIF/WebP preview + download, batch of 10 at 720p (Export settings), network + blob checks
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const [outDir] = process.argv.slice(2); fs.mkdirSync(outDir, { recursive: true })
const PORT = process.env.PORT ?? 5524
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? undefined })
const ctx = await browser.newContext({ viewport: { width: 1400, height: 1200 }, acceptDownloads: true })
const page = await ctx.newPage()
const requests = []
await ctx.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith(`http://localhost:${PORT}`) || /^(data|blob):/.test(u)) return route.continue(); requests.push(`${route.request().method()} ${u.slice(0, 120)}`); return route.abort() })
page.on('pageerror', (e) => console.log('pageerror', e.message))
await page.goto(`http://localhost:${PORT}/hb/hb.html`, { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__ready === true)
const report = {}
const HIDE = { businessName: { visible: false }, headline: { visible: false }, offer: { visible: false }, cta: { visible: false }, tagline: { visible: false }, logo: { visible: false }, productImage: { visible: false }, serviceImage: { visible: false } }
// ---- (a) transparent WebM
const tcase = { id: 'transp', aspect: '16:9', frame: 30, durationInFrames: 60, bg: '#2244ff', brand: { headline: 'Same day repairs' }, layerPatch: { ...HIDE, headline: { visible: true, color: '#ff2020', x: 0.5, y: 0.5, scale: 0.12 } } }
let r = await page.evaluate((c) => window.__exportVideo(c, { transparent: true }), tcase)
if (!r.ok) report.transparent = { ok: false, error: r.error, reason: r.reason }
else {
  const f = `${outDir}/transp.${r.ext}`; fs.writeFileSync(f, Buffer.from(r.b64, 'base64'))
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', f]).toString()).streams[0]
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-c:v', 'libvpx-vp9', '-i', f, '-vf', 'select=eq(n\\,30),format=rgba', '-frames:v', '1', `${outDir}/transp-alpha.png`])
  const py = `
import numpy as np
from PIL import Image
a=np.asarray(Image.open('${outDir}/transp-alpha.png').convert('RGBA')).astype(int)
al=a[:,:,3]; red=((a[:,:,0]>180)&(a[:,:,1]<90)&(a[:,:,2]<90)&(al>200))
blue=((a[:,:,2]>200)&(a[:,:,0]<90))
print(a.shape[1],a.shape[0],'corner alpha',int(al[0,0]),int(al[-1,-1]),'transparent px %',round(100*float((al==0).mean()),2),'opaque text px',int(red.sum()),'bluePx(bg leaked)',int(blue.sum()),'alpha>0 px',int((al>0).sum()))`
  const o = execFileSync('python3', ['-I', '-c', py]).toString().trim()
  report.transparent = { ok: true, ext: r.ext, mime: r.mime, bytes: r.bytes, pix_fmt: probe.pix_fmt, codec: probe.codec_name, tags: probe.tags, alphaMode: probe.tags?.alpha_mode, decode: o, ms: r.ms }
  fs.rmSync(f, { force: true })
}
// ---- (b) GIF + WebP preview + download
for (const kind of ['gif', 'webp']) {
  const dlP = page.waitForEvent('download', { timeout: 15000 }).catch(() => null)
  const a = await page.evaluate(([c, k]) => window.__animPreview(c, k), [{ id: 'anim', aspect: '16:9', durationInFrames: 45, brand: { headline: 'Same day repairs', businessName: 'Acme Roofing' }, layout: 'business-introduction' }, kind])
  const dl = await dlP
  if (!a.ok) { report[kind] = { ok: false, error: a.error, reason: a.reason }; continue }
  const f = `${outDir}/anim.${a.ext}`; fs.writeFileSync(f, Buffer.from(a.b64, 'base64'))
  let frames = null
  try { frames = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames,width,height', '-of', 'csv=p=0', f]).toString().trim() } catch (e) { frames = 'ffprobe failed' }
  const anmf = a.ext === 'webp' ? (Buffer.from(a.b64, 'base64').toString('latin1').match(/ANMF/g) ?? []).length : null
  report[kind] = { ok: true, anmfFrames: anmf, mime: a.mime, bytes: a.bytes, imgDecoded: `${a.naturalW}x${a.naturalH}`, head: a.headHex.slice(0, 24), ffprobe_frames_w_h: frames, downloadEvent: dl ? { suggested: dl.suggestedFilename() } : null, anchorClicks: a.dl }
  fs.rmSync(f, { force: true })
}
// ---- (c) batch of 10, Export settings = 720p
requests.length = 0
const b = await page.evaluate(() => window.__batch({ n: 10, aspect: '16:9', seconds: 2, prefs: { resolution: '720p' }, keep: 1 }))
let dims = null
if (b.sample?.length) { const f = `${outDir}/batch0.mp4`; fs.writeFileSync(f, Buffer.from(b.sample[0].b64, 'base64')); dims = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames', '-of', 'csv=p=0', f]).toString().trim(); fs.rmSync(f, { force: true }); b.sample = undefined }
const ai = requests.filter((u) => !/remotion\.pro/.test(u))
report.batch = { ...b, sampleDims: dims, externalRequests: requests.length, nonRemotionTelemetryRequests: ai, remotionTelemetry: requests.length - ai.length }
// ---- (d) blob leak in single exports (webExport withWorkerBlobCleanup): object URLs created vs revoked across 3 exports
const leak = await page.evaluate(async () => {
  const created = [], revoked = []; const oc = URL.createObjectURL.bind(URL), orr = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = (x) => { const u = oc(x); created.push(u); return u }; URL.revokeObjectURL = (u) => { revoked.push(u); orr(u) }
  for (let i = 0; i < 3; i++) await window.__exportVideo({ id: 'leak', aspect: '16:9', durationInFrames: 30, brand: { headline: 'Leak test' }, layout: 'special-offer' })
  URL.createObjectURL = oc; URL.revokeObjectURL = orr
  return { created: created.length, revoked: revoked.length, leaked: created.filter((u) => !revoked.includes(u)).length }
})
report.blobCleanupSingleExports = leak
fs.writeFileSync(`${outDir}/report2.json`, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1)); await browser.close()
