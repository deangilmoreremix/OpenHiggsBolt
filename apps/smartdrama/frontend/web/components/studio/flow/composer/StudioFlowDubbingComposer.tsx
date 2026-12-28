'use client'

import type { StudioCanvasNode } from '@/types/studio'
import { useStudioUiStore } from '@/stores/studioUi'
import { StudioComposerFrame } from '@/components/studio/composer/StudioComposerFrame'
import { StudioFlowComposerHeader } from './StudioFlowComposerShared'

export function StudioFlowDubbingComposer({ node }: { node: StudioCanvasNode }) {
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)

  return (
    <div className="studio-flow-composer nodrag nowheel">
      <StudioFlowComposerHeader node={node} subtitle="Voice-over and A/V sync" />
      <StudioComposerFrame
        node={node}
        placeholder="Edit lines or narration"
        showSend={false}
      />
      <small className="studio-flow-composer__hint">After staging lines to the node summary, set voice and lip sync in the voice-over step.</small>
      <button
        type="button"
        className="studio-flow-composer__secondary-action"
        onClick={() => updateNodeData(node.id, {
          resultSummary: node.data.prompt.slice(0, 180)
        })}
      >
        Stage lines to node summary
      </button>
    </div>
  )
}
