interface InputFeedback {
  ruleError?: string | null
  referenceError?: string | null
  quoteError?: string | null
  disabledReason?: string | null
  idleReason?: string
  missingPrompt: boolean
  unmatched: boolean
  loading: boolean
}

const unsupportedInputs: Record<string, string> = {
  '模型不支持视频': 'In this mode the model doesn\'t support reference video. Remove it or switch models.',
  '模型不支持图片': 'In this mode the model doesn\'t support reference images. Remove them or switch models.',
  '模型不支持音频': 'In this mode the model doesn\'t support reference audio. Remove it or switch models.'
}

/** 先说明具体输入错误，再说明缺少的输入。报价更新中不展示上一组参数的错误。 */
export function canvasComposerInputFeedback(input: InputFeedback) {
  if (input.ruleError) return input.ruleError
  if (input.loading) return ''
  const reason = input.referenceError || input.quoteError || input.disabledReason
    || (input.unmatched ? 'No billing rule for these parameters' : '')
    || (input.missingPrompt ? 'Enter content to generate.' : '') || input.idleReason || ''
  return unsupportedInputs[reason] ?? reason
}
