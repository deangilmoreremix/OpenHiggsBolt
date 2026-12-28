'use client'

import { useCreationStore } from '@/stores/creation'
import { useStudioUiStore } from '@/stores/studioUi'
import { filterStudioFlowCanvasVisibleNodes } from '@/utils/studio/studioFlowCanvasProjection'

export function StudioFlowDeliveryPanel() {
  const nodes = useStudioUiStore((state) => state.nodes)
  const tasks = useStudioUiStore((state) => state.tasks)
  const currentExportStatus = useCreationStore((state) => state.currentExportStatus)
  const currentFinalVideoUrl = useCreationStore((state) => state.currentFinalVideoUrl)
  const currentPendingVideoUrl = useCreationStore((state) => state.currentPendingVideoUrl)

  const visibleNodes = filterStudioFlowCanvasVisibleNodes(nodes)
  const units = visibleNodes.filter(
    (node) => node.data.kind === 'image' && node.data.imagePurpose === 'storyboard'
  )
  const success = visibleNodes.filter((node) => node.data.status === 'success')
  const failed = visibleNodes.filter((node) => node.data.status === 'failed')
  const exportStatusLabel = currentExportStatus === 2
    ? 'Full video exported'
    : currentPendingVideoUrl
      ? 'New cut pending review'
      : currentFinalVideoUrl
        ? 'Final video exists'
        : 'Not exported'

  return (
    <div className="studio-flow-delivery-panel">
      <section className="studio-delivery-summary">
        <h3>Delivery summary</h3>
        <div><span>Shot</span><strong>{units.length}</strong></div>
        <div><span>Completed nodes</span><strong>{success.length}</strong></div>
        <div><span>Failures</span><strong>{failed.length}</strong></div>
        <div><span>Total tasks</span><strong>{tasks.length}</strong></div>
        <div className="studio-delivery-summary__status">
          <span>Video status</span>
          <strong>{exportStatusLabel}</strong>
        </div>
      </section>
    </div>
  )
}
