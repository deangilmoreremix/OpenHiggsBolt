/** A director answer as plain data (status + JSON body), for the route and for the background job alike. */
export interface DirectorReply {
  status: number
  body: unknown
}

/**
 * Every way the director can fail, with the real cause: the client shows it (and never swaps in an unrelated template
 * silently). OpenAI's own status and message travel with the error.
 */
export function directorFailureReply(err: unknown): DirectorReply {
  const status = (err as { status?: number })?.status
  const message = err instanceof Error ? err.message : 'The director failed'
  const name = err instanceof Error ? err.name : ''
  const retryAfterMs = (err as { retryAfterMs?: number })?.retryAfterMs
  const reply = (code: string, http: number, error: string): DirectorReply => ({ status: http, body: { error, code, ...(status ? { upstreamStatus: status } : {}), ...(retryAfterMs ? { retryAfterMs } : {}) } })
  if (status === 401) return reply('OPENAI_KEY_REJECTED', 401, `OpenAI rejected the API key (HTTP 401): ${message}`)
  // 403 means the key is valid but this project may not use the model: say so instead of calling the key bad.
  if (status === 403) return reply('OPENAI_ACCESS_DENIED', 403, `Your OpenAI key is valid but OpenAI denied access (HTTP 403): ${message}`)
  if (status === 429) return reply('OPENAI_RATE_LIMITED', 429, `OpenAI rate limit or quota reached (HTTP 429): ${message}`)
  if (name === 'ModelOutputError') {
    const code = (err as { code?: string }).code ?? 'BAD_OUTPUT';
    return reply(code, 502, message);
  }
  if (name === 'TimeoutError' || name === 'AbortError') return reply('DIRECTOR_TIMEOUT', 504, 'The director did not answer within 55 seconds.')
  if (status && status >= 500) return reply('OPENAI_UNAVAILABLE', 502, `OpenAI is unavailable (HTTP ${status}): ${message}`)
  if (status === 404) return reply('OPENAI_MODEL_UNAVAILABLE', 502, `The director's model is not available to this OpenAI key (HTTP 404): ${message}`)
  if (status) return reply('OPENAI_REQUEST_REJECTED', 502, `OpenAI rejected the request (HTTP ${status}), for example an unknown model or a bad request: ${message}`)
  if (err instanceof SyntaxError) return reply('BAD_OUTPUT', 502, 'The director returned text that is not valid JSON.')
  return reply('DIRECTOR_FAILED', 502, message)
}

