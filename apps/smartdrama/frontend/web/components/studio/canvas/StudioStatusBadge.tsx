import type { StudioNodeStatus } from '@/types/studio'

const STATUS_LABEL: Record<StudioNodeStatus, string> = {
  empty: 'Incomplete',
  queued: 'Queued',
  generating: 'Generating',
  success: 'Done',
  failed: 'Needs attention'
}

export function StudioStatusBadge({ status, progress }: { status: StudioNodeStatus; progress?: number | null }) {
  const percentage = (status === 'generating' || status === 'queued') && typeof progress === 'number' && Number.isFinite(progress)
    ? Math.max(0, Math.min(95, Math.round(progress))) : null
  return (
    <span className={`studio-status studio-status--${status}`} role="status">
      <span className="studio-status__dot" aria-hidden="true" />
      {STATUS_LABEL[status]}
      {percentage !== null ? <span className="tabular-nums">{percentage}%</span> : null}
    </span>
  )
}
