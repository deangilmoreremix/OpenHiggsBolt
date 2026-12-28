'use client'

import { useEffect, useRef, useState } from 'react'
import { Button, Checkbox, Modal, Progress } from 'antd'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioPanelSelectTrigger } from '@/components/studio/composer/StudioPanelSelectTrigger'
import { canvasApiReadPost } from '@/utils/canvas/canvasApiClient'
import { unwrap } from '@/utils/business/shared'
import type { EnumDictGroup } from '@/types/business-api'
import { directorRecordingDimensions } from '@/utils/studio/directorRecordingResolution'
import './director-recording.css'

type RecordingMode = 'active_camera' | 'director'
const MODES = [
  { key: 'active_camera', label: 'Camera view (by camera track or previewed storyboard)' },
  { key: 'director', label: 'Director view (current viewpoint)' }
]
const modalClass = 'create-flow-modal director-recording-modal'

/** 配置、进度及取消确认共用画布弹窗外壳，录制逻辑仍由监视器负责。 */
export function DirectorRecordingDialogs({ open, recording, duration, progress, mode, resolution, burn, disabledReason,
  onClose, onModeChange, onResolutionChange, onBurnChange, onStart, onAbort
}: {
  open: boolean; recording: boolean; duration: number; progress: number; mode: RecordingMode; resolution: string; burn: boolean
  disabledReason: string; onClose: () => void; onModeChange: (mode: RecordingMode) => void
  onResolutionChange: (resolution: string) => void; onBurnChange: (burn: boolean) => void; onStart: () => void; onAbort: () => void
}) {
  const [menu, setMenu] = useState<'mode' | 'resolution' | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [resolutions, setResolutions] = useState<Array<{ key: string; label: string }>>([])
  const [resolutionError, setResolutionError] = useState('')
  const [revision, setRevision] = useState(0)
  const resolutionRef = useRef(resolution)
  useEffect(() => { resolutionRef.current = resolution }, [resolution])
  useEffect(() => {
    if (!open) return
    let active = true
    void canvasApiReadPost<EnumDictGroup[]>('/api/user/dict/enum/list', { enumTypes: ['DirectorRecordingResolutionEnum'] })
      .then(unwrap).then(groups => {
        const options = groups.find(group => group.enumType === 'DirectorRecordingResolutionEnum')?.items.map(item => {
          directorRecordingDimensions(item.value)
          return { key: item.value, label: item.desc }
        }) ?? []
        if (!options.length) throw new Error('Recording resolution not configured')
        if (active) { setResolutionError(''); setResolutions(options); if (!options.some(item => item.key === resolutionRef.current)) onResolutionChange(options[0].key) }
      }).catch(error => { if (active) setResolutionError(error instanceof Error ? error.message : 'Failed to read resolutions') })
    return () => { active = false }
  }, [open, revision, onResolutionChange])
  const blocked = disabledReason || resolutionError || (!resolutions.some(item => item.key === resolution) ? 'Reading resolutions' : '')
  const seconds = Math.min(120, Math.max(0, duration))
  return <>
    <Modal open={open} title="Record blockout previz" className={modalClass} centered width={480}
      onCancel={() => { setMenu(null); onClose() }}
      footer={<>
        <Button onClick={() => { setMenu(null); onClose() }}>Cancel</Button>
        <StudioCanvasTooltip title={blocked || 'Start recording blockout previz'}>
          <Button type="primary" disabled={Boolean(blocked)} onClick={() => { setMenu(null); setConfirmCancel(false); onStart() }}>Start recording</Button>
        </StudioCanvasTooltip>
      </>}>
      <div className="director-recording-form">
        <p className="director-recording-summary">Recording is free<span>30 fps · {seconds}  s</span></p>
        {duration > 120 ? <p className="director-recording-hint">Only the first 120 s are recorded.</p> : null}
        <div className="director-recording-field"><span>Recording view</span>
          <StudioCanvasDropdownPopover placement="bottomLeft" autoAdjustOverflow open={open && menu === 'mode'}
            onOpenChange={value => setMenu(value ? 'mode' : null)} ariaLabel="Recording view" items={MODES} activeKey={mode}
            onSelect={key => onModeChange(key as RecordingMode)}
            trigger={<StudioPanelSelectTrigger label={MODES.find(item => item.key === mode)?.label} ariaLabel="Recording view" aria-haspopup="menu" aria-expanded={menu === 'mode'} />} />
        </div>
        <div className="director-recording-field"><span>Resolution</span>
          <StudioCanvasDropdownPopover placement="bottomLeft" autoAdjustOverflow open={open && menu === 'resolution'}
            onOpenChange={value => setMenu(value ? 'resolution' : null)} ariaLabel="Recording resolution" items={resolutions} activeKey={resolution}
            onSelect={onResolutionChange}
            trigger={<StudioPanelSelectTrigger label={resolutions.find(item => item.key === resolution)?.label || 'Reading resolutions…'} ariaLabel="Recording resolution" aria-haspopup="menu" aria-expanded={menu === 'resolution'} />} />
        </div>
        {disabledReason ? <p className="director-recording-hint" role="status">{disabledReason}</p> : null}
        {resolutionError ? <p role="alert">{resolutionError}<Button size="small" onClick={() => setRevision(value => value + 1)}>Reload</Button></p> : null}
        <Checkbox checked={burn} onChange={event => onBurnChange(event.target.checked)}>Burn in name tags</Checkbox>
        <p className="director-recording-hint">Uploads to the current canvas as a video node.</p>
      </div>
    </Modal>
    <Modal open={recording} title="Recording blockout previz…" className={modalClass} centered width={480}
      closable={false} mask={{ closable: false }} keyboard={false}
      footer={<Button danger onClick={() => setConfirmCancel(true)}>Cancel recording</Button>}>
      <p className="director-recording-hint" role="status">Recording along the timeline; keep this page visible.</p>
      <Progress percent={Math.min(100, Math.max(0, Math.round(progress / Math.max(seconds, 1) * 100)))} />
    </Modal>
    <Modal open={recording && confirmCancel} title="Cancel recording?" className={modalClass} centered width={420}
      onCancel={() => setConfirmCancel(false)}
      footer={<><Button onClick={() => setConfirmCancel(false)}>Continue recording</Button>
        <Button danger type="primary" onClick={() => { setConfirmCancel(false); onAbort() }}>Cancel recording</Button></>}>
      <p className="director-recording-hint">Canceling discards the unsaved recording.</p>
    </Modal>
  </>
}
