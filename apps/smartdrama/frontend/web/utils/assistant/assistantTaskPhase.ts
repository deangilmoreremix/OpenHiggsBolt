import type { AssistantTask } from '~/types/assistant-api'

/** ETA phase describes local work, not a provider acceptance or terminal outcome. */
export function assistantTaskPhase(task: AssistantTask): string | undefined {
  if (['SUCCEEDED', 'FAILED', 'CANCELLED', 'CANCELED', 'COMPLETED'].includes(task.status)) return undefined
  return ({ QUEUED: 'Queued', STARTING: 'Preparing to generate', GENERATING: 'Generating', RECONCILING: 'Status pending verification' } as Record<string, string>)[task.eta?.phase || '']
}
