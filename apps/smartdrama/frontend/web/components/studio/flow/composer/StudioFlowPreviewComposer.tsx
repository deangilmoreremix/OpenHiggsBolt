'use client'

import { Button } from 'antd'
import { PlayCircleOutlined } from '@ant-design/icons'
import type { StudioCanvasNode } from '@/types/studio'
import { useCreationStore } from '@/stores/creation'
import { useStudioFlowRuntime } from '@/components/studio/flow/StudioFlowRuntimeProvider'
import { StudioComposerFrame } from '@/components/studio/composer/StudioComposerFrame'
import { openVideoPreviewModal } from '@/utils/openVideoPreviewModal'
import { StudioFlowComposerHeader } from './StudioFlowComposerShared'
import { StudioFlowDeliveryMenu } from '../StudioFlowDeliveryMenu'

export function StudioFlowPreviewComposer({ node }: { node: StudioCanvasNode }) {
  const runtime = useStudioFlowRuntime()
  const projectType = useCreationStore((state) => state.currentProjectType)
  const previewReady = Boolean(node.data.mediaUrl)

  return (
    <div className="studio-flow-composer nodrag nowheel">
      <StudioFlowComposerHeader
        node={node}
        subtitle={projectType === 'series' ? 'Episode final preview' : 'Film final preview'}
      />
      <StudioComposerFrame
        node={node}
        readOnly
        showSend={false}
        placeholder={previewReady ? 'Final video is ready to preview, export or publish below.' : 'No final video yet; finish shot videos and voice-over first.'}
      />
      <div className="studio-flow-composer__actions-row">
        <Button
          icon={<PlayCircleOutlined />}
          disabled={!previewReady}
          onClick={() => {
            if (!node.data.mediaUrl) return
            openVideoPreviewModal({ url: node.data.mediaUrl, title: node.data.title })
          }}
        >
          Preview final
        </Button>
        <Button onClick={() => void runtime?.refresh({ taskIntent: 'mutate' })}>
          Refresh preview status
        </Button>
        <StudioFlowDeliveryMenu disabled={!previewReady} />
      </div>
    </div>
  )
}
