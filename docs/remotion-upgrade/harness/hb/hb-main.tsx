/**
 * Round 18 real-Chromium harness for OpenHiggsBolt. Mounts the PRODUCTION PersonalizationComposition (src/shared/personalization) in the production
 * Remotion Player (preview) and runs the production exportPersonalizedVideo / exportPersonalizedGif / overlayVideoProcessor (export).
 * This repo has no `preview/webStill` (still capture), so the preview is a screenshot of the Player element and the export is a decoded MP4 frame.
 */
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Player } from '@remotion/player'
import { PersonalizationComposition } from '../../../../src/shared/personalization/preview/PersonalizationComposition'
import { createDefaultPreviewSettings, applyLayoutPreset, totalDurationInFrames, getCompositionDimensions } from '../../../../src/shared/personalization/preview/presets'
import * as PL from '../../../../src/shared/personalization/preview/placement'
import { DEFAULT_CAPTION_STYLE } from '../../../../src/shared/personalization/preview/captions'
import { cleanStudioCaptions } from '../../../../src/shared/personalization/captions/studioCaptions'
import { exportPersonalizedVideo, exportScaleForResolution, downloadWebExportBlob } from '../../../../src/shared/personalization/webExport'
import { setExportPrefs, resetExportPrefs, getExportPrefs } from '../../../../src/shared/personalization/exportPrefs'
import { BatchPersonalizationQueue, type BatchRecord } from '../../../../src/shared/personalization/localAI/batch/BatchPersonalizationQueue'
import { memoryBlobStore } from '../../../../src/shared/personalization/localAI/batch/speechBatch'
import { overlayVideoProcessor, BatchObjectUrls, resetBrandFontCache } from '../../../../src/shared/personalization/localAI/batch/overlayVideoBatch'
import { profileFromLead } from '../../../../src/shared/personalization/registry/variableRegistry'
import { defaultShape, SHAPE_KINDS } from '../../../../src/shared/personalization/preview/shapes'
import { defaultLottieClip, lottieColors } from '../../../../src/shared/personalization/preview/lottie'
import { LOTTIE_SAMPLES } from '../../../../src/shared/personalization/preview/lottieSamples'
import type { PreviewInputProps } from '../../../../src/shared/personalization/preview/types'

type Case = { id: string; aspect: string; brand?: Partial<PreviewInputProps['brand']>; layout?: string; layerPatch?: Record<string, object>; patch?: Record<string, unknown>; frame?: number; reflow?: boolean; images?: boolean; durationInFrames?: number; playerWidth?: number
  capCues?: Array<{ id: string; start: number; end: number; text: string }>; capStyle?: Record<string, unknown>; language?: string; capStudio?: { text: string; style?: Record<string, unknown> }; shapes?: 'all' | 'path'; shapesList?: Array<Record<string, unknown> & { kind: string; id: string }>; lottie?: { sample: string; recolor?: boolean; maskShape?: 'circle' }; videoUrl?: string | null; hideAll?: boolean; bg?: string; isImageSource?: boolean }

const svg = (w: number, h: number, body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`
const flat = (w: number, h: number, c = '#101820') => svg(w, h, `<rect width="${w}" height="${h}" fill="${c}"/>`)
const HIDE = { businessName: { visible: false }, offer: { visible: false }, cta: { visible: false }, tagline: { visible: false }, logo: { visible: false }, productImage: { visible: false }, serviceImage: { visible: false }, headline: { visible: false } }

function build(c: Case): PreviewInputProps {
  const brand = { businessName: '', headline: '', offer: '', cta: '', phone: '', website: '', logoUrl: null, productUrl: null, serviceUrl: null, tagline: '', ...(c.brand ?? {}) } as PreviewInputProps['brand']
  const IMG = { logo: svg(600, 200, '<rect width="600" height="200" rx="24" fill="#e11d48"/><text x="300" y="120" font-size="60" font-family="sans-serif" font-weight="700" fill="#fff" text-anchor="middle">LOGO</text>'), product: svg(600, 600, '<rect width="600" height="600" rx="24" fill="#2563eb"/>'), service: svg(600, 400, '<rect width="600" height="400" rx="24" fill="#059669"/>') }
  if (c.images) Object.assign(brand, { logoUrl: IMG.logo, productUrl: IMG.product, serviceUrl: IMG.service })
  let settings = createDefaultPreviewSettings({ aspectRatio: c.aspect as never, showEndCard: false, ...(c.durationInFrames ? { durationInFrames: c.durationInFrames } : {}) })
  if (c.layout) settings = applyLayoutPreset(settings, c.layout as never, { businessName: brand.businessName, headline: brand.headline, offer: brand.offer, cta: brand.cta, tagline: brand.tagline } as never)
  if (c.hideAll) settings = { ...settings, layers: settings.layers.map((l) => ({ ...l, ...(HIDE as Record<string, object>)[l.kind] })) }
  if (c.layerPatch) settings = { ...settings, layers: settings.layers.map((l) => ({ ...l, ...(c.layerPatch![l.kind] ?? {}) })) }
  settings = { ...settings, brandColors: { ...settings.brandColors, backgroundDim: 0 } }
  if (c.capCues) settings = { ...settings, captions: { enabled: true, style: { ...DEFAULT_CAPTION_STYLE, position: 'bottom', ...(c.capStyle ?? {}) }, cues: c.capCues, ...(c.language ? { language: c.language } : {}) } as never }
  if (c.capStudio) {
    const words = c.capStudio.text.split(' ')
    const ps = [{ startMs: 0, durationMs: 4000, tokens: words.map((t, i) => ({ text: (i ? ' ' : '') + t, fromMs: i * 400, toMs: i * 400 + 400 })) }]
    settings = { ...settings, captions: { enabled: true, style: { ...DEFAULT_CAPTION_STYLE }, cues: [], studio: cleanStudioCaptions({ pages: ps, style: { fontSize: 7, position: 'bottom', ...(c.capStudio.style ?? {}) } }) } as never }
  }
  if (c.shapes === 'all') {
    const cols = 6
    const shapes = SHAPE_KINDS.map((k, i) => defaultShape(k, `s-${k}`, {
      x: 0.12 + (i % cols) * 0.152, y: 0.22 + Math.floor(i / cols) * 0.27, width: k === 'line' || k === 'divider' || k === 'progress-bar' || k === 'bar-chart' || k === 'callout' ? 0.12 : 0.1, height: k === 'line' || k === 'divider' ? 0 : k === 'progress-bar' ? 0.02 : 0.1,
      fill: k === 'line' || k === 'divider' || k === 'path' ? 'none' : '#f59e0b', stroke: k === 'line' || k === 'divider' || k === 'path' ? '#ffffff' : '#ef4444', strokeWidth: 4, animation: 'none', startFrame: 0, drawIn: k === 'path' ? 30 : undefined,
      ...(k === 'path' ? { pathPreset: 'wave' as const } : {}),
      ...(k === 'counter' ? { fontSize: 0.04, to: 100 } : {}),
    }))
    shapes.push(defaultShape('circle', 'mp', { x: 0.1, y: 0.88, width: 0.06, height: 0.06, fill: '#22d3ee', animation: 'none', motionPath: { preset: 'wave', dx: 0.6, dy: 0.05, delay: 5, duration: 60 } }))
    settings = { ...settings, shapes } as never
  }
  if (c.shapesList) settings = { ...settings, shapes: c.shapesList.map((r) => defaultShape(r.kind as never, r.id, { animation: 'none', startFrame: 0, ...r } as never)) } as never
  if (c.lottie) {
    const sample = LOTTIE_SAMPLES.find((s) => s.id === c.lottie!.sample)!
    const data = sample.build()
    const colors = c.lottie.recolor ? Object.fromEntries(lottieColors(data).map((h, i) => [h, ['#00ff66', '#ff00aa', '#ffee00'][i % 3]])) : undefined
    settings = { ...settings, lotties: [defaultLottieClip('lt1', sample.name, data, { x: 0.5, y: 0.5, width: 0.4, animation: 'none', ...(colors ? { colors } : {}) })] } as never
    if (c.lottie.maskShape) settings = { ...settings, shapes: [defaultShape('circle', 'mask1', { x: 0.5, y: 0.5, width: 0.12, height: 0.12, animation: 'none', startFrame: 0, maskTarget: 'lt1' })] } as never
  }
  if (c.patch) settings = { ...settings, ...c.patch } as typeof settings
  if (c.reflow) {
    const r = PL.reflowCollisions(PL.buildPlacementInput({ settings, brand, imageAspects: c.images ? { [brand.logoUrl as string]: 3, [brand.productUrl as string]: 1, [brand.serviceUrl as string]: 1.5 } : undefined }))
    const by = new Map(r.filter((p) => p.moved).map((p) => [p.layerId, p]))
    settings = { ...settings, layers: settings.layers.map((l) => { const p = by.get(l.id); return p ? { ...l, x: p.x, y: p.y, scale: p.scale, placementSource: 'recommended' as const } : l }) }
  }
  return { videoUrl: c.videoUrl ?? null, posterUrl: flat(settings.width, settings.height, c.bg ?? '#101820'), isImageSource: c.isImageSource ?? true, audioUrl: null, settings, brand }
}
const w = window as unknown as Record<string, any>
const b64 = (buf: Uint8Array) => { let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(bin) }
w.__mount = (c: Case) => new Promise<void>((resolve) => {
  const props = build(c); const s = props.settings; w.__lastProps = props
  document.getElementById('root')!.innerHTML = ''
  const el = document.createElement('div'); document.getElementById('root')!.appendChild(el)
  createRoot(el).render(<Player component={PersonalizationComposition as never} inputProps={props as never} compositionWidth={s.width} compositionHeight={s.height} fps={s.fps} durationInFrames={totalDurationInFrames(s)} initialFrame={c.frame ?? 60} style={{ width: c.playerWidth ?? s.width, aspectRatio: `${s.width}/${s.height}` }} controls={false} acknowledgeRemotionLicense />)
  setTimeout(resolve, 1800)
})
w.__exportVideo = async (c: Case, opts: { resolution?: '720p' | '1080p'; gif?: boolean; webp?: boolean; transparent?: boolean; videoCodec?: string } = {}) => {
  const props = build(c); w.__lastProps = props
  const scale = opts.resolution ? exportScaleForResolution(props.settings, opts.resolution) : undefined
  const t0 = performance.now()
  const r = await exportPersonalizedVideo({ inputProps: props, ...(scale ? { scale } : {}), ...(opts.gif ? { gif: true } : {}), ...(opts.webp ? { webp: true } : {}), ...(opts.transparent ? { transparent: true } : {}), ...(opts.videoCodec ? { videoCodec: opts.videoCodec as never } : {}) })
  const ms = Math.round(performance.now() - t0)
  if (!r.ok) return { ok: false, error: r.error, reason: r.reason, ms }
  const buf = new Uint8Array(await r.blob.arrayBuffer())
  return { ok: true, ext: r.extension, mime: r.mimeType, warning: r.warning, ms, bytes: buf.length, scale, w: props.settings.width, h: props.settings.height, fps: props.settings.fps, frames: totalDurationInFrames(props.settings), b64: b64(buf) }
}
/** GIF/WebP like step 4 does it: the blob becomes an <img> preview and a download. Reports decode state and the download trigger. */
w.__animPreview = async (c: Case, kind: 'gif' | 'webp') => {
  const props = build(c)
  const r = await exportPersonalizedVideo({ inputProps: props, [kind]: true } as never)
  if (!r.ok) return { ok: false, error: r.error, reason: r.reason }
  const url = URL.createObjectURL(r.blob)
  const img = new Image(); img.src = url; await img.decode()
  document.body.appendChild(img)
  const head = new Uint8Array(await r.blob.slice(0, 16).arrayBuffer())
  const dl: string[] = []
  const origClick = HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click = function () { dl.push(`${this.download}|${this.href.slice(0, 5)}`); /* real download triggered by playwright listener */ return origClick.call(this) }
  downloadWebExportBlob(r.blob, `personalized.${r.extension}`)
  HTMLAnchorElement.prototype.click = origClick
  return { ok: true, ext: r.extension, mime: r.mimeType, bytes: r.blob.size, naturalW: img.naturalWidth, naturalH: img.naturalHeight, headHex: Array.from(head).map((x) => x.toString(16).padStart(2, '0')).join(''), dl, b64: b64(new Uint8Array(await r.blob.arrayBuffer())) }
}
// ---- batch (production processor + production default render = Export settings), counting object URLs and external requests
const NAMES = ['Acme Roofing', 'Smith & Sons Plumbing and Heating', 'The International Association of Certified Heating, Ventilation and Air Conditioning Contractors of Greater Metropolitan Springfield', 'Bright Smile Dental', 'Northwind Heating and Cooling', 'Oak & Pine Landscaping Services LLC']
const CITIES = ['Austin', 'Boston', 'Denver', 'Reno', 'Tampa', 'Seattle']
w.__prefs = { set: setExportPrefs, reset: resetExportPrefs, get: getExportPrefs }
w.__batch = async (o: { n: number; aspect?: string; seconds?: number; prefs?: Record<string, unknown>; keep?: number }) => {
  resetBrandFontCache(); if (o.prefs) setExportPrefs(o.prefs as never)
  const aspect = o.aspect ?? '16:9'
  const dims = getCompositionDimensions(aspect as never)
  const settings = createDefaultPreviewSettings({ aspectRatio: aspect as never, width: dims.width, height: dims.height, durationInFrames: (o.seconds ?? 2) * 30, showEndCard: false })
  settings.layers = settings.layers.map((l) => (l.kind === 'headline' ? { ...l, text: 'Hello {{business_name}} in {{location}}' } : l))
  const tpl: PreviewInputProps = { videoUrl: null, posterUrl: flat(dims.width, dims.height, '#2b3140'), isImageSource: true, audioUrl: null, settings, brand: { businessName: '', headline: 'Fast, friendly service', offer: 'Save 20% this month', cta: 'Call {{business_name}} today', phone: '', website: '', logoUrl: null, productUrl: null, serviceUrl: null, tagline: '' } as never }
  const records: BatchRecord[] = Array.from({ length: o.n }, (_, i) => ({ id: `r${i}`, profile: profileFromLead({ businessName: `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ' ' + (i + 1) : ''}`, city: CITIES[i % CITIES.length] }) }))
  const created: string[] = [], revoked: string[] = []
  const origC = URL.createObjectURL.bind(URL), origR = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = (x: any) => { const u = origC(x); created.push(u); return u }
  URL.revokeObjectURL = (u: string) => { revoked.push(u); origR(u) }
  const blobs = memoryBlobStore()
  const q = new BatchPersonalizationQueue<any>({ processor: overlayVideoProcessor({ template: tpl, batchId: 'r18', blobs }), concurrency: 2, maxRetries: 0 })
  q.add(records)
  const t0 = performance.now(); q.start()
  while (q.getState() === 'running' && performance.now() - t0 < 900000) await new Promise((r) => setTimeout(r, 100))
  const wall = performance.now() - t0
  const jobs = q.getJobs(); const res = jobs.filter((j) => j.status === 'done').map((j) => j.result)
  const urls = new BatchObjectUrls(blobs)
  const keys = res.map((r: any) => r.videoKey); for (const k of keys) await urls.urlFor(k)
  const opened = urls.openCount
  const sample: any[] = []
  for (const k of keys.slice(0, o.keep ?? 1)) { const b = await blobs.get(k); if (b) sample.push({ key: k, b64: b64(new Uint8Array(await b.arrayBuffer())), bytes: b.size }) }
  urls.revokeAll()
  const before = { created: created.length, revoked: revoked.length }
  URL.createObjectURL = origC; URL.revokeObjectURL = origR
  const leaked = created.filter((u) => !revoked.includes(u))
  return { n: o.n, counts: q.counts(), wallMs: Math.round(wall), prefs: getExportPrefs(), bytes: res.map((r: any) => r.bytes), fileNames: res.map((r: any) => r.fileName ?? r.videoKey), errors: jobs.filter((j) => j.status === 'failed').map((j) => ({ id: j.recordId, error: j.error })), opened, created: before.created, revoked: before.revoked, leaked: leaked.length, outputW: dims.width, sample }
}

// hbverify: capability matrix, support probe and exports driven by saved export prefs (the customer's path: normalize -> resolveExportOptions -> exportPersonalizedVideo)
w.__capMatrix = async () => {
  const r = await import('@remotion/web-renderer')
  const out: Record<string, unknown> = {}
  for (const c of ['mp4', 'webm', 'mkv', 'mov'] as const) out[c] = { video: await r.getEncodableVideoCodecs(c), audio: await r.getEncodableAudioCodecs(c), supportedVideo: r.getSupportedVideoCodecsForContainer(c) }
  const raw: Record<string, unknown> = {}
  const VE = (window as any).VideoEncoder
  for (const [n, codec] of Object.entries({ h264: 'avc1.640028', h265: 'hvc1.1.6.L93.B0', hevc2: 'hev1.1.6.L93.B0', vp8: 'vp8', vp9: 'vp09.00.10.08', av1: 'av01.0.04M.08' })) {
    raw[n] = {} as Record<string, unknown>
    for (const alpha of ['discard', 'keep']) for (const hwa of ['no-preference', 'prefer-software', 'prefer-hardware']) {
      try { (raw[n] as any)[`${alpha}/${hwa}`] = !!(await VE?.isConfigSupported({ codec, width: 1280, height: 720, bitrate: 2_000_000, framerate: 30, alpha, hardwareAcceleration: hwa }))?.supported } catch (e) { (raw[n] as any)[`${alpha}/${hwa}`] = String(e) }
    }
  }
  return { renderer: out, rawVideoEncoder: raw, ua: navigator.userAgent }
}
w.__probeSupport = async () => (await import('../../../../src/shared/personalization/webExport')).probeWebExportSupport()
w.__exportPrefs = async (c: Case, prefs: Record<string, unknown>) => {
  const { normalizeExportPrefs, resolveExportOptions } = await import('../../../../src/shared/personalization/exportPrefs')
  const props = build(c)
  const p = normalizeExportPrefs(prefs)
  const options = resolveExportOptions(p, props.settings)
  const t0 = performance.now()
  const r = await exportPersonalizedVideo({ inputProps: props, ...options } as never)
  const ms = Math.round(performance.now() - t0)
  if (!r.ok) return { ok: false, prefs: p, options, error: r.error, reason: r.reason, ms }
  return { ok: true, prefs: p, options, ext: r.extension, mime: r.mimeType, warning: r.warning, ms, bytes: r.blob.size, probe: (r as any).probe ?? null, b64: b64(new Uint8Array(await r.blob.arrayBuffer())) }
}
w.__ready = true
