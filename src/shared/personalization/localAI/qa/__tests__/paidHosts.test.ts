import { describe, expect, it } from 'vitest'
import { findPaidCalls } from '../paidHosts'

describe('paid service detection', () => {
  it('finds paid hosts, drops query strings (and any text in them), and ignores free ones', () => {
    const calls = findPaidCalls(['https://huggingface.co/x/model.onnx', 'https://api.minimax.io/v1/t2a?text=Hi%20Sarah', 'https://api.minimax.io/v1/t2a?text=other', 'https://cdn.jsdelivr.net/a.js', 'blob:http://x/1'])
    expect(calls.map((c) => [c.service, c.count])).toEqual([['MiniMax', 2]])
    expect(calls[0].example).not.toMatch(/Sarah|text=/)
  })
  it('counts the app\'s own forwarding routes, never a source file with a provider name', () => {
    expect(findPaidCalls(['http://127.0.0.1:3261/src/lib/muapi.js'], '127.0.0.1:3261')).toEqual([])
    expect(findPaidCalls(['http://127.0.0.1:3261/api/v1/x'], '127.0.0.1:3261')[0]?.service).toMatch(/paid generation/)
    expect(findPaidCalls(['https://api.muapi.ai/api/v1/x'])[0]?.service).toBe('MuAPI')
    expect(findPaidCalls(['https://cdn.muapi.ai/models/gemini.png'], 'app.example')).toEqual([])
  })
})
