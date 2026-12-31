/** Preview (Player DOM) vs export still (captureCompositionFrame) for the harness masonry designs; same hooks as the remix harness audit.tsx (__cmpInfo/__cmpMount/__cmpCapture). */
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Player } from '@remotion/player'
import { PersonalizationComposition } from '../../../../src/shared/personalization/preview/PersonalizationComposition'
import { createDefaultPreviewSettings, applyDesignTemplate, totalDurationInFrames } from '../../../../src/shared/personalization/preview/presets'
import { captureCompositionFrame } from '../../../../src/shared/personalization/preview/webStill'
import { getRemotionDesignTemplate } from '../../../../src/shared/personalization/templates'
import { setCardEdgeProbeEnabled, setCardProbePictureEnabled } from '../../../../src/shared/personalization/templates/designs/webExportCompat/cardEdgeProbe'
import { setMasonryCardTileMode } from '../../../../src/shared/personalization/templates/designs/webExportCompat/MasonryCardsCanvasExport'
import { registerQ33Designs } from './q33-designs'
import type { PreviewInputProps } from '../../../../src/shared/personalization/preview/types'

const w = window as unknown as Record<string, any>
registerQ33Designs()
w.__masonryUnsupported = (reason: string) => { ((w.__mu as string[] | undefined) ?? (w.__mu = [])).push(reason) }
w.__masonryEdgeProbe = setCardEdgeProbeEnabled; w.__masonryProbePic = setCardProbePictureEnabled; w.__masonryCardTile = setMasonryCardTileMode
const DATA = { businessName: 'Smith & Sons Plumbing and Heating', headline: 'Same-day repairs you can trust', offer: '20% off this week', cta: 'Book online today', phone: '+1 (555) 010-9999', website: 'www.smithandsons.com', tagline: 'Family owned since 1985' }
const POSTER = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1600"><rect width="1600" height="1600" fill="#2b3140"/></svg>')}`
function buildDesign(id: string, aspect: string) {
  const d = getRemotionDesignTemplate(id); if (!d) return null
  const brand = { ...DATA, logoUrl: null, productUrl: null, serviceUrl: null } as unknown as PreviewInputProps['brand']
  let settings = applyDesignTemplate(createDefaultPreviewSettings({ aspectRatio: aspect as never, showEndCard: false }), id, { ...DATA } as never, 'overlay')
  settings = { ...settings, showEndCard: false }
  return { props: { videoUrl: null, posterUrl: POSTER, isImageSource: true, audioUrl: null, settings, brand } as PreviewInputProps }
}
let cmpRoot: ReturnType<typeof createRoot> | null = null
w.__cmpInfo = (c: any) => { const b = buildDesign(c.id, c.aspect); if (!b) return null; const s = b.props.settings; return { width: s.width, height: s.height, frames: totalDurationInFrames(s), fps: s.fps } }
w.__cmpMount = (c: any) => new Promise<boolean>((resolve) => {
  const b = buildDesign(c.id, c.aspect); if (!b) return resolve(false)
  const s = b.props.settings
  cmpRoot?.unmount(); const root = document.getElementById('root')!; root.innerHTML = ''
  const el = document.createElement('div'); el.id = 'stage'; root.appendChild(el); cmpRoot = createRoot(el)
  cmpRoot.render(<Player component={PersonalizationComposition as never} inputProps={b.props as never} compositionWidth={s.width} compositionHeight={s.height} fps={s.fps} durationInFrames={totalDurationInFrames(s)} initialFrame={c.frame} style={{ width: s.width, height: s.height }} controls={false} acknowledgeRemotionLicense />)
  setTimeout(() => resolve(true), 900)
})
w.__cmpCapture = async (c: any) => {
  const b = buildDesign(c.id, c.aspect); if (!b) return { ok: false, error: 'unknown design' }
  const r = await captureCompositionFrame({ inputProps: b.props, frame: c.frame })
  if (!r.ok) return { ok: false, error: r.error }
  const buf = new Uint8Array(await r.blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return { ok: true, png: btoa(bin) }
}
w.__ready = true
