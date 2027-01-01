'use client'

import { useMemo, useState } from 'react'
import { Button, Progress, message } from 'antd'
import { CheckOutlined, CloseOutlined, StopOutlined } from '@ant-design/icons'
import { useStudioCommands } from '@/hooks/studio/useStudioCommands'
import { selectStudioTasks, useStudioUiStore } from '@/stores/studioUi'
import type { StudioTask, StudioTaskStatus } from '@/types/studio'
import { requestCancelUserTaskById } from '@/utils/userTaskCancelFlow'
import { userTaskCancel, userTaskCancelBatch } from '@/utils/businessApi'
import { formatTaskEtaText } from '@/utils/taskSseProgressText'
import { recoverStudioRemoteTask } from '@/utils/studio/studioRemoteTaskRecovery'

const TASK_STATUS_LABEL: Record<StudioTaskStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  waiting: 'To confirm',
  succeeded: 'Done',
  failed: 'Failed',
  cancelled: 'Canceled'
}

export function StudioTaskList({ limit = 8 }: { limit?: number }) {
  const allTasks = useStudioUiStore(selectStudioTasks)
  const tasks = useMemo(() => allTasks.slice(0, limit), [allTasks, limit])
  const { confirmPipeline, cancelTask } = useStudioCommands()
  const [cancellingTaskId, setCancellingTaskId] = useState('')
  const [stoppingQueued, setStoppingQueued] = useState(false)
  const queuedCanvasTasks = allTasks.filter((task) => task.canvasOperationId && task.canvasTaskId
    && task.status === 'queued' && task.canCancel)

  const activeVideoTasks = allTasks.filter((task) => task.canvasOperationId && ['视频生成', 'Video generation'].includes(String(task.title))
    && (task.status === 'queued' || task.status === 'running' || task.status === 'waiting'))
  const estimates = activeVideoTasks.flatMap((task) => task.canvasVideoFinishEta ? [task.canvasVideoFinishEta] : [])
  const batchEta = estimates.length === activeVideoTasks.length && estimates.length > 1
    ? formatTaskEtaText({
      estimatedFinishAtP50: Math.max(...estimates.map(({ p50 }) => p50)),
      estimatedFinishAtP90: Math.max(...estimates.map(({ p90 }) => p90))
    })
    : ''

  const cancelRemoteTask = async (task: StudioTask, remoteTaskId: number | string) => {
    if (cancellingTaskId) return
    setCancellingTaskId(task.id)
    useStudioUiStore.getState().patchTask(task.id, { stage: 'Requesting backend cancel' })
    try {
      if (task.canvasTaskId) {
        await userTaskCancel({ taskId: String(remoteTaskId), taskSource: 'MEDIA' })
        useStudioUiStore.getState().patchTask(task.id, { canCancel: false, stage: 'Queued task canceled, syncing node' })
        message.success('Queued task canceled')
      } else {
        await requestCancelUserTaskById(remoteTaskId)
        useStudioUiStore.getState().patchTask(task.id, { stage: 'Stopped later tasks; check final status' })
        void recoverStudioRemoteTask({
          ...task, status: 'waiting', stage: 'Stopped later tasks; check final status'
        }).catch(() => {
          useStudioUiStore.getState().patchTask(task.id, { status: 'waiting', stage: 'Waiting for server final state' })
        })
        message.info('Stopped later tasks; started ones may finish')
      }
    } catch (error: unknown) {
      const errorMessage = (error as Error)?.message || 'Backend cancel failed'
      if (task.canvasTaskId) {
        useStudioUiStore.getState().patchTask(task.id, /正在执行|already (running|executing)|is running/i.test(errorMessage)
          ? { canCancel: false, stage: 'Task already running; waiting for result' }
          : { stage: 'Cancel result pending; follow server task status' })
      } else {
        useStudioUiStore.getState().patchTask(task.id, { stage: 'Cancel failed', errorMessage })
      }
      message.error(errorMessage)
    } finally {
      setCancellingTaskId('')
    }
  }

  const stopQueuedCanvasTasks = async () => {
    if (stoppingQueued || !queuedCanvasTasks.length) return
    setStoppingQueued(true)
    try {
      const selectedTasks = queuedCanvasTasks.slice(0, 100)
      const result = await userTaskCancelBatch({
        taskSource: 'MEDIA',
        taskIds: selectedTasks.map((task) => task.canvasTaskId!)
      })
      const byId = new Map(selectedTasks.map((task) => [String(task.canvasTaskId!), task]))
      for (const item of result.items ?? []) {
        const task = byId.get(String(item.taskId))
        if (!task) continue
        if (item.status === 'CANCELLED' || item.status === 'ALREADY_CANCELLED') {
          useStudioUiStore.getState().patchTask(task.id, { canCancel: false, stage: 'Queued task canceled, syncing node' })
        } else if (item.status === 'IN_PROGRESS') {
          useStudioUiStore.getState().patchTask(task.id, { canCancel: false, stage: 'Task already running; waiting for result' })
        }
      }
      const remaining = queuedCanvasTasks.length - selectedTasks.length
      message.info(`Canceled ${result.cancelCount + (result.alreadyCancelledCount ?? 0)} queued tasks; ${result.runningCount ?? 0} already running will finish${result.rejectedCount ? `; ${result.rejectedCount} not canceled` : ''}${remaining ? `; ${remaining} more queued tasks had no stop request` : ''}`)
    } catch (error: unknown) {
      message.error((error as Error)?.message || 'Failed to stop later tasks')
    } finally {
      setStoppingQueued(false)
    }
  }

  if (!tasks.length) {
    return <div className="studio-panel-empty">No tasks. Real media tasks and local demos are marked separately.</div>
  }

  return (
    <div className="studio-task-list" aria-live="polite" aria-label="Canvas task status">
      {activeVideoTasks.length > 1 ? (
        <p>Remaining {activeVideoTasks.length}  video tasks · {batchEta ? `All done · ${batchEta}` : 'Can\'t estimate batch completion'}</p>
      ) : null}
      {queuedCanvasTasks.length > 1 ? (
        <Button size="small" icon={<StopOutlined />} loading={stoppingQueued}
          onClick={() => void stopQueuedCanvasTasks()}>
          Stop queued tasks ({Math.min(queuedCanvasTasks.length, 100)})
        </Button>
      ) : null}
      {tasks.map((task) => {
        const remoteTaskId = task.canvasTaskId ?? task.remoteTaskId ?? studioRemoteTaskId(task.id)
        const remote = Boolean(task.canvasOperationId || remoteTaskId)
        const canCancelRemote = task.canvasOperationId
          ? Boolean(task.canvasTaskId && task.status === 'queued' && task.canCancel) : true
        const statusLabel = task.canvasOperationId && task.status === 'waiting'
          ? 'Confirming status' : TASK_STATUS_LABEL[task.status]
        return (
        <article key={task.id} className={`studio-task studio-task--${task.status}`} aria-label={`${task.title}, ${statusLabel}`}>
          <div className="studio-task__header">
            <strong>{task.title}</strong>
            <span>{remote ? 'Real task' : 'Local demo'} · {statusLabel}</span>
          </div>
          <p>{task.stage}</p>
          <Progress
            percent={task.progress}
            aria-label={`${task.title} progress ${Math.round(task.progress)}%`}
            size="small"
            showInfo={false}
            status={task.status === 'failed' ? 'exception' : task.status === 'succeeded' ? 'success' : 'active'}
          />
          {task.errorMessage ? <div className="studio-task__error">{task.errorMessage}</div> : null}
          <div className="studio-task__actions">
            {task.status === 'waiting' && !remote ? (
              <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => void confirmPipeline(task.id)}>
                Continue local demo
              </Button>
            ) : null}
            {(task.status === 'running' || task.status === 'queued' || task.status === 'waiting') && (!remote || canCancelRemote) ? (
              <Button size="small" icon={<StopOutlined />} loading={cancellingTaskId === task.id} onClick={() => remoteTaskId ? void cancelRemoteTask(task, remoteTaskId) : void cancelTask(task.id)}>
                {remote ? 'Cancel real task' : 'Stop local demo'}
              </Button>
            ) : null}
            {remote && !remoteTaskId && (task.status === 'queued' || task.status === 'running' || task.status === 'waiting')
              ? <span>Registering real task</span> : null}
            {task.canvasOperationId && task.status === 'running' ? <span>Running; can't cancel</span> : null}
            {task.status === 'failed' && !remote ? <span>Local demos have no real retry</span> : null}
            {task.status === 'succeeded' ? <span><CheckOutlined /> {task.canvasOperationId ? 'Real task done' : remote ? 'Real result written to canvas' : 'Demo result written to canvas'}</span> : null}
            {task.status === 'cancelled' ? <span><CloseOutlined /> {remote ? 'Real task canceled' : 'Local demo stopped'}</span> : null}
          </div>
        </article>
      )})}
    </div>
  )
}

function studioRemoteTaskId(value: string): number | null {
  const match = /^studio-(?:image|video)-(\d+)$/.exec(value)
  if (!match) return null
  const id = Number(match[1])
  return Number.isFinite(id) && id > 0 ? id : null
}
