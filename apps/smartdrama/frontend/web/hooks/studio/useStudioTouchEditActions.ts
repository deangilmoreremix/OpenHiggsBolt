'use client'

import { useCallback, useState } from 'react'
import { message } from 'antd'
import { useStudioUiStore, createStudioTask } from '@/stores/studioUi'
import { openRechargeModalFromInsufficientBalance } from '@/utils/api'
import { runStudioRequestSingleFlight } from '@/utils/studio/studioRequestSingleFlight'
import {
  buildTouchEditGeneratePayload,
  canSubmitTouchEdit
} from '@/utils/studio/touchEditSessionModel'
import { userTouchEditGenerate } from '~/utils/businessApi'
import {
  fetchUserTaskDetailOnce,
  isOngoingUserTaskStatus,
  normalizeTaskStatus,
  TASK_SSE_TIMEOUT_MS,
  waitUserTaskSseTerminal
} from '~/hooks/useTaskSseFollow'
import { requireSafeStudioMediaUrl, studioRemoteMediaUrlProblem } from '@/utils/mediaUrlPolicy'
import {
  beginStudioOperationRun,
  createStudioOperationInputHash,
  isStudioOperationInputCurrent,
  isStudioOperationRunCurrent,
  settleStudioOperationRun
} from '@/utils/studio/studioOperationRun'

function pickImageUrl(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return ''
  const data = raw as Record<string, unknown>
  const direct = String(data.imageUrl || '').trim()
  if (direct) return direct
  const nested = data.data
  if (nested && typeof nested === 'object') {
    const nestedUrl = String((nested as Record<string, unknown>).imageUrl || '').trim()
    if (nestedUrl) return nestedUrl
  }
  const items = data.items
  if (Array.isArray(items)) {
    for (let i = items.length - 1; i >= 0; i -= 1) {
      const item = items[i]
      if (item && typeof item === 'object') {
        const url = String((item as Record<string, unknown>).imageUrl || '').trim()
        if (url) return url
      }
    }
  }
  return ''
}

export function useStudioTouchEditActions(nodeId: string) {
  const [busy, setBusy] = useState(false)

  const generate = useCallback(async () => {
    const store = useStudioUiStore.getState()
    const session = store.touchEditSession
    const node = store.nodes.find((item) => item.id === nodeId)
    if (!session || session.nodeId !== nodeId || !node) {
      message.warning('Element edit session expired')
      return false
    }
    if (!canSubmitTouchEdit(session.edits)) {
      message.warning('Add an edit first')
      return false
    }
    const image = String(node.data.mediaUrl || '').trim()
    if (!image) {
      message.warning('Upload or generate a source image first')
      return false
    }
    const mediaProblem = studioRemoteMediaUrlProblem(image)
    if (mediaProblem) {
      message.warning(mediaProblem)
      return false
    }

    const scopeKey = store.scopeKey
    setBusy(true)
    try {
      return await runStudioRequestSingleFlight(`${scopeKey}:${nodeId}:touch-edit`, async () => {
        const operationRunId = beginStudioOperationRun(scopeKey, [nodeId])
        if (!operationRunId) return false
        const inputNodeIds = [nodeId]
        const inputSnapshotHash = createStudioOperationInputHash(scopeKey, inputNodeIds)
        const live = () => isStudioOperationRunCurrent(scopeKey, operationRunId, [nodeId]) &&
          isStudioOperationInputCurrent(scopeKey, inputSnapshotHash, inputNodeIds)
        let keepRunForRecovery = false
        useStudioUiStore.getState().updateNodeData(nodeId, {
          status: 'generating',
          resultSummary: 'Editing elements',
          errorMessage: undefined
        })

        const body = buildTouchEditGeneratePayload(image, session.edits)
        let studioTaskId = ''
        try {
          const submitted = await userTouchEditGenerate(body)
          if (!live()) return false
          const syncUrl = pickImageUrl(submitted)
          if (syncUrl) {
            const safeSyncUrl = requireSafeStudioMediaUrl(syncUrl)
            useStudioUiStore.getState().updateNodeData(nodeId, {
              status: 'success',
              mediaUrl: safeSyncUrl,
              operationRunId: undefined,
              mediaKind: 'image',
              resultSummary: 'Element edit done',
              errorMessage: undefined
            })
            useStudioUiStore.getState().closeTouchEditSession(session)
            message.success('Element edit done')
            return true
          }

          const taskId = Number(submitted.taskId ?? submitted.data?.taskId)
          if (!Number.isFinite(taskId) || taskId <= 0) {
            throw new Error('No valid task or image URL returned')
          }

          studioTaskId = `studio-touch-${taskId}`
          const task = createStudioTask(`${node.data.title} · element edit`, {
            nodeId,
            targetNodeIds: [nodeId],
            runId: operationRunId,
            remoteTaskId: taskId,
            resultKind: 'touch_edit',
            inputSnapshotHash,
            inputNodeIds,
            stage: 'Task submitted',
            progress: 0,
            status: 'running'
          })
          useStudioUiStore.getState().upsertTask({
            ...task,
            id: studioTaskId,
            remoteTaskId: taskId
          })

          const terminal = await waitUserTaskSseTerminal({
            taskId,
            timeoutMs: TASK_SSE_TIMEOUT_MS
          })

          if (terminal.kind === 'superseded') {
            useStudioUiStore.getState().updateNodeData(nodeId, {
              status: 'generating',
              resultSummary: 'Still running in background; check the task center'
            })
            useStudioUiStore.getState().patchTask(studioTaskId, { status: 'waiting', stage: 'Running in background' })
            keepRunForRecovery = true
            return false
          }
          if (!live()) return false

          let imageUrl = ''
          if (terminal.kind === 'sse' && (terminal.event.type === 'complete' || terminal.event.type === 'partial_failed')) {
            imageUrl = pickImageUrl(terminal.event.data)
          }
          if (!imageUrl) {
            const detail = await fetchUserTaskDetailOnce(taskId)
            const st = normalizeTaskStatus(detail?.status)
            if (isOngoingUserTaskStatus(st)) {
              useStudioUiStore.getState().patchTask(studioTaskId, {
                status: 'waiting', stage: 'Running in background; come back to restore'
              })
              keepRunForRecovery = true
              return false
            }
            if (st === 'FAILED') {
              throw new Error(String(detail?.errorMessage || 'Element edit failed'))
            }
            imageUrl = pickImageUrl(detail?.resultData)
          }
          if (!imageUrl) {
            throw new Error('Task done but no image URL recovered')
          }
          imageUrl = requireSafeStudioMediaUrl(imageUrl)

          useStudioUiStore.getState().updateNodeData(nodeId, {
            status: 'success',
            mediaUrl: imageUrl,
            operationRunId: undefined,
            mediaKind: 'image',
            resultSummary: 'Element edit done',
            errorMessage: undefined
          })
          useStudioUiStore.getState().patchTask(studioTaskId, {
            status: 'succeeded',
            stage: 'Done',
            progress: 100
          })
          useStudioUiStore.getState().closeTouchEditSession(session)
          message.success('Element edit done')
          return true
        } catch (error: unknown) {
          const errMsg = String((error as { msg?: string; message?: string })?.msg
            || (error as Error)?.message
            || 'Element edit failed')
          openRechargeModalFromInsufficientBalance(errMsg)
          if (live()) useStudioUiStore.getState().updateNodeData(nodeId, {
            status: 'failed',
            errorMessage: errMsg,
            resultSummary: undefined
          })
          if (studioTaskId) {
            useStudioUiStore.getState().patchTask(studioTaskId, {
              status: 'failed',
              stage: 'Execution failed',
              errorMessage: errMsg
            })
          }
          message.error(errMsg)
          return false
        } finally {
          const task = studioTaskId ? useStudioUiStore.getState().tasks.find((item) => item.id === studioTaskId) : null
          if (task?.status === 'running' && useStudioUiStore.getState().scopeKey === scopeKey && !live()) {
            useStudioUiStore.getState().patchTask(studioTaskId, {
              status: 'succeeded', stage: 'Result is from old input; node not overwritten', progress: 100
            })
          }
          if (!keepRunForRecovery) settleStudioOperationRun(scopeKey, operationRunId, [nodeId])
        }
      })
    } finally {
      setBusy(false)
    }
  }, [nodeId])

  return { generate, busy }
}
