import { describe, it, expect } from 'vitest'
import { checkRequests, assertNoPaidRequests } from '../e2e/helpers/paidRequestCheck'

const free = ['http://127.0.0.1:3261/personalization-demo', 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_q8f16.onnx', 'https://cdn-lfs.hf.co/x', 'https://cdn.jsdelivr.net/npm/x', 'blob:http://127.0.0.1:3261/a']

describe('paid speech request check (used by e2e/smart-speech-batch-live.spec.ts)', () => {
  it('passes a free run and reports how many requests it saw', () => {
    const r = assertNoPaidRequests(free)
    expect(r.total).toBe(4); expect(r.paid).toEqual([])
  })
  it('an empty capture fails: nothing captured proves nothing', () => {
    expect(() => assertNoPaidRequests([])).toThrow(/No requests were captured/)
  })
  it('negative control: injected paid speech endpoints are flagged', () => {
    for (const bad of ['https://api.elevenlabs.io/v1/text-to-speech/x', 'https://api.openai.com/v1/audio/speech', 'https://api.minimax.io/v1/t2a_v2', 'https://texttospeech.googleapis.com/v1/text:synthesize', 'https://eastus.tts.speech.microsoft.com/cognitiveservices/v1', 'https://polly.eu-west-1.amazonaws.com/v1/speech', 'http://127.0.0.1:3261/api/agent-audio']) {
      expect(checkRequests([...free, bad]).ok, bad).toBe(false)
      expect(() => assertNoPaidRequests([...free, bad]), bad).toThrow()
    }
  })
  it('a model file whose path contains "tts" on the free model host is not read as a paid route', () => {
    const hf = 'https://huggingface.co/api/resolve-cache/models/Supertone/supertonic-3/3cadd1ee/onnx%2Ftts.json'
    expect(checkRequests([...free, hf]).paid).toEqual([])
    expect(() => assertNoPaidRequests([...free, hf])).not.toThrow()
    // the same path on this app or any other host still is a paid route
    expect(checkRequests([...free, 'http://127.0.0.1:3261/api/tts/speak']).ok).toBe(false)
    expect(checkRequests([...free, 'https://example.net/api/resolve-cache/onnx%2Ftts.json']).ok).toBe(false)
  })
  it('an unknown host is reported', () => {
    expect(() => assertNoPaidRequests([...free, 'https://tracker.example.net/a'])).toThrow(/outside the free allow-list/)
  })
})
