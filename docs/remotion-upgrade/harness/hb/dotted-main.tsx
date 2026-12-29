// Round 19b: a masonry gallery whose cards carry a dotted / dashed border (cardStyle), preview (Player) vs the web renderer's still.
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Player } from '@remotion/player'
import { AbsoluteFill } from 'remotion'
import { renderStillOnWeb } from '@remotion/web-renderer'
import { MasonryGallery, defaultMasonryGalleryProps } from '../../../../src/shared/personalization/templates/_upstream/rve-masonry-gallery/MasonryGallery'

const mk = (style: React.CSSProperties, radius = '18px') => () => (
  <AbsoluteFill><MasonryGallery {...defaultMasonryGalleryProps} borderRadius={radius} blocks={defaultMasonryGalleryProps.blocks.map((b) => ({ ...b, cardStyle: style }))} /></AbsoluteFill>
)
const V: Record<string, React.FC> = {
  'dot-6': mk({ border: '6px dotted #ffffff' }),
  'dot-3': mk({ border: '3px dotted #fde047' }, '10px'),
  'dash-5': mk({ border: '5px dashed #34d399' }),
}
const w = window as unknown as Record<string, any>
w.__ids = Object.keys(V).map((id) => ({ id }))
const b64 = async (blob: Blob) => { const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(bin) }
let root: ReturnType<typeof createRoot> | null = null
w.__mount = (id: string) => new Promise<void>((resolve) => {
  const host = document.getElementById('root')!
  root?.unmount(); host.innerHTML = ''
  const el = document.createElement('div'); el.id = 'probe'; host.appendChild(el)
  root = createRoot(el)
  root.render(<Player component={V[id] as never} compositionWidth={960} compositionHeight={540} fps={30} durationInFrames={90} initialFrame={60} style={{ width: 960, height: 540 }} controls={false} acknowledgeRemotionLicense />)
  setTimeout(resolve, 900)
})
w.__export = async (id: string) => {
  try {
    const r = await renderStillOnWeb({ composition: { id: `p-${id}`, component: V[id] as never, width: 960, height: 540, fps: 30, durationInFrames: 90, defaultProps: {} }, frame: 60, inputProps: {}, imageFormat: 'png' } as never)
    return { ok: true, png: await b64(await (r as { blob: () => Promise<Blob> }).blob()) }
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
}
w.__ready = true
