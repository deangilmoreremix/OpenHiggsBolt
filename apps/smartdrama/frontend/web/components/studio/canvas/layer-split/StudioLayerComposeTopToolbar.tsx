'use client'

import {
  ColumnHeightOutlined,
  ColumnWidthOutlined,
  DownloadOutlined,
  ExpandOutlined,
  HighlightOutlined,
  RotateRightOutlined
} from '@ant-design/icons'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioCanvasNode } from '@/types/studio'
import {
  flipLayerTransform,
  maximizeLayerTransform,
  patchLayerInSeparation,
  rotateLayerTransform
} from '@/utils/studio/studioLayerSeparation'
import { STUDIO_MASK_BRUSH_DEFAULT, fullCropRect } from '@/utils/studio/studioImageAiTools'
import '@/components/studio/composer/studio-image-ai-tools.css'

export function StudioLayerComposeTopToolbar({ node }: { node: StudioCanvasNode }) {
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  const openImageEditSession = useStudioUiStore((state) => state.openImageEditSession)
  const state = node.data.layerSeparation
  if (!state) return null
  const active = state.layers.find((item) => item.id === state.activeLayerId) ?? state.layers[0]
  if (!active) return null

  const patchActive = (transform = active.transform) => {
    updateNodeData(node.id, {
      layerSeparation: patchLayerInSeparation(state, active.id, { transform })
    })
  }

  return (
    <div className="studio-layer-split-top" role="toolbar" aria-label="Layer editing">
      <button
        type="button"
        aria-label="Redraw layer"
        onClick={() => {
          openImageEditSession({
            mode: 'repaint',
            nodeId: node.id,
            aspectRatio: node.data.generationOptions?.aspectRatio || '1:1',
            rect: fullCropRect(),
            maskTool: 'brush',
            brushSize: STUDIO_MASK_BRUSH_DEFAULT,
            repaintPrompt: ''
          })
        }}
      >
        <HighlightOutlined />
        <span>Redraw layer</span>
      </button>
      <span className="studio-layer-split-top__divider" aria-hidden />
      <button type="button" aria-label="Rotate" onClick={() => patchActive(rotateLayerTransform(active.transform))}>
        <RotateRightOutlined />
      </button>
      <button type="button" aria-label="Flip horizontal" onClick={() => patchActive(flipLayerTransform(active.transform, 'x'))}>
        <ColumnWidthOutlined />
      </button>
      <button type="button" aria-label="Flip vertical" onClick={() => patchActive(flipLayerTransform(active.transform, 'y'))}>
        <ColumnHeightOutlined />
      </button>
      <a
        aria-label="Download"
        href={active.mediaUrl}
        download
        target="_blank"
        rel="noreferrer"
      >
        <DownloadOutlined />
      </a>
      <button type="button" aria-label="Fill canvas" onClick={() => patchActive(maximizeLayerTransform(active.transform))}>
        <ExpandOutlined />
      </button>
    </div>
  )
}
