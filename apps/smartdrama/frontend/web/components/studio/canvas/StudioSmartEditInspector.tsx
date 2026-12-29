'use client'

import { useState } from 'react'
import { InputNumber } from 'antd'
import { StudioCanvasDropdownPopover } from './StudioCanvasDropdownMenu'
import type { SmartEditCommand, SmartEditRect, SmartEditTextAnim, SmartEditTransitionType } from '@/types/studio'
import type { SmartEditItem } from '@/utils/studio/smartEditCommands'
import { SMART_EDIT_OVERLAY_RECT } from '@/utils/studio/studioSmartEdit'

export function StudioSmartEditInspector({ item, disabled, command, videoIndex, videoCount }: { item?: SmartEditItem; disabled: boolean; command: (command: SmartEditCommand) => void; videoIndex: number | null; videoCount: number }) {
  if (!item) return <aside className="studio-smart-edit-inspector"><strong>Clip properties</strong><p>Select a clip to adjust trim, volume and effects. Drag edges to trim, or type values here.</p></aside>
  const rect = 'rect' in item ? item.rect : 'overlayRect' in item ? item.overlayRect ?? SMART_EDIT_OVERLAY_RECT : undefined
  const setRect = (key: keyof SmartEditRect, value: number) => {
    if (!rect) return
    const next = { ...rect, [key]: value }
    next.x = Math.min(next.x, 1 - next.w); next.y = Math.min(next.y, 1 - next.h)
    command('text' in item ? { type: 'updateText', clipId: item.id, patch: { rect: next } } : { type: 'setOverlayRect', clipId: item.id, rect: next })
  }
  const number = (label: string, value: number, onChange: (value: number) => void, min = 0, max = 86400, step = 0.1, precision = 3) => <label>{label}<InputNumber aria-label={label} size="small" value={value} min={min} max={max} step={step} precision={precision} disabled={disabled} onChange={(next) => { if (next != null && Number.isFinite(next)) onChange(next) }} /></label>
  return <aside className="studio-smart-edit-inspector"><strong>Clip properties</strong>
    {'invalid' in item && item.invalid ? <p role="alert">Source invalid; delete this clip and add the asset again.</p> : null}
    {videoIndex != null
      ? number('Order', videoIndex + 1, (index) => command({ type: 'reorderVideoClip', clipId: item.id, toIndex: Math.round(index) - 1 }), 1, videoCount, 1, 0)
      : number('Timeline start (s)', item.timelineStartSeconds, (time) => command({ type: 'moveClip', clipId: item.id, timelineStartSeconds: time }))}
    {'range' in item ? <>
      {number('Source in (s)', item.range.startSeconds, (start) => command({ type: 'trimClip', clipId: item.id, range: { ...item.range, startSeconds: start } }), 0, item.range.endSeconds - 0.001)}
      {number('Source out (s)', item.range.endSeconds, (end) => command({ type: 'trimClip', clipId: item.id, range: { ...item.range, endSeconds: end } }), item.range.startSeconds + 0.001, item.sourceDurationSeconds)}
      {number('Volume', item.volume, (volume) => command({ type: 'setVolume', clipId: item.id, volume }), 0, 1, 0.05)}
    </> : <>
      {number('Duration (s)', item.durationSeconds, (durationSeconds) => command({ type: 'updateText', clipId: item.id, patch: { durationSeconds } }), 0.04)}
      <label>Text<textarea aria-label="Clip text" disabled={disabled} value={item.text} maxLength={2000} onChange={(event) => command({ type: 'updateText', clipId: item.id, patch: { text: event.target.value } })} /></label>
    </>}
    {'track' in item && item.track === 'video' ? <>
      <SmartEditSelect ariaLabel={'Transition'} value={item.transitionOut?.type || 'cut'} disabled={disabled}
        options={[[ 'cut', 'Cut'], ['fade', 'Fade'], ['dissolve', 'Dissolve'], ['wipe', 'Erase']]}
        onChange={(value) => command({ type: 'setTransition', clipId: item.id, transitionOut: { type: value as SmartEditTransitionType, durationSeconds: value === 'cut' ? 0 : 0.5 } })} />
      {item.transitionOut?.type !== 'cut' && item.transitionOut ? number('Transition duration (s)', item.transitionOut.durationSeconds, (durationSeconds) => command({ type: 'setTransition', clipId: item.id, transitionOut: { type: item.transitionOut!.type, durationSeconds } }), 0, item.range.endSeconds - item.range.startSeconds) : null}
    </> : null}
    {rect ? <div className="studio-smart-edit-inspector__rect">{(['x', 'y', 'w', 'h'] as const).map((key) => <div key={key}>{number(`Picture ${key}`, rect[key], (value) => setRect(key, value), key === 'w' || key === 'h' ? 0.02 : 0, 1, 0.02)}</div>)}</div> : null}
    {'fontSize' in item ? <>
      {number('Font size', item.fontSize, (fontSize) => command({ type: 'updateText', clipId: item.id, patch: { fontSize } }), 8, 200, 1)}
      <label>Text color<input type="color" aria-label="Text color" value={item.color} disabled={disabled} onChange={(event) => command({ type: 'updateText', clipId: item.id, patch: { color: event.target.value } })} /></label>
      <SmartEditSelect ariaLabel={'Text animation'} value={item.animation} disabled={disabled}
        options={[[ 'none', '\u65e0'], ['fade', 'Fade'], ['slide', 'Offset']]}
        onChange={(value) => command({ type: 'updateText', clipId: item.id, patch: { animation: value as SmartEditTextAnim } })} />
    </> : null}
    <button type="button" disabled={disabled} className="studio-smart-edit-inspector__delete" onClick={() => command({ type: 'removeClip', clipId: item.id })}>Delete clip</button>
  </aside>
}


function SmartEditSelect({ ariaLabel, value, options, disabled, onChange }: {
  ariaLabel: string
  value: string
  options: string[][]
  disabled: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const selected = options.find(([key]) => key === value)
  return <label className="studio-smart-edit-inspector__select-label">{ariaLabel}
    <StudioCanvasDropdownPopover open={open} onOpenChange={setOpen} placement="top" ariaLabel={ariaLabel}
      activeKey={value} items={options.map(([key, label]) => ({ key, label }))} onSelect={onChange}
      trigger={<button type="button" className="studio-smart-edit-inspector__select" disabled={disabled}>{selected?.[1] || value}<span aria-hidden>{'\u2304'}</span></button>} />
  </label>
}
