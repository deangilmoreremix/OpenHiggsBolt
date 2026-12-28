import type { UserTextGenerationRequest } from '@/types/generation-api'
import { canvasApiStreamPost } from '@/utils/canvas/canvasApiClient'
import { parseSseEventBlock } from '@/utils/sseEventBlock'

/** One-shot request: never attach a conversation or a node writeback target. */
export function promptOptimizationRequest(modelName: string, prompt: string, mediaKind: 'image' | 'video' | 'text'): UserTextGenerationRequest {
  return {
    modelName,
    clientRequestId: 'prompt-optimization-quote',
    prompt: `Improve the following ${mediaKind} generation prompt, keeping its intent, subject and explicit constraints. ${mediaKind === 'text' ? 'Improve wording, structure and output requirements' : 'Improve composition, light and style'}${mediaKind === 'video' ? ' and camera movement' : ''}. Keep any asset reference markers from the original and do not invent asset content. Return only the complete ready-to-use prompt, in English, with no explanation and no surrounding quotes.\n\nOriginal prompt:\n${prompt.trim()}`,
    reasoningEnabled: false,
    includeReasoning: false,
    parameters: { max_tokens: 2000 },
    resultFormat: 'TEXT'
  }
}

/** Deltas are previews. Only the authoritative done payload can be applied. */
export async function streamPromptOptimization(request: UserTextGenerationRequest, signal: AbortSignal, onPreview: (text: string) => void): Promise<string> {
  const controller = new AbortController()
  const abort = () => controller.abort(signal.reason)
  signal.throwIfAborted()
  signal.addEventListener('abort', abort, { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  const armTimeout = () => {
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort(new Error('Optimization timed out, result unconfirmed; don\'t resubmit')), 60000)
  }
  try {
    armTimeout()
    const response = await canvasApiStreamPost('/api/user/generation/text?stream=true', request, controller.signal)
    if (!response.headers.get('content-type')?.includes('text/event-stream')) throw new Error('Server returned no text event stream')
    reader = response.body?.getReader()
    if (!reader) throw new Error('Text optimization returned no event stream')
    const decoder = new TextDecoder()
    let buffer = '', preview = ''
    while (true) {
      const chunk = await reader.read()
      signal.throwIfAborted()
      if (chunk.done) throw new Error('Optimization disconnected, unconfirmed; don\'t resubmit')
      armTimeout()
      buffer += decoder.decode(chunk.value, { stream: true })
      if (buffer.length > 1024 * 1024) throw new Error('Text event too large')
      let boundary: RegExpExecArray | null
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const event = parseSseEventBlock(buffer.slice(0, boundary.index))
        buffer = buffer.slice(boundary.index + boundary[0].length)
        if (!event || !['delta', 'done', 'failed', 'detached'].includes(event.event)) continue
        const data = JSON.parse(event.data) as { content?: string; message?: string }
        if (event.event === 'failed') throw new Error(data.message || 'Prompt optimization failed')
        if (event.event === 'detached') throw new Error('Task moved to background; see task history')
        if (typeof data.content !== 'string') throw new Error('Incomplete optimization response')
        if (event.event === 'done') {
          if (!data.content.trim()) throw new Error('Model returned an empty prompt')
          return data.content
        }
        preview += data.content
        if (preview.length > 1024 * 1024) throw new Error('Optimized text too long')
        onPreview(preview)
      }
    }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', abort)
    controller.abort()
    await reader?.cancel().catch(() => undefined)
  }
}
