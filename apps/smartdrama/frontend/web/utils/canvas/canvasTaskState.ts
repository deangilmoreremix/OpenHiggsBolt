import { formatTaskEtaText, normalizeTaskEta, formatTaskWaitReason } from '@/utils/taskSseProgressText'
import type { CanvasTaskProjection } from '@/types/canvas-api'
import type { StudioNodeStatus, StudioTaskStatus } from '@/types/studio'

export function isCanvasTaskTerminal(status: string): boolean {
  return ['SUCCEEDED', 'FAILED', 'CANCELLED', 'CANCELED'].includes(status.toUpperCase())
}

export function canvasTaskAwaitingVerification(task: Pick<CanvasTaskProjection, 'status' | 'eta'>): boolean {
  return !isCanvasTaskTerminal(task.status) && task.eta?.waitReasonCode === 'SUBMISSION_RESULT_UNKNOWN'
}

/** ETA is an estimate, never proof that a task has finished. Missing estimates stay indeterminate. */
export function canvasTaskProgress(task: Pick<CanvasTaskProjection, 'status' | 'eta' | 'progress'>): number | null {
  if (task.status.toUpperCase() === 'SUCCEEDED') return 100
  if (!isCanvasTaskTerminal(task.status) && formatTaskWaitReason(task.eta)) return null
  const value = task.eta?.displayProgress ?? task.progress
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(95, Math.round(value))) : null
}

const CAPACITY_LABELS = {
  MODEL_CAPACITY: 'Waiting for model slot',
  PROVIDER_CAPACITY: 'Waiting for channel slot',
  ACCOUNT_CAPACITY: 'Waiting for account slot',
  PLATFORM_CAPACITY: 'Waiting for platform slot'
}

export function canvasVideoFinishEta(task: CanvasTaskProjection) {
  if (task.mediaType !== 'VIDEO' || isCanvasTaskTerminal(task.status)) return undefined
  const eta = normalizeTaskEta(task.eta)
  const p50 = eta?.estimatedFinishAtP50
  const p90 = eta?.estimatedFinishAtP90
  return typeof p50 === 'number' && typeof p90 === 'number' ? { p50, p90 } : undefined
}

export function canvasTaskState(task: CanvasTaskProjection): { status: StudioTaskStatus; nodeStatus: StudioNodeStatus; stage: string } {
  const status = task.status.toUpperCase()
  if (status === 'SUCCEEDED') return { status: 'succeeded', nodeStatus: 'success', stage: 'Done' }
  if (status === 'FAILED') return { status: 'failed', nodeStatus: 'failed', stage: 'Generation failed' }
  if (status.startsWith('CANCEL')) return { status: 'cancelled', nodeStatus: 'empty', stage: 'Canceled' }
  const waitReason = formatTaskWaitReason(task.eta)
  if (waitReason) return { status: status === 'QUEUED' ? 'queued' : 'waiting', nodeStatus: 'queued', stage: waitReason }
  const timing = formatTaskEtaText(normalizeTaskEta(task.eta))
  const suffix = timing ? ` · ${timing}` : ''
  if (task.executionPhase === 'SAVING_MEDIA') return { status: 'running', nodeStatus: 'generating', stage: 'Saving asset · registering on canvas' }
  if (status === 'QUEUED') {
    const reason = task.queueWaitReason ? CAPACITY_LABELS[task.queueWaitReason] : 'Waiting to schedule'
    const ahead = task.queuePosition && task.queuePosition > 1 ? ` · ${task.queuePosition - 1} ahead on this model` : ''
    return { status: 'queued', nodeStatus: 'queued', stage: reason + ahead + suffix }
  }
  if (task.executionPhase === 'UPSTREAM_PROCESSING') return { status: 'running', nodeStatus: 'generating', stage: 'Processing upstream' + suffix }
  if (task.executionPhase === 'SUBMITTING') return { status: 'running', nodeStatus: 'generating', stage: 'Submitting upstream' + suffix }
  return { status: status === 'SUBMITTING' ? 'waiting' : 'running', nodeStatus: 'generating', stage: (status === 'SUBMITTING' ? 'Submitting' : 'Generating') + suffix }
}
