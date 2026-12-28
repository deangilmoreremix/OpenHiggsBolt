'use client'

import { message } from 'antd'

export function StudioScriptNodePreview({
  content,
  badge,
  viewLabel = 'View →',
  onView
}: {
  content: string
  badge?: string
  viewLabel?: string
  onView: () => void
}) {
  return (
    <div className="studio-script-node-preview">
      {badge ? <span className="studio-script-node-preview__badge">{badge}</span> : null}
      <p className="studio-script-node-preview__body">
        {content}
      </p>
      <div className="studio-script-node-preview__fade" aria-hidden />
      <button
        type="button"
        className="studio-script-node-preview__view nodrag"
        onClick={(event) => {
          event.stopPropagation()
          onView()
        }}
      >
        {viewLabel}
      </button>
    </div>
  )
}

export async function copyStudioScriptText(content: string, label = 'Script'): Promise<void> {
  if (!content.trim()) {
    message.warning(`${label} is empty`)
    return
  }
  try {
    await navigator.clipboard.writeText(content)
    message.success(`${label} copied`)
  } catch {
    message.error('Copy failed, select the text manually')
  }
}
