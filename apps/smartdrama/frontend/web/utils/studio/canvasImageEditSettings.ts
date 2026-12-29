export interface CanvasImageEditOutputSettings {
  prompt: string
  expectedImageCount: number
  size?: string
}

/**
 * 报价与提交共用同一份图片编辑输出参数。
 * 受保护编辑的输出尺寸由源图或扩图目标画布决定，不能再传 size 规格档。
 */
export function buildCanvasImageEditOutputSettings(input: {
  operation: 'REDRAW' | 'ERASE' | 'EXPAND'
  prompt?: string
  quality?: string
  count?: number
  target?: { targetWidth: number; targetHeight: number } | null
  finenessLabel?: string
  protectedCanvas?: boolean
}): CanvasImageEditOutputSettings {
  const expectedImageCount = Number.isInteger(input.count) && Number(input.count) > 0
    ? Number(input.count)
    : 1
  const quality = String(input.quality || '').trim()

  if (input.operation === 'EXPAND') {
    const target = input.target
      ? `${input.target.targetWidth}x${input.target.targetHeight}`
      : 'Target canvas size'
    return {
      prompt: `Naturally extend the image background and edges, keeping subject, art style and lighting consistent; target canvas ${quality || target}, detail level ${input.finenessLabel || 'Medium'}.`,
      expectedImageCount
    }
  }

  return {
    prompt: input.operation === 'REDRAW' ? String(input.prompt || '').trim() : '',
    expectedImageCount,
    ...(input.protectedCanvas !== true && quality ? { size: quality } : {})
  }
}
