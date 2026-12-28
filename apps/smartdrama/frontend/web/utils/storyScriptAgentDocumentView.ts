export type StoryScriptAgentDocumentStatus = 'complete' | 'streaming' | 'error' | 'stopped'

export interface StoryScriptAgentDocumentViewInput {
  status: StoryScriptAgentDocumentStatus
  content: string
  contentIsPlaceholder?: boolean
  actionsAllowed?: boolean
  statusText?: string
  responseMode?: 'SCREENPLAY' | 'DIAGNOSTIC'
}

export interface StoryScriptAgentDocumentView {
  title: string
  subtitle: string
  bodyText: string
  bodyIsPlaceholder: boolean
  showBody: boolean
  showActions: boolean
}

/**
 * 把 Runtime 状态、剧本增量和成稿映射成文档卡。
 */
export function resolveStoryScriptAgentDocumentView(
  input: StoryScriptAgentDocumentViewInput
): StoryScriptAgentDocumentView {
  const isStreaming = input.status === 'streaming'
  const isError = input.status === 'error'
  const isStopped = input.status === 'stopped'
  const rawContent = String(input.content || '')
  const stoppedStatusOnly = isStopped && /^(?:生成|诊断)?已停止$/.test(rawContent.trim())
  const content = stoppedStatusOnly ? '' : rawContent
  const hasRenderableContent = Boolean(content.trim())
  const hasContent = hasRenderableContent && input.contentIsPlaceholder !== true
  const showBody = isError || hasRenderableContent
  const bodyIsPlaceholder = !hasContent

  const view: StoryScriptAgentDocumentView = {
    title: isError ? 'Generation incomplete' : isStopped ? 'Stopped' : isStreaming ? (hasContent ? 'Writing script' : 'Thinking') : 'Agent script document',
    subtitle: isStreaming
      ? hasContent
        ? 'Content writes into the document live'
        : 'Streaming ideas'
      : isStopped
        ? 'Generation stopped'
        : isError ? 'Generation incomplete; see the error and retry' : 'Expand to preview and bring into script',
    bodyText: hasRenderableContent ? content : isError ? 'No content' : '',
    bodyIsPlaceholder,
    showBody,
    showActions: !isStreaming && !isError && hasContent && input.actionsAllowed !== false
  }
  if (input.responseMode === 'DIAGNOSTIC' && isStopped) {
    return {
      ...view,
      title: 'Diagnosis stopped',
      subtitle: 'Diagnosis stopped'
    }
  }
  if (input.responseMode === 'DIAGNOSTIC' && !isStreaming && !isError && !isStopped) {
    return {
      ...view,
      title: 'Script diagnosis',
      subtitle: 'Analysis won\'t overwrite the script'
    }
  }
  return view
}
