/** Stage vs Step 4 vs export: the production OverlayEditor (poster stage), the production Player+PersonalizationComposition and exportPersonalizedVideo, same project. */
import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Player } from '@remotion/player'
import { OverlayEditor } from '../../../../src/shared/personalization/guided/OverlayEditor'
import { PersonalizationComposition } from '../../../../src/shared/personalization/preview/PersonalizationComposition'
import { createDefaultPreviewSettings, totalDurationInFrames } from '../../../../src/shared/personalization/preview/presets'
import { exportPersonalizedVideo } from '../../../../src/shared/personalization/webExport'
import { __setSettings } from './DemoStub'

const w = window as unknown as Record<string, any>
const svg = (wd: number, h: number) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${wd}" height="${h}"><rect width="${wd}" height="${h}" fill="#101820"/></svg>`)}`
let edRoot: Root | null = null, plRoot: Root | null = null
function build(o: { aspect: string; y: number; text: string; weight?: number; italic?: boolean; para?: number }) {
  let settings: any = createDefaultPreviewSettings({ aspectRatio: o.aspect as never, showEndCard: false, durationInFrames: 60 })
  settings.layers = settings.layers.map((l: any) => l.kind === 'headline' ? { ...l, text: o.text, y: o.y, visible: true, typography: { ...(o.weight ? { fontWeight: o.weight } : {}), ...(o.italic ? { italic: true } : {}), ...(o.para ? { paragraphSpacing: o.para } : {}) } } : { ...l, visible: false })
  settings = { ...settings, brandColors: { ...settings.brandColors, backgroundDim: 0 } }
  const brand = { businessName: '', headline: o.text, offer: '', cta: '', phone: '', website: '', logoUrl: null, productUrl: null, serviceUrl: null, tagline: '' }
  return { videoUrl: null, posterUrl: svg(settings.width, settings.height), isImageSource: true, audioUrl: null, settings, brand } as any
}
w.__stageMount = (o: any) => new Promise<void>((resolve) => {
  const props = build(o); w.__props = props
  __setSettings(props.settings)
  edRoot?.unmount(); plRoot?.unmount()
  edRoot = createRoot(document.getElementById('ed')!); plRoot = createRoot(document.getElementById('pl')!)
  edRoot.render(<OverlayEditor inputProps={props} showOptionPanels={false} />)
  const s = props.settings
  plRoot.render(<Player component={PersonalizationComposition as never} inputProps={props} compositionWidth={s.width} compositionHeight={s.height} fps={s.fps} durationInFrames={totalDurationInFrames(s)} initialFrame={30} style={{ width: 960, aspectRatio: `${s.width}/${s.height}` }} controls={false} acknowledgeRemotionLicense />)
  setTimeout(resolve, 2500)
})
const b64 = (buf: Uint8Array) => { let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(bin) }
w.__stageExport = async () => {
  const r = await exportPersonalizedVideo({ inputProps: w.__props })
  if (!r.ok) return { ok: false, error: (r as any).error, reason: (r as any).reason }
  return { ok: true, ext: r.extension, b64: b64(new Uint8Array(await r.blob.arrayBuffer())), w: w.__props.settings.width, h: w.__props.settings.height }
}
w.__ready = true
