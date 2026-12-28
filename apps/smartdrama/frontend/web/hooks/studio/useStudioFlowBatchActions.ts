'use client'

import { useCallback, useRef } from 'react'
import { message } from 'antd'
import type { StudioCanvasNode } from '@/types/studio'
import { useStoryboardImageBatchGenerate } from '@/hooks/useStoryboardImageBatchGenerate'
import { useStoryboardVideoBatchGenerate } from '@/hooks/useStoryboardVideoBatchGenerate'
import { useCreationStore } from '@/stores/creation'
import { createStudioTask, useStudioUiStore } from '@/stores/studioUi'
import { userAssetExtractFormGenerateImage } from '@/utils/businessApi'
import { extractFormGenerateImageSubmitTaskId } from '@/components/steps/scene-character-prop/scpTaskUtils'
import type { StudioFlowBatchIntent } from '@/utils/studio/studioFlowBatchSelection'
import {
  collectFormIdsForRpsFlowNodes,
  collectStoryboardPanelsForFlowNodes,
  collectStoryboardIdsForFlowNodes
} from '@/utils/studio/studioFlowBatchTargets'
import { useStudioFlowRuntime } from '@/components/studio/flow/StudioFlowRuntimeProvider'
import { waitStudioFlowTaskStreamDone } from '@/utils/studio/studioFlowAutoPipelineTask'
import { studioSseTaskProgressPatch } from '@/utils/studio/studioSseTaskProgress'

export function useStudioFlowBatchActions() {
  const runtime = useStudioFlowRuntime()
  const storyboardImageBatch = useStoryboardImageBatchGenerate()
  const storyboardVideoBatch = useStoryboardVideoBatchGenerate()
  const runningRef = useRef(false)

  const runBatch = useCallback(async (
    intent: StudioFlowBatchIntent,
    nodes: StudioCanvasNode[],
    prompt?: string
  ) => {
    if (runningRef.current) {
      message.warning('A batch task is running, please wait')
      return false
    }
    runningRef.current = true
    try {
      const store = useCreationStore.getState()
      switch (intent) {
        case 'batch-storyboard-image': {
          const panels = collectStoryboardPanelsForFlowNodes(
            nodes,
            store.formData.storyboardScript?.panels ?? []
          )
          if (!panels.length) {
            message.warning('Storyboard script not found; sync storyboard data')
            return false
          }
          const result = await storyboardImageBatch.runBatchForPanels(panels, Boolean(prompt?.trim()), {
            genScenario: prompt?.trim() || undefined
          })
          if (!result.ok) {
            message.warning(result.message || 'Batch shot image submission failed')
            return false
          }
          message.success('Batch shot images done')
          await runtime?.refresh({ taskIntent: 'mutate' })
          return true
        }
        case 'batch-storyboard-video': {
          const scriptPanels = collectStoryboardPanelsForFlowNodes(
            nodes,
            store.formData.storyboardScript?.panels ?? []
          )
          if (!scriptPanels.length) {
            message.warning('Storyboard script not found; sync storyboard data')
            return false
          }
          const videoPanels = [...(store.formData.storyboardVideo?.panels ?? [])]
          const selectedStoryboardIds = collectStoryboardIdsForFlowNodes(nodes)
          const result = await storyboardVideoBatch.runBatchVideosOnly({
            scriptPanels,
            videoPanels,
            selectedStoryboardIds,
            overwrite: Boolean(prompt?.trim()),
            onPanelsUpdate: (panels) => {
              useCreationStore.getState().updateFormData({
                storyboardVideo: {
                  ...useCreationStore.getState().formData.storyboardVideo,
                  panels
                }
              })
            }
          })
          if (!result.ok) {
            message.warning(result.message || 'Batch shot video submission failed')
            return false
          }
          message.success('Batch shot videos done')
          await runtime?.refresh({ taskIntent: 'mutate' })
          return true
        }
        case 'batch-rps-image': {
          const formIds = collectFormIdsForRpsFlowNodes(nodes, { missingImageOnly: true })
          const fallbackFormIds = formIds.length ? formIds : collectFormIdsForRpsFlowNodes(nodes)
          if (!fallbackFormIds.length) {
            message.warning('No generatable forms; extract forms first')
            return false
          }
          const extractAgents = store.extractAgents
          const agentCode = String(
            extractAgents?.scene || extractAgents?.character || extractAgents?.prop || ''
          ).trim()
          if (!agentCode) {
            message.warning('Choose a form image Agent in generation settings')
            return false
          }
          const submit = await userAssetExtractFormGenerateImage({
            formIds: fallbackFormIds,
            agentCode
          })
          const taskId = extractFormGenerateImageSubmitTaskId(submit)
          if (!taskId) {
            message.error('Batch form image submission failed: no task ID')
            return false
          }
          const projectId = Number(store.currentProjectId ?? 0)
          const episodeId = Number(store.currentEpisodeId ?? 0)
          if (projectId > 0) {
            const { seedStudioFlowTaskFormIdTargets, markStudioFlowRpsNodesGeneratingByFormIds } =
              await import('@/utils/studio/studioFlowProject')
            seedStudioFlowTaskFormIdTargets({
              projectId,
              projectType: store.currentProjectType === 'series' ? 'series' : 'movie',
              episodeId,
              taskId,
              formIds: fallbackFormIds,
              taskType: 'FORM_IMAGE_BATCH'
            })
            markStudioFlowRpsNodesGeneratingByFormIds(fallbackFormIds)
          }
          const formIdSet = new Set(fallbackFormIds.map(Number))
          const targetNodeIds = nodes.flatMap((node) =>
            (node.data.flowAssetForms ?? []).some((form) => formIdSet.has(Number(form.formId)))
              ? [node.id]
              : [])
          const studioTaskIds = targetNodeIds.map((nodeId) => {
            const id = `studio-flow-${taskId}:${nodeId}`
            useStudioUiStore.getState().upsertTask({
              ...createStudioTask('Batch form images', {
                nodeId,
                remoteTaskId: taskId,
                stage: 'Task submitted',
                progress: 0,
                status: 'running'
              }),
              id
            })
            return id
          })
          const outcome = await waitStudioFlowTaskStreamDone(taskId, (progress) => {
            const patch = studioSseTaskProgressPatch(progress)
            const studio = useStudioUiStore.getState()
            studioTaskIds.forEach((id) => studio.patchTask(id, patch))
          })
          const studio = useStudioUiStore.getState()
          studioTaskIds.forEach((id) => studio.patchTask(id, outcome.ok
            ? { status: 'succeeded', stage: 'Done', progress: 100 }
            : { status: 'failed', stage: outcome.message || 'Execution failed' }))
          if (!outcome.ok) {
            message.warning(outcome.message || 'Batch form images failed')
            return false
          }
          message.success(`Batch images done for ${fallbackFormIds.length} forms`)
          await runtime?.refresh({ taskIntent: 'mutate' })
          return true
        }
        case 'batch-dubbing':
          message.info('Batch voice-over will use the existing A/V batch capability in Agent chat')
          return false
        case 'batch-delete-storyboard':
          message.info('Batch deleting shots needs a second confirmation; do it on the step page or via Agent')
          return false
        default:
          return false
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Batch submission failed')
      return false
    } finally {
      runningRef.current = false
    }
  }, [runtime, storyboardImageBatch, storyboardVideoBatch])

  return { runBatch }
}
