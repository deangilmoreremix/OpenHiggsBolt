'use client'

import { useScriptLimits } from '@/hooks/useScriptLimits'
import { useCallback } from 'react'
import { message, Modal } from 'antd'
import type { EditorTextSelection } from '@/utils/quill/editorTextSelection'
import { useCreationStore } from '@/stores/creation'
import {
  htmlPureTextCharCount,
  htmlToPlainText,
  isHtmlContentEmpty,
  scriptApiTextToEditorHtml,
} from '@/utils/htmlPlain'
import { saveStoryScriptAsNewVersion } from '@/utils/storyScriptVersionSave'
import { selectStudioFlowStepNode } from '@/utils/studio/studioFlowNodeSelection'
import { dispatchStudioFlowAutoPipelinePrepare } from '@/utils/studio/studioFlowAutoPipelineEvents'
import { useStudioFlowRuntime } from '@/components/studio/flow/StudioFlowRuntimeProvider'

export function useStudioFlowApplyScript(projectId: number | null, episodeId: number | null) {
  const scriptLimits = useScriptLimits()
  const runtime = useStudioFlowRuntime()

  return useCallback(
    (raw: string, _references?: EditorTextSelection[]) => {
      if (!projectId) {
        message.warning('Missing project info, can\'t bring in script')
        return
      }
      const nextHtml = scriptApiTextToEditorHtml(raw)
      if (!nextHtml) {
        message.warning('The Agent document has nothing to apply yet')
        return
      }
      const store = useCreationStore.getState()
      const projectType = store.currentProjectType
      const maxLength = projectType === 'series' ? scriptLimits?.episodeMaxChars : scriptLimits?.movieMaxChars
      if (maxLength !== undefined && htmlPureTextCharCount(nextHtml) > maxLength) {
        message.warning(`Generated content exceeds the ${maxLength.toLocaleString('en-US')}-character script limit. Shorten it first.`)
        return
      }

      const apply = async () => {
        const scopeEpisodeId = projectType === 'movie' ? 0 : Number(episodeId ?? store.currentEpisodeId ?? 0)
        const originalText = htmlToPlainText(nextHtml)
        try {
          await saveStoryScriptAsNewVersion(
            { projectId, episodeId: scopeEpisodeId },
            originalText,
            (row) => {
              if (row?.originalText) {
                store.updateFormData({
                  storyScript: { content: scriptApiTextToEditorHtml(String(row.originalText)) }
                })
              } else {
                store.updateFormData({ storyScript: { content: nextHtml } })
              }
            }
          )
          await runtime?.refresh({ taskIntent: 'read' })
          selectStudioFlowStepNode('story-script')
          dispatchStudioFlowAutoPipelinePrepare({
            projectId,
            episodeId: scopeEpisodeId
          })
          message.success('Script on canvas; confirm in chat to start full creation')
        } catch (error) {
          message.error(error instanceof Error ? error.message : 'Failed to save script, retry')
        }
      }

      const currentContent = store.formData.storyScript?.content
      if (isHtmlContentEmpty(currentContent)) {
        void apply()
        return
      }
      Modal.confirm({
        title: 'Replace the current script?',
        content: 'The Agent document overwrites this episode/work\'s script and creates or updates the script node.',
        okText: 'Apply',
        cancelText: 'Cancel',
        className: 'create-flow-modal',
        onOk: () => apply()
      })
    },
    [episodeId, projectId, runtime, scriptLimits]
  )
}
