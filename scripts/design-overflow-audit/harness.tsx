// Built by scripts/audit-design-overflow.mjs. Renders each registered design in the real Remotion Player and measures where its text lands.
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Player } from '@remotion/player'
import '@/shared/personalization/templates/catalog'
import { listRemotionDesignTemplates } from '@/shared/personalization/templates/registry'
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition'
import { applyDesignTemplate, createDefaultPreviewSettings } from '@/shared/personalization/preview/presets'
const abs = (p: string) => new URL(p, location.href).href
let root: any
;(window as any).designs = () => listRemotionDesignTemplates().map((t: any) => ({ id: t.id, category: t.category, role: t.role }))
;(window as any).audit = async (designId: string, slot: string, brand: any, frame: number) => {
  const base = createDefaultPreviewSettings({ durationInFrames: 150, showEndCard: false, brandColors: { primary: '#0b6e4f', accent: '#f2b705', text: '#ffffff', backgroundDim: 0.35 } })
  const ctx = { businessName: brand.businessName, headline: brand.headline, offer: brand.offer, cta: brand.cta }
  const settings = applyDesignTemplate(base, designId, ctx as any, slot as any)
  const props = { videoUrl: abs('/src.mp4'), posterUrl: null, isImageSource: false, settings, brand: { logoUrl: null, productUrl: null, serviceUrl: null, phone: '(555) 010-2030', website: 'brightsmile.example', ...brand } } as any
  const holder = document.getElementById('stage')!; holder.innerHTML = ''
  const mount = document.createElement('div'); holder.appendChild(mount)
  root?.unmount(); root = createRoot(mount)
  const ref = React.createRef<any>()
  root.render(<Player ref={ref} component={PersonalizationComposition as any} inputProps={props} durationInFrames={150} compositionWidth={1920} compositionHeight={1080} fps={30} style={{ width: 1920, height: 1080 }} controls={false} clickToPlay={false} acknowledgeRemotionLicense />)
  await new Promise((r) => setTimeout(r, 500))
  ref.current.pause(); ref.current.seekTo(frame)
  await new Promise((r) => setTimeout(r, 700))
  const stage = holder.getBoundingClientRect()
  const designShown = !!holder.querySelector('[data-remotion-design-id]')
  const out: any[] = []; const truncated: string[] = []
  const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.nodeValue || '').trim(); if (!text) continue
    const el = (n as Text).parentElement as HTMLElement; if (!el) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none') continue
    let opacity = 1; for (let e: HTMLElement | null = el; e && e !== holder; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity || '1')
    if (opacity < 0.2) continue // still fading in/out: not what the frame settles on
    const range = document.createRange(); range.selectNodeContents(n)
    const r = range.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue
    const rect = { left: Math.round(r.left - stage.left), top: Math.round(r.top - stage.top), right: Math.round(r.right - stage.left), bottom: Math.round(r.bottom - stage.top) }
    if (rect.left < -4 || rect.top < -4 || rect.right > 1924 || rect.bottom > 1084) out.push({ text: text.slice(0, 50), ...rect })
    if ((cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) || /(…|\.\.\.)$/.test(text)) truncated.push(text.slice(0, 50))
  }
  return { designShown, outsideFrame: out, truncated }
}
;(window as any).ready = true
