import { message } from 'antd'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import {
  loadStudioImageSubmitPools,
  submitStudioImageNode
} from '@/hooks/studio/studioImageNodeSubmit'
import { useStudioUiStore } from '@/stores/studioUi'
import { canvasUserModelList } from '@/utils/business/model'
import { canvasErrorMessage } from '@/utils/canvas/canvasErrorMessage'
import { canvasGenerationCapability, compatibleCanvasGenerationModels } from '@/utils/studio/canvasGenerationModels'
import { pickStudioComposerDefaultModel } from '@/utils/studio/studioComposerDefaultModel'
import { studioExplicitModelSelection } from '@/utils/studio/studioExplicitModelSelection'
import { isStudioNodeBatchExecutable, listGroupExecutableNodeIds } from '@/utils/studio/studioGroupActions'
import { planStudioStoryboardCompositionSubmit } from '@/utils/studio/studioStoryboardCompositionSubmit'

export type StudioGroupImageExecution = {
  id: string
  title: string
  status: 'pending' | 'running' | 'completed' | 'accepted' | 'failed'
  reason?: string
}

type GroupImageRuntime = Pick<CanvasProjectWorkspaceRuntime,
  'canEdit' | 'canMutate' | 'canUseFeature' | 'isNodeBusy' | 'generateNodeResult'>

const imageMode = (data: { mediaUrl?: string; composerRefs?: { mediaKind: string }[] }) =>
  canvasGenerationCapability('image', Boolean(data.mediaUrl || data.composerRefs?.some(ref => ref.mediaKind === 'image')))

export async function executeStudioGroupImages(input: {
  scopeKey: string
  groupId: string
  nodes: StudioGroupImageExecution[]
  runtime: GroupImageRuntime
  onUpdate: (node: StudioGroupImageExecution) => void
}) {
  const { scopeKey, groupId, nodes, runtime, onUpdate } = input
  const readNode = (id: string) => {
    const store = useStudioUiStore.getState()
    if (store.scopeKey !== scopeKey) throw new Error('Canvas switched; node not submitted')
    const node = store.nodes.find(item => item.id === id)
    if (!node) throw new Error('Node deleted')
    if (!store.groups.some(group => group.id === groupId && group.childIds.includes(id))) {
      throw new Error('Node left the group')
    }
    if (!isStudioNodeBatchExecutable(node)) throw new Error('Node changed; can\'t generate')
    if (runtime.isNodeBusy(id)) throw new Error('Node already has a running task')
    return node
  }

  for (const entry of nodes) {
    onUpdate({ ...entry, status: 'running' })
    try {
      let node = readNode(entry.id)
      if (!runtime.canEdit || !runtime.canUseFeature('canvas.generate')) {
        throw new Error('This account cannot generate on the canvas')
      }
      if (!runtime.canMutate) throw new Error('Canvas collaboration not ready, please try later')

      if (!node.data.model?.trim()) {
        const mode = imageMode(node.data)
        const models = await canvasUserModelList({ modelType: 'image', generateMode: mode })
        node = readNode(entry.id)
        if (!node.data.model?.trim()) {
          if (imageMode(node.data) !== mode) throw new Error('Reference image changed, run the node again')
          const available = compatibleCanvasGenerationModels(models, 'image', mode === 'image_to_image')
          const model = pickStudioComposerDefaultModel(available)
          if (!model) throw new Error(mode === 'image_to_image' ? 'No image-to-image model' : 'No text-to-image model')
          useStudioUiStore.getState().updateNodeData(entry.id,
            studioExplicitModelSelection('image', model, node.data.generationOptions ?? {}))
        }
      }

      let prompt = node.data.prompt ?? ''
      if (node.data.storyboardCompositionId) {
        const plan = planStudioStoryboardCompositionSubmit({ node, userPrompt: prompt })
        if ('error' in plan) throw new Error(plan.error)
        prompt = plan.finalPrompt
      }
      if (!prompt.trim()) throw new Error('Enter a generation prompt')

      const result = await runtime.generateNodeResult('image', entry.id, prompt)
      if (result.status === 'blocked') throw new Error(result.reason)
      onUpdate({ ...entry, status: result.status, reason: result.status === 'accepted' ? result.reason : undefined })
    } catch (error: unknown) {
      onUpdate({ ...entry, status: 'failed', reason: canvasErrorMessage(error, 'Image generation failed') })
    }
  }
}

/** 旧流程项目仍沿用原分镜生成入口。 */
export async function executeLegacyStudioGroupImages(childIds: string[]): Promise<number> {
  const store = useStudioUiStore.getState()
  const ids = listGroupExecutableNodeIds(store.nodes, childIds)
  if (!ids.length) {
    message.warning('No runnable nodes')
    return 0
  }
  message.info(`Starting group run (${ids.length} nodes)`)
  let pools
  try {
    pools = await loadStudioImageSubmitPools()
  } catch {
    message.error('Failed to read model pool')
    return 0
  }
  let ok = 0
  for (const id of ids) {
    try {
      if (await submitStudioImageNode(id, pools)) ok += 1
    } catch {
      // 单个失败继续
    }
  }
  if (ok) message.success(`Group run done: ${ok}/${ids.length} succeeded`)
  else message.warning('Group run submitted no nodes')
  return ok
}
