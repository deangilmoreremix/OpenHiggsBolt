'use client'

import { useCallback } from 'react'
import { message } from 'antd'
import { useStudioUiStore } from '@/stores/studioUi'
import { useCreationStore } from '@/stores/creation'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { useStudioFlowRuntime } from '@/components/studio/flow/StudioFlowRuntimeProvider'
import { saveStoryScriptAsNewVersion } from '@/utils/storyScriptVersionSave'
import { scriptApiTextToEditorHtml } from '@/utils/htmlPlain'
import type { StudioFlowBinding } from '@/types/studio'
import { resolveStudioScriptNodeText, resolveStudioScriptScopeFromBinding } from '@/utils/studio/studioScriptNode'
import { runStudioRequestSingleFlight } from '@/utils/studio/studioRequestSingleFlight'

export function useStudioScriptNodeSave(nodeId: string, flowBinding?: StudioFlowBinding, plainText = false) {
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const runtime = useStudioFlowRuntime()
  const canvasRuntime = useCanvasProjectRuntime()

  return useCallback(
    async (originalText: string) => {
      const trimmed = originalText.trim()
      if (!trimmed && !plainText) {
        message.warning('Script cannot be empty')
        return false
      }

      const scopeKey = useStudioUiStore.getState().scopeKey
      return runStudioRequestSingleFlight(`${scopeKey}:${nodeId}:save-script`, async () => {
        const currentNode = useStudioUiStore.getState().nodes.find((node) => node.id === nodeId)
        if (!currentNode || (canvasRuntime && !flowBinding && (!canvasRuntime.canEdit || !canvasRuntime.canMutate || canvasRuntime.isNodeBusy(nodeId)))) {
          message.error('Node deleted, processing or not editable; check and save')
          return false
        }
        updateNodeData(
          nodeId,
          {
            ...(flowBinding
              ? { prompt: trimmed, resultSummary: trimmed.slice(0, 180) }
              : { documentContent: trimmed }),
            mediaKind: 'text',
            status: trimmed ? 'success' : 'empty'
          },
          true
        )

        const scope = resolveStudioScriptScopeFromBinding(flowBinding)
        const projectId = scope.projectId ?? useCreationStore.getState().currentProjectId
        const isFlowScript =
          flowBinding?.entityType === 'story_script' || flowBinding?.step === 'story-script'

        if (projectId && isFlowScript) {
          const store = useCreationStore.getState()
          const episodeId =
            store.currentProjectType === 'movie'
              ? 0
              : Number(scope.episodeId ?? store.currentEpisodeId ?? 0)
          try {
            await saveStoryScriptAsNewVersion({ projectId, episodeId }, trimmed, (row) => {
              if (row?.originalText) {
                store.updateFormData({
                  storyScript: {
                    content: scriptApiTextToEditorHtml(String(row.originalText))
                  }
                })
              } else {
                store.updateFormData({
                  storyScript: { content: scriptApiTextToEditorHtml(trimmed) }
                })
              }
            })
            await runtime?.refresh({ taskIntent: 'read' })
          } catch (error) {
            message.error(error instanceof Error ? error.message : 'Failed to save script, retry')
            return false
          }
        }

        if (canvasRuntime && !flowBinding) {
          try {
            await canvasRuntime.saveNow()
            const savedState = useStudioUiStore.getState()
            const savedNode = savedState.nodes.find((node) => node.id === nodeId)
            if (savedState.scopeKey !== scopeKey || savedState.dirtyRevision > 0 || !savedNode
              || resolveStudioScriptNodeText(savedNode.data) !== trimmed) throw new Error('Canvas switched or node changed; recheck save result')
          } catch (error) {
            message.error(error instanceof Error ? error.message : 'Node save failed; draft kept')
            return false
          }
        }
        message.success(plainText ? 'Text saved' : 'Script saved')
        return true
      })
    },
    [canvasRuntime, flowBinding, nodeId, plainText, runtime, updateNodeData]
  )
}
