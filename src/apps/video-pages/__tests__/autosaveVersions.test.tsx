// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
import { useAutosave } from '../useAutosave'
import VersionHistory, { addVersion, localVersionStore } from '../VersionHistory'
import { AUTOSAVE_MS, MAX_VERSIONS, saveRecovery } from '@/src/lib/landingPages/enhance/drafts.js'

const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) }, m } }
const puck = (t: string) => ({ content: [{ type: 'TextBlock', props: { id: 'a', text: t } }], root: { props: {} } })

let api: any
const Harness = (p: any) => { api = useAutosave(p); return null }
const mount = (el: React.ReactElement) => { const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host); act(() => { root.render(el) }); return { host, root } }

describe('useAutosave', () => {
  beforeEach(() => { vi.useFakeTimers(); document.body.innerHTML = '' })
  afterEach(() => { vi.useRealTimers() })
  const base = (over: any = {}) => ({ userId: 'u1', pageId: 'p1', getData: () => puck('x'), getTitle: () => 'T', baseUpdatedAt: '2026-01-01T00:00:00Z', serverUpdatedAt: '2026-01-01T00:00:00Z', serverPuck: puck('old'), storage: memStore(), ...over })

  it('debounces, writes recovery and saves the draft', async () => {
    const saveDraft = vi.fn().mockResolvedValue({}); const props = base({ saveDraft })
    mount(<Harness {...props} />)
    act(() => { api.markEdited() })
    expect(api.state.status).toBe('pending')
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_MS - 1) })
    expect(saveDraft).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(2) })
    expect(saveDraft).toHaveBeenCalledTimes(1)
    expect(props.storage.m.size).toBe(1)
    expect(api.state.status).toBe('saved')
  })
  it('is honest when there is no remote save', async () => {
    mount(<Harness {...base()} />)
    act(() => { api.markEdited() })
    await act(async () => { await api.flushNow() })
    expect(api.statusText).toBe('Saved on this device only')
  })
  it('retries after a failure with backoff', async () => {
    const saveDraft = vi.fn().mockRejectedValueOnce(new Error('net')).mockResolvedValue({})
    mount(<Harness {...base({ saveDraft })} />)
    act(() => { api.markEdited() })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_MS) })
    expect(api.state.status).toBe('error')
    await act(async () => { vi.advanceTimersByTime(2000) })
    expect(saveDraft).toHaveBeenCalledTimes(2)
    expect(api.state.status).toBe('saved')
  })
  it('offers a recovery copy and restore clears it', () => {
    const props = base()
    saveRecovery(props.storage, { userId: 'u1', pageId: 'p1', puck: puck('recovered'), title: 'R', baseUpdatedAt: props.baseUpdatedAt })
    mount(<Harness {...props} />)
    expect(api.recovery.puck.content[0].props.text).toBe('recovered')
    let got: any; act(() => { got = api.restore() })
    expect(got.title).toBe('R')
    expect(api.recovery).toBeNull()
    expect(props.storage.m.size).toBe(0)
  })
  it('clears the signed-out user\'s local drafts when the user id goes from a value to empty (VP-131)', () => {
    localStorage.clear(); localStorage.setItem('other', 'keep')
    saveRecovery(localStorage, { userId: 'u1', pageId: 'p1', puck: puck('mine'), title: 'T', baseUpdatedAt: 'x' })
    saveRecovery(localStorage, { userId: 'u1', pageId: 'p2', puck: puck('mine too'), title: 'T', baseUpdatedAt: 'x' })
    saveRecovery(localStorage, { userId: 'u2', pageId: 'p1', puck: puck('someone else'), title: 'T', baseUpdatedAt: 'x' })
    const { root } = mount(<Harness {...base({ storage: undefined })} />)
    expect(localStorage.length).toBe(4)
    act(() => { root.render(<Harness {...base({ storage: undefined, userId: '' })} />) })
    const left = Object.keys(localStorage).sort()
    expect(left.filter((k) => k.startsWith('vp-draft:')).every((k) => k.includes(':u2:'))).toBe(true)
    expect(left).toContain('other'); expect(left.length).toBe(2)
    localStorage.clear()
  })
  it('does not clear anything when the user id merely appears after loading', () => {
    localStorage.clear()
    saveRecovery(localStorage, { userId: 'u1', pageId: 'p1', puck: puck('mine'), title: 'T', baseUpdatedAt: 'x' })
    const { root } = mount(<Harness {...base({ storage: undefined, userId: '' })} />)
    act(() => { root.render(<Harness {...base({ storage: undefined, userId: 'u1' })} />) })
    expect(localStorage.length).toBe(1)
    localStorage.clear()
  })
  it('detects a conflict and does not overwrite the server draft', async () => {
    const saveDraft = vi.fn().mockResolvedValue({})
    mount(<Harness {...base({ saveDraft, serverUpdatedAt: '2026-02-01T00:00:00Z' })} />)
    act(() => { api.markEdited() })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_MS) })
    expect(api.state.status).toBe('conflict')
    expect(saveDraft).not.toHaveBeenCalled()
  })
  it('markSaved clears the recovery copy', async () => {
    const props = base(); mount(<Harness {...props} />)
    await act(async () => { await api.flushNow() })
    expect(props.storage.m.size).toBe(1)
    act(() => { api.markSaved() })
    expect(props.storage.m.size).toBe(0)
  })
})

describe('VersionHistory', () => {
  beforeEach(() => { document.body.innerHTML = '' })
  it('restores a version after one confirmation click', () => {
    const onRestore = vi.fn()
    const versions = addVersion([], { puck: puck('v1'), title: 'First', now: 1000 })
    const { host } = mount(<VersionHistory versions={versions} onRestore={onRestore} />)
    act(() => { (host.querySelector('button[aria-label^="Restore version"]') as HTMLElement).click() })
    expect(onRestore).not.toHaveBeenCalled()
    act(() => { Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Yes, restore')!.click() })
    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ title: 'First' }))
  })
  it('keeps at most MAX_VERSIONS in the local store and skips duplicates', () => {
    let list: any[] = []
    for (let i = 0; i < MAX_VERSIONS + 5; i++) list = addVersion(list, { puck: puck(`v${i}`), title: 't', now: 1000 + i })
    expect(list.length).toBe(MAX_VERSIONS)
    expect(addVersion(list, { puck: puck(`v${MAX_VERSIONS + 4}`), title: 't', now: 99999 })).toBe(list)
    const s = memStore(); const store = localVersionStore('u', 'p', s); store.save(list)
    expect(store.load().length).toBe(MAX_VERSIONS)
  })
})
