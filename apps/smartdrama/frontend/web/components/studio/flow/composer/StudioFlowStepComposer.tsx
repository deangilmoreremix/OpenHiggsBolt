'use client'

import { useMemo } from 'react'
import { Tag } from 'antd'
import type { StudioCanvasNode, StudioFlowStep } from '@/types/studio'
import { useCreationStore } from '@/stores/creation'
import { useStudioUiStore } from '@/stores/studioUi'
import { StudioComposerFrame } from '@/components/studio/composer/StudioComposerFrame'
import { selectStudioFlowStepNode } from '@/utils/studio/studioFlowNodeSelection'
import { StudioFlowComposerHeader } from './StudioFlowComposerShared'

const STEP_HINT: Record<StudioFlowStep, string> = {
  'global-setting': 'Manage work parameters and style',
  'story-script': 'Edit the full script and run the Agent',
  'scene-character': 'Batch manage scene, character and prop assets',
  'storyboard-script': 'Edit storyboard scripts and batch images',
  'storyboard-video': 'Batch generate shot videos',
  dubbing: 'Batch voice-over and A/V sync',
  preview: 'Timeline preview and full export'
}

export function StudioFlowStepComposer({ node, step }: { node: StudioCanvasNode; step: StudioFlowStep }) {
  const nodes = useStudioUiStore((state) => state.nodes)
  const panels = useCreationStore((state) => state.formData.storyboardScript.panels)
  const stats = useMemo(() => {
    const items = nodes.filter((item) => item.data.flowBinding?.role === 'item' && item.data.flowBinding.step === step)
    const success = items.filter((item) => item.data.status === 'success').length
    return { total: items.length, success }
  }, [nodes, step])

  const extraTags = step === 'storyboard-script'
    ? [`${panels.length} shots`]
    : step === 'scene-character'
      ? [`${stats.success}/${stats.total || stats.total} assets ready`]
      : [`${stats.success}/${stats.total || 0} entities done`]

  return (
    <div className="studio-flow-composer nodrag nowheel">
      <StudioFlowComposerHeader node={node} subtitle={STEP_HINT[step]} />
      <div className="studio-flow-composer__parameters">
        {extraTags.map((item) => <Tag key={item}>{item}</Tag>)}
      </div>
      <StudioComposerFrame
        node={node}
        readOnly
        showSend={false}
        placeholder={`This is the "${node.data.title}" workflow control node. Select an entity node below to edit in the dialog.`}
      />
      <button
        type="button"
        className="studio-flow-composer__secondary-action"
        onClick={() => selectStudioFlowStepNode(step)}
      >
        Focus this step's entities
      </button>
    </div>
  )
}
