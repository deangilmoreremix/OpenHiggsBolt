// Built by scripts/check-text-parity.mjs. Renders ONE composition two ways with the app's own code and lets the driver compare where the text lands:
//   preview(case): the live Remotion <Player> (what the customer sees), seeked to a frame
//   exportCase(case): exportPersonalizedVideo (the Remotion web renderer, what they download)
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Player } from '@remotion/player'
import { exportPersonalizedVideo } from '@/shared/personalization/webExport'
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition'
import '@/shared/personalization/templates/catalog'
import { listRemotionDesignTemplatesByCategory } from '@/shared/personalization/templates/registry'
import { DEFAULT_CAPTION_STYLE } from '@/shared/personalization/preview/captions'
import { applyDesignTemplate, createDefaultPreviewSettings, createLayoutLayers, totalDurationInFrames } from '@/shared/personalization/preview/presets'
const abs = (p: string) => new URL(p, location.href).href
const FPS = 30, FRAME = 75
const build = (c: any) => {
  let designId: string | null = null
  if (c.designCategory) { const list = listRemotionDesignTemplatesByCategory(c.designCategory); designId = list[(c.designIndex ?? 0) % Math.max(1, list.length)]?.id ?? null }
  const layout = c.layout || 'business-introduction', aspectRatio = c.aspect || '16:9'
  let layers = createLayoutLayers(layout, aspectRatio) as any[]
  if (c.layerPatch) layers = layers.map((l) => ({ ...l, ...(c.layerPatch[l.kind] || {}) }))
  const settings = createDefaultPreviewSettings({ layout, aspectRatio, layers, durationInFrames: 120, showEndCard: false, brandColors: { primary: '#0b6e4f', accent: '#f2b705', text: '#ffffff', backgroundDim: 0.35 }, ...(c.settings || {}), ...(c.captions ? { captions: { enabled: true, language: c.captions.language, cues: [{ id: 'c1', start: 0, end: 4, text: c.captions.text }], style: { ...DEFAULT_CAPTION_STYLE, ...(c.captions.style || {}) } } } : {}) })
  const brandCtx = { businessName: 'Bright Smile Dental', headline: 'Gentle care for the whole family', offer: 'Free first check-up', cta: 'Book online today', ...(c.brand || {}) }
  const withDesign = designId ? applyDesignTemplate(settings, designId, brandCtx as any, c.designSlot || 'overlay') : settings
  return { videoUrl: abs('/src.mp4'), posterUrl: null, isImageSource: false, settings: withDesign, brand: { businessName: 'Bright Smile Dental', headline: 'Gentle care for the whole family', offer: 'Free first check-up', cta: 'Book online today', phone: '(555) 010-2030', website: 'brightsmile.example', logoUrl: null, productUrl: null, serviceUrl: null, ...(c.brand || {}) } } as any
}
let root: any
;(window as any).preview = async (c: any) => {
  const props = build(c)
  const holder = document.getElementById('stage')!
  holder.style.width = props.settings.width + 'px'; holder.style.height = props.settings.height + 'px'; holder.innerHTML = ''; const mount = document.createElement('div'); holder.appendChild(mount)
  root?.unmount(); root = createRoot(mount)
  const ref = React.createRef<any>()
  root.render(<Player ref={ref} component={PersonalizationComposition as any} inputProps={props} durationInFrames={totalDurationInFrames(props.settings)} compositionWidth={props.settings.width} compositionHeight={props.settings.height} fps={FPS} style={{ width: props.settings.width, height: props.settings.height }} controls={false} clickToPlay={false} acknowledgeRemotionLicense />)
  await new Promise((r) => setTimeout(r, 1200))
  ref.current.pause(); ref.current.seekTo(FRAME)
  await new Promise((r) => setTimeout(r, 1500))
  return { designShown: !!document.querySelector('[data-remotion-design-id]'), designId: props.settings.layers.find((l: any) => l.designId)?.designId ?? null }
}
;(window as any).exportCase = async (c: any) => {
  const r = await exportPersonalizedVideo({ inputProps: build(c) })
  if (!r.ok) return { ok: false, error: r.error }
  const buf = new Uint8Array(await r.blob.arrayBuffer()); let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000) as any)
  return { ok: true, b64: btoa(s) }
}
;(window as any).designIds = (cat: string) => listRemotionDesignTemplatesByCategory(cat as any).map((t: any) => t.id)
;(window as any).ready = true
