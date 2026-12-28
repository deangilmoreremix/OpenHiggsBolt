'use client'

import { Modal } from 'antd'
import type { ScriptDetailByProjectRequest, ScriptDetailRow } from '~/types/business-api'
import { userScriptDetailByProject, userScriptSave } from '~/utils/businessApi'
import {
  clearStoryScriptLocalSnapshot,
  flushStoryScriptAutoSave,
  getStoryScriptWriteBaseline,
  isStoryScriptConflictError,
  setStoryScriptServerBaseline
} from '~/utils/storyScriptPersistence'

function chooseConflictResolution(): Promise<'keep-local' | 'use-server'> {
  return new Promise((resolve) => {
    Modal.confirm({
      title: 'Script content conflict',
      content: 'The server script was updated elsewhere. Keep your content and save again, or load the server\'s.',
      okText: 'Keep mine and retry',
      cancelText: 'Load server content',
      closable: false,
      maskClosable: false,
      onOk: () => resolve('keep-local'),
      onCancel: () => resolve('use-server')
    })
  })
}

/**
 * 显式保存新版本。发生冲突时基于服务器最新基线重试，或按用户选择加载服务器内容。
 */
export async function saveStoryScriptAsNewVersion(
  ctx: ScriptDetailByProjectRequest,
  originalText: string,
  applyServerContent: (row: ScriptDetailRow | null) => void
): Promise<ScriptDetailRow | null> {
  const flushResult = await flushStoryScriptAutoSave(ctx)
  if (flushResult === 'conflict') return null
  if (flushResult === 'error') throw new Error('Changes not synced yet')

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const row = await userScriptSave({
        ...ctx,
        originalText,
        ...getStoryScriptWriteBaseline(ctx)
      })
      setStoryScriptServerBaseline(ctx, row)
      clearStoryScriptLocalSnapshot(ctx)
      return row
    } catch (error: unknown) {
      if (!isStoryScriptConflictError(error)) throw error

      const latest = await userScriptDetailByProject(ctx, { force: true })
      const latestText = String(latest?.originalText ?? '')
      setStoryScriptServerBaseline(ctx, latest)
      if (latestText === originalText) {
        // 正文相同仍需重试 /save，确保显式保存确实产生新版本。
        continue
      }

      const choice = await chooseConflictResolution()
      if (choice === 'use-server') {
        clearStoryScriptLocalSnapshot(ctx)
        applyServerContent(latest)
        return null
      }
    }
  }
  throw new Error('Script conflict persists')
}
