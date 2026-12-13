// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
import { useAutosave } from '../useAutosave'
import VersionHistory, { addVersion, localVersionStore } from '../VersionHistory'
import { useVersions } from '../useVersions'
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
  it('deletes a version only after one confirmation click, and only when onDelete is given', () => {
    const onDelete = vi.fn()
    const versions = addVersion([], { puck: puck('v1'), title: 'First', now: 1000 })
    const a = mount(<VersionHistory versions={versions} onRestore={vi.fn()} />)
    expect(a.host.querySelector('button[aria-label^="Delete version"]')).toBeNull()
    const { host } = mount(<VersionHistory versions={versions} onRestore={vi.fn()} onDelete={onDelete} />)
    act(() => { (host.querySelector('button[aria-label^="Delete version"]') as HTMLElement).click() })
    expect(onDelete).not.toHaveBeenCalled()
    act(() => { Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Yes, delete')!.click() })
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ title: 'First' }))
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

const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve() }) }
const err = (status: number) => Object.assign(new Error('x'), { status })

describe('useAutosave with a server draft', () => {
  beforeEach(() => { vi.useFakeTimers(); document.body.innerHTML = '' })
  afterEach(() => { vi.useRealTimers() })
  const base = (over: any = {}) => ({ userId: 'u1', pageId: 'p1', getData: () => puck('x'), getTitle: () => 'T', baseUpdatedAt: '2026-01-01T00:00:00Z', serverUpdatedAt: '2026-01-01T00:00:00Z', serverPuck: puck('old'), storage: memStore(), ...over })

  it('offers a draft saved on another device and restores it', async () => {
    const loadDraft = vi.fn().mockResolvedValue({ puck: puck('from phone'), title: 'Phone', baseUpdatedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' })
    mount(<Harness {...base({ loadDraft })} />)
    await flush()
    expect(api.recovery.puck.content[0].props.text).toBe('from phone')
    let got: any; act(() => { got = api.restore() })
    expect(got.title).toBe('Phone')
    expect(api.recovery).toBeNull()
  })
  it('ignores a server draft identical to the live page, and a failing load', async () => {
    mount(<Harness {...base({ loadDraft: vi.fn().mockResolvedValue({ puck: puck('old'), updatedAt: '2026-01-02T00:00:00Z' }) })} />)
    await flush(); expect(api.recovery).toBeNull()
    mount(<Harness {...base({ loadDraft: vi.fn().mockRejectedValue(err(404)) })} />)
    await flush(); expect(api.recovery).toBeNull()
  })
  it('prefers the newer of the local and the server copy', async () => {
    const props = base({ loadDraft: vi.fn().mockResolvedValue({ puck: puck('server'), updatedAt: '2030-01-01T00:00:00Z' }) })
    saveRecovery(props.storage, { userId: 'u1', pageId: 'p1', puck: puck('local'), title: 'L', baseUpdatedAt: props.baseUpdatedAt, now: Date.parse('2026-03-01T00:00:00Z') })
    mount(<Harness {...props} />); await flush()
    expect(api.recovery.puck.content[0].props.text).toBe('server')
  })
  it('discard removes the server draft too; a real save also removes it', async () => {
    const discardDraft = vi.fn().mockResolvedValue({})
    mount(<Harness {...base({ discardDraft, loadDraft: vi.fn().mockResolvedValue({ puck: puck('s'), updatedAt: '2026-01-02T00:00:00Z' }) })} />); await flush()
    act(() => { api.discard() }); await flush()
    expect(discardDraft).toHaveBeenCalledTimes(1)
    act(() => { api.markSaved() }); await flush()
    expect(discardDraft).toHaveBeenCalledTimes(2)
  })
  it('a 409 from the server is a conflict, not an error loop', async () => {
    const saveDraft = vi.fn().mockRejectedValue(err(409))
    mount(<Harness {...base({ saveDraft })} />)
    act(() => { api.markEdited() })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_MS) })
    expect(api.state.status).toBe('conflict')
    await act(async () => { vi.advanceTimersByTime(60000) })
    expect(saveDraft).toHaveBeenCalledTimes(1)
  })
  it.each([401, 404, 503])('degrades to this device when the draft route answers %i, and stops calling it', async (status) => {
    const saveDraft = vi.fn().mockRejectedValue(err(status))
    const props = base({ saveDraft }); mount(<Harness {...props} />)
    act(() => { api.markEdited() })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_MS) })
    expect(api.state.status).toBe('saved')
    expect(api.statusText).toBe('Saved on this device only')
    expect(props.storage.m.size).toBe(1)
    act(() => { api.markEdited() })
    await act(async () => { vi.advanceTimersByTime(AUTOSAVE_MS) })
    expect(saveDraft).toHaveBeenCalledTimes(1)
  })
})

describe('useVersions (server history with device fallback)', () => {
  let v: any
  const H = (p: any) => { v = useVersions(p); return null }
  const row = (id: string, at: string) => ({ id, label: 'saved', title: 'T', at })
  beforeEach(() => { document.body.innerHTML = '' })

  it('shows the server list, loads page data on demand and records to both', async () => {
    const local = localVersionStore('u', 'p', memStore())
    const remote = { list: vi.fn().mockResolvedValue([row('a', '2026-01-02T00:00:00Z'), row('b', '2026-01-01T00:00:00Z')]), add: vi.fn().mockResolvedValue({}), get: vi.fn().mockResolvedValue({ puck: puck('srv'), title: 'T' }) }
    mount(<H local={local} remote={remote} />); await flush()
    expect(v.source).toBe('server'); expect(v.versions.map((x: any) => x.id)).toEqual(['a', 'b'])
    expect((await v.resolve(v.versions[0])).puck.content[0].props.text).toBe('srv')
    expect(remote.get).toHaveBeenCalledWith('a')
    act(() => { v.record({ puck: puck('n'), title: 'N', label: 'saved' }) }); await flush()
    expect(remote.add).toHaveBeenCalledTimes(1); expect(local.load().length).toBe(1)
  })
  it('remove() calls the delete route for a server version, refreshes, and drops a device-only one locally', async () => {
    const local = localVersionStore('u', 'p', memStore()); local.save(addVersion([], { puck: puck('mine'), title: 'Mine', now: 5 }))
    const list = vi.fn().mockResolvedValueOnce([row('a', '2026-01-02T00:00:00Z'), row('b', '2026-01-01T00:00:00Z')]).mockResolvedValue([row('b', '2026-01-01T00:00:00Z')])
    const remote = { list, add: vi.fn(), get: vi.fn(), remove: vi.fn().mockResolvedValue({ ok: true }) }
    mount(<H local={local} remote={remote} />); await flush()
    let ok = false
    await act(async () => { ok = await v.remove(v.versions[0]) })
    expect(ok).toBe(true); expect(remote.remove).toHaveBeenCalledWith('a'); expect(v.versions.map((x: any) => x.id)).toEqual(['b'])
    // a failing delete reports false instead of throwing
    remote.remove.mockRejectedValueOnce(new Error('boom'))
    await act(async () => { ok = await v.remove(v.versions[0]) })
    expect(ok).toBe(false)
    // device only (no server)
    mount(<H local={local} remote={{ ...remote, list: vi.fn().mockRejectedValue(err(404)) }} />); await flush()
    expect(v.versions.length).toBe(1)
    await act(async () => { ok = await v.remove(v.versions[0]) })
    expect(ok).toBe(true); expect(v.versions.length).toBe(0); expect(local.load().length).toBe(0)
  })
  it.each([404, 503, 401])('falls back silently to the device list when the server says %i', async (status) => {
    const local = localVersionStore('u', 'p', memStore()); local.save(addVersion([], { puck: puck('mine'), title: 'Mine', now: 5 }))
    const remote = { list: vi.fn().mockRejectedValue(err(status)), add: vi.fn(), get: vi.fn() }
    mount(<H local={local} remote={remote} />); await flush()
    expect(v.source).toBe('device'); expect(v.versions.length).toBe(1)
    act(() => { v.record({ puck: puck('two'), title: 'Two', label: 'saved' }) }); await flush()
    expect(v.versions.length).toBe(2); expect(remote.add).not.toHaveBeenCalled()
    expect((await v.resolve(v.versions[0])).puck).toBeTruthy()
  })
  it('stays on the device list when signed out (enabled=false) and when offline', async () => {
    const local = localVersionStore('u', 'p', memStore())
    const remote = { list: vi.fn().mockResolvedValue([]), add: vi.fn(), get: vi.fn() }
    mount(<H local={local} remote={remote} enabled={false} />); await flush()
    expect(remote.list).not.toHaveBeenCalled()
    mount(<H local={local} remote={{ ...remote, list: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) }} />); await flush()
    expect(v.source).toBe('device')
  })
})
