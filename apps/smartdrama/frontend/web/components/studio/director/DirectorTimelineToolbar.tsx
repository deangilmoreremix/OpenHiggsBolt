'use client'

import { useId, useState, type ReactNode } from 'react'
import { InputNumber, Slider } from 'antd'
import { AppstoreAddOutlined, CaretRightOutlined, DownOutlined, DownloadOutlined, KeyOutlined, LoadingOutlined, PauseOutlined, SlidersOutlined, UpOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { STUDIO_CANVAS_DROPDOWN_POPOVER_CLASS, StudioCanvasDropdownPopover, type StudioCanvasDropdownItem } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import './director-timeline-toolbar.css'

export type TimelineToolbarAction = StudioCanvasDropdownItem & { run: () => void }

export function DirectorTimelineToolbar({ playing, playhead, playbackEnd, duration, zoom, onPlay, onDuration, onZoom, onClose, shots, lanes, keyframes, actorActions, output, exporting, captureBusy }: {
  playing: boolean; playhead: number; playbackEnd: number; duration: number; zoom: number
  onPlay: () => void; onDuration: (value: number | null) => void; onZoom: (value: number) => void; onClose: () => void
  shots: TimelineToolbarAction[]; lanes: TimelineToolbarAction[]; keyframes: TimelineToolbarAction[]
  actorActions?: TimelineToolbarAction[]; output: TimelineToolbarAction[]; exporting: boolean; captureBusy: boolean
}) {
  const [open, setOpen] = useState<string | null>(null)
  const durationId = useId()
  const menu = (id: string, label: string, icon: ReactNode, items: TimelineToolbarAction[], disabledHint?: string) => (
    <StudioCanvasDropdownPopover key={id} open={open === id} onOpenChange={value => setOpen(value ? id : null)} placement={id === 'output' ? 'topRight' : 'topLeft'} autoAdjustOverflow
      ariaLabel={`Timeline ${label}`} items={items} onSelect={key => items.find(item => item.key === key)?.run()}
      trigger={<StudioCanvasTooltip title={disabledHint || label}>
        <button type="button" className={`director-timeline-tool${id === 'output' ? ' is-primary' : ''}`} aria-label={label} aria-haspopup="menu" aria-expanded={open === id} disabled={Boolean(disabledHint)}>
          <span aria-hidden>{icon}</span><span>{label}</span><DownOutlined className="director-timeline-tool__chevron" aria-hidden />
        </button>
      </StudioCanvasTooltip>} />
  )
  return <header className="director-timeline-toolbar" aria-label="Timeline actions">
    <div className="director-timeline-toolbar__playback" role="group" aria-label="Playback controls">
      <StudioCanvasTooltip title={playing ? 'Pause preview' : 'Play preview'}><button type="button" className="director-timeline-tool is-play" aria-label={playing ? 'Pause' : 'Play'} data-previz-step="playback" onClick={onPlay}>
        {playing ? <PauseOutlined aria-hidden /> : <CaretRightOutlined aria-hidden />}
      </button></StudioCanvasTooltip>
      <span className="director-timeline-toolbar__time" aria-label={`${playhead.toFixed(2)} s of ${playbackEnd.toFixed(2)} s`}><strong>{playhead.toFixed(2)}</strong><span>/ {playbackEnd.toFixed(2)} s</span></span>
    </div>
    <div className="director-timeline-toolbar__editing" role="group" aria-label="Animation editing">
      {shots.length ? menu('shots', 'Storyboard', <VideoCameraOutlined />, shots) : null}
      {menu('lanes', 'Add track', <AppstoreAddOutlined />, lanes, lanes.length ? undefined : 'All tracks added; add characters or cameras to the scene first')}
      {menu('keyframes', 'Keyframe', <KeyOutlined />, keyframes)}
      {actorActions ? menu('actor', 'Character action', <CaretRightOutlined />, actorActions) : null}
    </div>
    <div className="director-timeline-toolbar__output" role="group" aria-label="View and output">
      <StudioCanvasPopover open={open === 'view'} onOpenChange={value => setOpen(value ? 'view' : null)} trigger="click" placement="topRight" arrow={false} autoAdjustOverflow
        classNames={{ root: STUDIO_CANVAS_DROPDOWN_POPOVER_CLASS }}
        content={<div className="director-timeline-view" role="dialog" aria-label="Timeline view settings">
          <div className="director-timeline-view__row"><label htmlFor={durationId}>Edit duration</label><InputNumber id={durationId} aria-label="Timeline edit range (s)" min={0.1} step={0.5} value={duration} size="small" suffix=" s" onChange={onDuration} /></div>
          <div className="director-timeline-view__row"><span>Ruler zoom</span><Slider aria-label="Timeline ruler zoom" min={24} max={240} step={4} value={zoom} onChange={onZoom} tooltip={{formatter:value=>`${value} px/s`}} /></div>
          <p>Edit duration sets the range; playback and export stop at the last animation.</p>
        </div>}>
        <StudioCanvasTooltip title="Adjust edit duration and ruler"><button type="button" className="director-timeline-tool" aria-label="Timeline view" aria-haspopup="dialog" aria-expanded={open === 'view'} data-previz-step="ruler"><SlidersOutlined aria-hidden /><span className="director-timeline-tool__view-label">View</span></button></StudioCanvasTooltip>
      </StudioCanvasPopover>
      {menu('output', exporting ? 'Exporting' : 'Export video', exporting ? <LoadingOutlined spin /> : <DownloadOutlined />, output, captureBusy ? 'Recording or exporting, please wait' : undefined)}
      <StudioCanvasTooltip title="Collapse timeline"><button type="button" className="director-timeline-tool is-icon" aria-label="Collapse timeline" onClick={onClose}><UpOutlined aria-hidden /></button></StudioCanvasTooltip>
    </div>
  </header>
}
