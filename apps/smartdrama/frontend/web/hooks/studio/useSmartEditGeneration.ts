'use client'

import { useCallback } from 'react'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import { useStudioUiStore } from '@/stores/studioUi'

export function useSmartEditGeneration() {
  const runtime = useCanvasProjectRuntime()
  return useCallback(async (nodeId: string): Promise<boolean> => {
    const node = useStudioUiStore.getState().nodes.find((item) => item.id === nodeId)
    if (!runtime || !node) throw new Error('Generate assets in a saved canvas project')
    if (!runtime.canEdit || !runtime.canMutate) throw new Error('The canvas is not editable')
    if (node.data.kind === 'voice') {
      // 现有 Canvas generation 只声明 text/image/video；禁止把 voice 错发到 video 或 Mock。
      const errorMessage = 'Canvas voice-over generation isn\'t connected; connect existing audio'
      useStudioUiStore.getState().updateNodeData(nodeId, { status: 'failed', errorMessage })
      throw new Error(errorMessage)
    }
    if (node.data.kind !== 'video') throw new Error('Smart edit can only request video or voice-over assets')
    return runtime.generateNode('video', nodeId, node.data.prompt)
  }, [runtime])
}
