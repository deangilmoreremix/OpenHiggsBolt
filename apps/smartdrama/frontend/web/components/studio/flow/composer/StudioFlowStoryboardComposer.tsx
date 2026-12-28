'use client'

import type { StudioCanvasNode } from '@/types/studio'
import { useStudioFlowStoryboardImageActions } from '@/hooks/studio/useStudioFlowStoryboardImageActions'
import { useStudioUiStore } from '@/stores/studioUi'
import { useCreationStore } from '@/stores/creation'
import { message } from 'antd'
import { StudioComposerFrame } from '@/components/studio/composer/StudioComposerFrame'
import { StudioModelPicker } from '@/components/studio/composer/StudioModelPicker'
import { StudioParamsPopover } from '@/components/studio/composer/StudioParamsPopover'
import { skipsStoryboardImageGeneration } from '@/utils/creationModeUiRules'
import { userStoryboardUpdate } from '@/utils/businessApi'
import { isStudioFlowStoryboardStillNode } from '@/utils/studio/studioFlowStoryboardMedia'
import { resolveStudioComposerGenSceneCode } from '@/utils/studio/studioComposerDefaultModel'
import { useStudioFlowRuntime } from '../StudioFlowRuntimeProvider'
import { StudioComposerChip } from '@/components/studio/composer/StudioComposerChip'
import { StudioFlowComposerHeader } from './StudioFlowComposerShared'
import { runStudioRequestSingleFlight } from '@/utils/studio/studioRequestSingleFlight'

export function StudioFlowStoryboardComposer({ node }: { node: StudioCanvasNode }) {
  if (isStudioFlowStoryboardStillNode(node.data)) {
    return <StudioFlowStoryboardImageComposer node={node} />
  }
  return <StudioFlowStoryboardScriptComposer node={node} />
}

function StudioFlowStoryboardScriptComposer({ node }: { node: StudioCanvasNode }) {
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const runtime = useStudioFlowRuntime()
  const creationMode = useCreationStore((state) => state.formData.globalSetting.creationMode)
  const skipImage = skipsStoryboardImageGeneration(creationMode)

  const saveScript = async (prompt: string) => {
    const storyboardId = Number(node.data.flowBinding?.serverId ?? node.data.storyboardId)
    if (!Number.isFinite(storyboardId) || storyboardId <= 0) {
      message.warning('No server storyboard bound')
      return false
    }
    const scopeKey = useStudioUiStore.getState().scopeKey
    return runStudioRequestSingleFlight(`${scopeKey}:${node.id}:save-storyboard-script`, async () => {
      try {
        await userStoryboardUpdate({ id: storyboardId, storyScript: prompt })
        updateNodeData(node.id, {
          prompt,
          resultSummary: prompt,
          status: 'success'
        }, true)
        const store = useCreationStore.getState()
        const panels = store.formData.storyboardScript.panels.map((panel) =>
          Number(panel.id) === storyboardId
            ? { ...panel, scriptContent: prompt }
            : panel
        )
        store.updateFormData({
          storyboardScript: { ...store.formData.storyboardScript, panels }
        })
        await runtime?.refresh({ taskIntent: 'read' })
        message.success('Storyboard script saved')
        return true
      } catch (error) {
        message.error(error instanceof Error ? error.message : 'Failed to save storyboard script')
        return false
      }
    })
  }

  return (
    <div className="studio-flow-composer nodrag nowheel">
      <StudioFlowComposerHeader
        node={node}
        subtitle={skipImage ? 'Storyboard script · edit and save' : 'Storyboard script · editable; select the shot image node on the right to render'}
      />
      <StudioComposerFrame
        node={node}
        placeholder="Edit the storyboard script, Enter saves to this shot"
        submitDisabledReason={null}
        onSubmit={saveScript}
      />
    </div>
  )
}

function StudioFlowStoryboardImageComposer({ node }: { node: StudioCanvasNode }) {
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const actions = useStudioFlowStoryboardImageActions(node)
  const sceneCode = resolveStudioComposerGenSceneCode(node.data)

  return (
    <div className="studio-flow-composer nodrag nowheel">
      <StudioFlowComposerHeader
        node={node}
        subtitle="Shot image · select to render directly, no AI edit"
      />
      <StudioComposerFrame
        node={node}
        placeholder="Confirm the image prompt and send to generate this shot"
        submitDisabledReason={actions.submitDisabledReason}
        resolveBillingRequest={actions.resolveBillingRequest}
        onSubmit={actions.regenerate}
        bottomLeft={(
          <>
            <StudioModelPicker
              value={node.data.model}
              mediaKind="image"
              sceneCode={sceneCode}
              options={actions.storyboardModels}
              onChange={(model, item) => updateNodeData(node.id, {
                model,
                modelName: item.modelName,
                modelCostCredits: item.costCredits,
                modelIsFree: item.isFree
              })}
            />
            <StudioParamsPopover
              mode="image"
              value={node.data.generationOptions ?? {}}
              modelCode={node.data.model}
              mediaKind="image"
              sceneCode={sceneCode}
              modelOptions={actions.storyboardModels}
              onChange={(generationOptions) => updateNodeData(node.id, { generationOptions })}
            />
            <StudioComposerChip
              label={node.data.mediaUrl ? 'Render again' : 'Generate shot image'}
              arrow={false}
              disabled={Boolean(actions.submitDisabledReason)}
              title={actions.submitDisabledReason ?? undefined}
              onClick={() => void actions.regenerate(node.data.prompt)}
            />
          </>
        )}
      />
    </div>
  )
}
