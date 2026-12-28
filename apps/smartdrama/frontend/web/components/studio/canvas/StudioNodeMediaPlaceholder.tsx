'use client'

import { PictureOutlined, ReloadOutlined, VideoCameraOutlined } from '@ant-design/icons'
import { StudioCanvasTooltip } from './StudioCanvasTooltip'

export function StudioNodeMediaPlaceholder({ kind, failed, onRetry }: {
  kind: 'image' | 'video'
  failed: boolean
  onRetry?: () => void
}) {
  const label = kind === 'image' ? 'Image' : 'Video'
  return (
    <div className={`studio-node-media-placeholder${failed ? ' is-failed nodrag' : ''}`} role="status">
      <span className="studio-node-media-placeholder__icon" aria-hidden>
        {kind === 'image' ? <PictureOutlined /> : <VideoCameraOutlined />}
      </span>
      <span>{failed ? `${label} preview failed to load` : `Loading ${label} preview…`}</span>
      {failed && onRetry ? (
        <StudioCanvasTooltip title="Reload media preview">
          <button type="button" onClick={event => { event.stopPropagation(); onRetry() }}>
            <ReloadOutlined aria-hidden />Reload
          </button>
        </StudioCanvasTooltip>
      ) : null}
    </div>
  )
}
