import type { CanvasId, CanvasTaskProjection } from '@/types/canvas-api'
import { canvasProjectDelete, canvasWorkspaceActiveTasks } from '@/utils/business/canvas'
import { userTaskCancel } from '@/utils/business/task'

function taskLabel(task: CanvasTaskProjection): string {
  if (task.sourceType === 'RUNTIME_RUN') return 'Agent or Skill runs'
  const status = String(task.status || '').toUpperCase()
  if (status === 'QUEUED') return 'queued tasks'
  if (status === 'PENDING') return 'pending tasks'
  return 'running generation tasks'
}

/**
 * 项目删除的服务端契约要求工作区没有活跃任务。删除前只自动取消当前用户
 * 仍可取消的媒体排队任务；已经受理、由他人发起或 Runtime 管理的任务保留
 * 服务端权威状态，并向用户说明阻塞原因。
 */
export async function deleteCanvasProjectAfterCancellingQueuedTasks(
  projectId: CanvasId,
  workspaceId: CanvasId
): Promise<{ cancelledTaskCount: number }> {
  const active = await canvasWorkspaceActiveTasks(workspaceId)
  const blocked = active.items.find((task) => task.sourceType === 'RUNTIME_RUN'
    || String(task.status || '').toUpperCase() !== 'QUEUED'
    || task.taskId == null
    || task.canCancel !== true)
  if (blocked) {
    throw new Error(`Project still has ${taskLabel(blocked)}; stop or wait before deleting`)
  }

  for (const task of active.items) {
    await userTaskCancel({ taskId: String(task.taskId), taskSource: 'MEDIA' })
  }
  if (active.items.length > 0) {
    const refreshed = await canvasWorkspaceActiveTasks(workspaceId)
    if (refreshed.items.length > 0) {
      throw new Error('Cancel state not synced, retry deleting later')
    }
  }

  await canvasProjectDelete(projectId)
  return { cancelledTaskCount: active.items.length }
}
