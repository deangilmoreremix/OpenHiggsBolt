'use client'

import { useRef } from 'react'
import { CloudUploadOutlined } from '@ant-design/icons'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioCanvasNode } from '@/types/studio'
import { upsertComposerRef } from '@/utils/studio/studioComposerRefs'
import { createTrackedObjectUrl } from '@/utils/objectUrl'
import { StudioComposerChip } from './StudioComposerChip'
import { StudioComposerFrame } from './StudioComposerFrame'

export function StudioDirectorComposer({ node }: { node: StudioCanvasNode }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const updateNodeData = useStudioUiStore((state) => state.updateNodeData)
  return (
    <>
      <StudioComposerFrame
        node={node}
        placeholder="Upload a reference, or describe the director composition"
        bottomLeft={
          <StudioComposerChip icon={<CloudUploadOutlined />} label="Upload" arrow={false} onClick={() => inputRef.current?.click()} />
        }
      />
      <input
        ref={inputRef}
        hidden
        type="file"
        accept="image/*"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (!file) return
          const previewUrl = createTrackedObjectUrl(file)
          updateNodeData(node.id, {
            prompt: `Recognized: ${file.name}. Use this reference to produce a director composition preview.`,
            composerRefs: upsertComposerRef(node.data.composerRefs, {
              id: `upload:${file.name}:${file.lastModified}`,
              kind: 'upload',
              title: file.name,
              mediaKind: 'image',
              previewUrl,
              channel: 'attachment'
            })
          })
          event.target.value = ''
        }}
      />
    </>
  )
}
