'use client'

import type { CanvasCollaborationConnectionStatus } from '@/hooks/studio/useCanvasProjectWorkspace'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { StudioIconGlyph } from '@/components/studio/theme/StudioIconGlyph'
import './studio-canvas-assistant-connection.css'

export function canvasAssistantConnectionReason(status: CanvasCollaborationConnectionStatus, error?: string | null) {
  return status === 'paused'
    ? `${error || 'Canvas connection paused'}. Reconnecting; your input is kept.`
    : 'Restoring canvas connection; keep editing and send after it\'s back.'
}

/** 协作恢复由工作区完成。这里只说明状态，不提供手动重连。 */
export function StudioCanvasAssistantConnectionStatus({ status, error, recovering = true }: {
  status: CanvasCollaborationConnectionStatus
  error?: string | null
  recovering?: boolean
}) {
  const held = status === 'paused' && !recovering
  const title = held
    ? (error || 'Canvas connection paused')
    : status === 'reconnecting' || status === 'paused'
      ? 'Reconnecting canvas'
      : status === 'connected'
        ? 'Syncing canvas'
        : 'Connecting canvas'
  return <section className={`canvas-assistant-connection${held ? ' is-held' : ' is-connecting'}`} aria-label="Canvas connection status">
    {held ? <StudioCanvasTooltip trigger={['hover', 'focus', 'click']} title={<span className="canvas-assistant-connection__reason" tabIndex={0}>{error || 'Canvas connection paused'}</span>}>
      <button type="button" className="canvas-assistant-connection__details" aria-label={`Connection details: ${error || 'canvas connection paused'}`}>
        <StudioIconGlyph name="connection" />
      </button>
    </StudioCanvasTooltip> : <span className="canvas-assistant-connection__indicator" aria-hidden="true"><StudioIconGlyph name="reconnect" /></span>}
    <div className="canvas-assistant-connection__copy" role="status" aria-live="polite" aria-atomic="true">
      <p className={held ? undefined : 'canvas-assistant-status-shimmer'}>{title}</p>
      <small>{held ? 'Your input is kept' : 'Keep editing; send after reconnecting'}</small>
    </div>
  </section>
}
