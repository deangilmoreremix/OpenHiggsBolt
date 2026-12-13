'use client'

/**
 * "Improve picture" and "Zoom & view" for the before/after preview. Both change only how the person sees the preview
 * (a CSS filter and a transform on the player's wrapper); nothing is saved, exported or sent anywhere, and no credits are used.
 */
import React, { useState } from 'react'
import {
  PICTURE_CONTROLS, PICTURE_PRESETS, ZOOM_STEPS, VIEW_DEFAULTS, activePictureCount, buildFilter, isViewDefault,
  matchingPreset, nextZoomStep, normalizePicture, normalizeView,
} from '../../../lib/playback/viewAdjust.js'

export type ViewState = { zoom: number; panX: number; panY: number; rotate: number; flipH: boolean; flipV: boolean; fit: string }
type Picture = Record<string, number>

const ACCENT = '#29d3f2'
const box: React.CSSProperties = {
  flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '6px 10px',
  background: 'rgba(5, 7, 10, 0.9)', borderTop: '1px solid rgba(148, 163, 184, 0.15)', color: '#cbd5e1', fontSize: 11,
}
const pill = (on = false): React.CSSProperties => ({
  height: 28, padding: '0 10px', borderRadius: 8, fontSize: 11, cursor: 'pointer',
  background: on ? 'rgba(41, 211, 242, 0.15)' : 'rgba(15, 23, 42, 0.8)', color: on ? '#e0f7ff' : '#e2e8f0',
  border: `1px solid ${on ? ACCENT : 'rgba(148, 163, 184, 0.35)'}`,
})

export interface ViewerAdjustProps {
  picture: Picture
  onPicture: (next: Picture) => void
  /** Hold-to-compare state, owned by the player. */
  onCompare: (on: boolean) => void
  view: ViewState
  onView: (next: ViewState) => void
}

/** The CSS filter for a picture adjustment, or undefined when nothing is changed. */
export function pictureOverrideCss(picture: Picture): string | undefined {
  const css = buildFilter(picture)
  return css === 'none' ? undefined : css
}

export function ViewerAdjustPanel(p: ViewerAdjustProps): React.JSX.Element {
  const [tab, setTab] = useState<'picture' | 'view' | null>(null)
  const count = activePictureCount(p.picture)
  const current = matchingPreset(p.picture)
  return (
    <div data-testid="viewer-adjust" style={{ display: 'contents' }}>
      <div style={box}>
        <span style={{ opacity: 0.7 }}>Viewing only</span>
        <button data-help="improve picture" type="button" data-viewer-panel="picture" aria-pressed={tab === 'picture'} style={pill(tab === 'picture')} onClick={() => setTab(tab === 'picture' ? null : 'picture')}>
          Improve picture{count ? ` (${count})` : ''}
        </button>
        <button data-help="zoom and view" type="button" data-viewer-panel="view" aria-pressed={tab === 'view'} style={pill(tab === 'view')} onClick={() => setTab(tab === 'view' ? null : 'view')}>
          Zoom &amp; view{!isViewDefault(p.view) ? ' •' : ''}
        </button>
      </div>
      {tab === 'picture' ? (
        <div style={box} data-testid="viewer-picture-panel">
          {Object.entries(PICTURE_PRESETS).map(([id, pr]) => (
            <button data-help-name={(pr as { label: string }).label} data-help-text="A one-click picture look. It changes how you see the video, not the video itself." key={id} type="button" data-picture-preset={id} aria-pressed={current === id} style={pill(current === id)} onClick={() => p.onPicture({ ...(pr as { values: Picture }).values })}>
              {(pr as { label: string }).label}
            </button>
          ))}
          <div style={{ flexBasis: '100%', display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>
            {PICTURE_CONTROLS.map((c: { key: string; label: string; min: number; max: number; unit: string }) => (
              <label key={c.key} style={{ display: 'grid', gap: 2 }}>
                <span>{c.label} {p.picture[c.key]}{c.unit}</span>
                <input type="range" data-picture-control={c.key} min={c.min} max={c.max} value={p.picture[c.key]} style={{ accentColor: ACCENT }} onChange={(e) => p.onPicture(normalizePicture({ ...p.picture, [c.key]: Number(e.target.value) }))} />
              </label>
            ))}
          </div>
          <button
            type="button" data-picture-compare style={pill()}
            onPointerDown={() => p.onCompare(true)} onPointerUp={() => p.onCompare(false)} onPointerLeave={() => p.onCompare(false)} onPointerCancel={() => p.onCompare(false)}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); p.onCompare(true) } }}
            onKeyUp={() => p.onCompare(false)} onBlur={() => p.onCompare(false)}
          >
            Hold to compare
          </button>
          <button type="button" data-picture-reset style={pill()} disabled={count === 0} onClick={() => p.onPicture(normalizePicture({}))}>Reset picture</button>
          <span style={{ flexBasis: '100%', opacity: 0.7 }}>Applies to the whole preview, including your text and logo. It changes only how you see it, not the video or the download.</span>
        </div>
      ) : null}
      {tab === 'view' ? (
        <div style={box} data-testid="viewer-view-panel">
          <button type="button" data-zoom-out style={pill()} aria-label="Zoom out" disabled={p.view.zoom <= 1} onClick={() => p.onView(normalizeView({ ...p.view, zoom: nextZoomStep(p.view.zoom, -1) }))}>−</button>
          <span data-zoom-readout style={{ minWidth: 44, textAlign: 'center' }}>{Math.round(p.view.zoom * 100)}%</span>
          <button type="button" data-zoom-in style={pill()} aria-label="Zoom in" onClick={() => p.onView(normalizeView({ ...p.view, zoom: nextZoomStep(p.view.zoom, 1) }))}>+</button>
          {ZOOM_STEPS.filter((z: number) => z > 1).map((z: number) => (
            <button key={z} type="button" data-zoom={z} aria-pressed={p.view.zoom === z} style={pill(p.view.zoom === z)} onClick={() => p.onView(normalizeView({ ...p.view, zoom: z }))}>{Math.round(z * 100)}%</button>
          ))}
          <button type="button" data-view="rotate-cw" style={pill()} onClick={() => p.onView(normalizeView({ ...p.view, rotate: p.view.rotate + 90 }))}>Rotate</button>
          <button type="button" data-view="flip-h" aria-pressed={p.view.flipH} style={pill(p.view.flipH)} onClick={() => p.onView(normalizeView({ ...p.view, flipH: !p.view.flipH }))}>Flip</button>
          <button type="button" data-view="reset" style={pill()} disabled={isViewDefault(p.view)} onClick={() => p.onView({ ...VIEW_DEFAULTS })}>Reset view</button>
          <span style={{ flexBasis: '100%', opacity: 0.7 }}>Drag the picture to move it while zoomed. This changes only how you see it, not the video or the download.</span>
        </div>
      ) : null}
    </div>
  )
}
