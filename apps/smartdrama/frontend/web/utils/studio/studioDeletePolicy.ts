import type { StudioCanvasNode, StudioTask } from '@/types/studio'

/** 普通节点可撤销删除；运行中的远端工作及结构化分镜需要用户确认。 */
export function studioDeleteReason(nodes: StudioCanvasNode[], tasks: StudioTask[]): string | null {
  const ids = new Set(nodes.map((node) => node.id))
  const activeTask = tasks.some((task) =>
    ['queued', 'running', 'waiting'].includes(task.status)
    && [task.nodeId, ...(task.targetNodeIds ?? [])].some((id) => id && ids.has(id)))
  if (activeTask || nodes.some(({ data }) =>
    ['queued', 'generating'].includes(data.status)
    || ['QUEUED', 'PENDING', 'PROCESSING'].includes(data.storyboardPromptTaskStatus ?? ''))) {
    return 'These nodes have unfinished tasks. Cancelable queued ones stop first; wait for running ones.'
  }
  if (nodes.some(({ data }) => (data.storyboardRows?.length ?? 0) > 0
    || data.gridStoryboard?.cells.some((cell) => cell.mediaUrl || cell.status === 'generating' || cell.status === 'uploading')
    || data.layerSeparation?.dirty)) {
    return 'These nodes hold storyboard content, grid assets or unsaved layer edits, which will be removed.'
  }
  if (nodes.some(({ data }) => data.mediaUrl?.startsWith('blob:'))) {
    return 'Unsaved local media may not be recoverable after undo; save assets first.'
  }
  return null
}
