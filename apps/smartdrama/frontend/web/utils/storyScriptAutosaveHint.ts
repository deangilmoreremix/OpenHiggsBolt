import type { StoryScriptSaveStatus } from '~/utils/storyScriptPersistence'

/** 剧本编辑器右下角自动保存状态文案 */
export function formatStoryScriptAutosaveHint(
  status: StoryScriptSaveStatus,
  lastSavedAt: number | null
): string {
  if (status === 'dirty' || status === 'saving') return 'Auto saving'
  if (status === 'error') return 'Failed to save'
  if (status === 'conflict') return 'Content conflict'
  if (!lastSavedAt) return 'Saved'
  const time = new Date(lastSavedAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
  return `Saved ${time}`
}
