'use client'
import { PlusOutlined } from '@ant-design/icons'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'

export function PrevizKeyframeAction({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return <StudioCanvasTooltip title={disabled ? 'Unlock the object first' : `Record ${label} at current frame`}>
    <button type="button" className="pv-add-keyframe" aria-label={`Set ${label} keyframe`} disabled={disabled} onClick={onClick}>
      <PlusOutlined aria-hidden />Keyframe
    </button>
  </StudioCanvasTooltip>
}
