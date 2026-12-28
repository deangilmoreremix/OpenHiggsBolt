'use client'

import { LinkOutlined } from '@ant-design/icons'
import type { StudioCanvasNode } from '@/types/studio'

export function StudioLibraryComposer({ node }: { node: StudioCanvasNode }) {
  return (
    <div className="studio-composer studio-composer--library">
      <LinkOutlined />
      <div><strong>{node.data.title}</strong><span>Dragging from this node can only add image nodes</span></div>
    </div>
  )
}
