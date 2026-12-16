// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { DEFAULT_PREFERENCES, PREFERENCES_KEY, loadPreferences, motionReduced, sanitizePreferences, savePreferences } from '@/src/lib/smartsales/preferences'
import { HOSTED_SUMMARY_PATH, fetchHostedSummary } from '@/src/lib/smartsales/reports/hostedClient'

const fakeStore = () => {
  const m = new Map<string, unknown>()
  return { m, getSetting: async (k: string) => m.get(k), setSetting: async (k: string, v: unknown) => { m.set(k, v) } }
}

describe('SmartSales preferences', () => {
  it('defaults, and sanitizes anything read back', () => {
    expect(sanitizePreferences(undefined)).toEqual(DEFAULT_PREFERENCES)
    expect(sanitizePreferences({ voiceId: 'am_michael', difficulty: 'hard', speechMode: 'voice', reducedMotion: 'on', extra: 1 })).toEqual({ voiceId: 'am_michael', difficulty: 'hard', speechMode: 'voice', reducedMotion: 'on' })
    expect(sanitizePreferences({ voiceId: '<script>', difficulty: 'nightmare', speechMode: 'x', reducedMotion: 'maybe' })).toEqual(DEFAULT_PREFERENCES)
    expect(sanitizePreferences([1, 2])).toEqual(DEFAULT_PREFERENCES)
  })
  it('saves and loads through the settings store, and falls back to defaults when it fails', async () => {
    const s = fakeStore()
    const saved = await savePreferences(s, { voiceId: 'bf_emma', difficulty: 'easy', speechMode: 'voice', reducedMotion: 'off' })
    expect(s.m.get(PREFERENCES_KEY)).toEqual(saved)
    expect(await loadPreferences(s)).toEqual(saved)
    expect(await loadPreferences(null)).toEqual(DEFAULT_PREFERENCES)
    expect(await loadPreferences({ getSetting: async () => { throw new Error('idb') }, setSetting: async () => undefined })).toEqual(DEFAULT_PREFERENCES)
  })
  it('motion: explicit choice beats the system setting', () => {
    expect(motionReduced('on', false)).toBe(true)
    expect(motionReduced('off', true)).toBe(false)
    expect(motionReduced('system', true)).toBe(true)
    expect(motionReduced('system', false)).toBe(false)
  })
})

const SUMMARY = { totals: { calls: 2, minutes: 10, averageScore: 70 }, trend: [{ at: '2026-12-01', score: 60 }], categories: [], recent: [], generatedAt: '' }
describe('hosted training summary client', () => {
  it('reads only from the pod origin it is given, with the pod cookie, and normalizes the payload', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 200, json: async () => SUMMARY })) as unknown as typeof fetch
    const r = await fetchHostedSummary('https://smartsales.smartvid.app/some/path', f)
    expect(r.ok && r.summary.totals.calls).toBe(2)
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`https://smartsales.smartvid.app${HOSTED_SUMMARY_PATH}`)
    expect(init).toMatchObject({ method: 'GET', credentials: 'include', mode: 'cors' })
  })
  it('never fetches without a session origin (so it cannot wake the pod), and rejects odd origins', async () => {
    const f = vi.fn() as unknown as typeof fetch
    expect(await fetchHostedSummary(null, f)).toEqual({ ok: false, reason: 'no_session' })
    expect(await fetchHostedSummary('javascript:1', f)).toEqual({ ok: false, reason: 'no_session' })
    expect(f).not.toHaveBeenCalled()
  })
  it('maps 401/403, server errors, bad payloads and network failures to reasons', async () => {
    const mk = (status: number, body: unknown = {}) => (async () => ({ ok: status < 400, status, json: async () => body })) as unknown as typeof fetch
    expect(await fetchHostedSummary('https://p.example', mk(401))).toEqual({ ok: false, reason: 'not_signed_in' })
    expect(await fetchHostedSummary('https://p.example', mk(403))).toEqual({ ok: false, reason: 'not_signed_in' })
    expect(await fetchHostedSummary('https://p.example', mk(500))).toEqual({ ok: false, reason: 'unreachable' })
    expect(await fetchHostedSummary('https://p.example', mk(200, { nope: true }))).toEqual({ ok: false, reason: 'invalid' })
    expect(await fetchHostedSummary('https://p.example', (async () => { throw new Error('offline') }) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'unreachable' })
  })
})
