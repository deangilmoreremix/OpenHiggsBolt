'use client'
// TEMPORARY e2e harness (not committed to app/): mounts the real autosave hook, the real version-history hook and
// panel and the REAL client wrappers (src/lib/landingPages/api.js -> /api/landing-pages/<id>/draft|versions) with a
// fixed owner id, wired the way PageEditor wires them. The browser spec answers those routes itself.
// ?owner=owner_a&page=pg1&base=<iso>&server=<iso>
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAutosave } from '@/src/apps/video-pages/useAutosave'
import { useVersions } from '@/src/apps/video-pages/useVersions'
import VersionHistory, { localVersionStore } from '@/src/apps/video-pages/VersionHistory'
import { remoteDrafts, remoteVersions } from '@/src/apps/video-pages/draftSync'

const mk = (text: string) => ({ content: [{ type: 'TextBlock', props: { id: 'tb1', title: text, text: '' } }], root: { props: {} }, zones: {} })
const titleOf = (d: any) => String(d?.content?.[0]?.props?.title ?? '')

function Inner({ owner, pageId, base, server }: { owner: string; pageId: string; base: string; server: string }) {
  const livePuck = useRef<any>(mk('Original headline'))
  const [live, setLive] = useState('Original headline')
  const [text, setText] = useState('Original headline')
  const [note, setNote] = useState('')
  const data = useRef<any>(mk('Original headline'))
  const autosave = useAutosave({ userId: owner, pageId, getData: () => data.current, getTitle: () => 'Harness page', baseUpdatedAt: base, serverUpdatedAt: server, serverPuck: livePuck.current, ...remoteDrafts(pageId) })
  const local = useMemo(() => localVersionStore(owner, pageId), [owner, pageId])
  const remote = useMemo(() => remoteVersions(pageId), [pageId])
  const history = useVersions({ local, remote, enabled: true })
  const apply = (puck: any) => { data.current = puck; setText(titleOf(puck)); autosave.markEdited() }
  const save = (label: string) => {
    livePuck.current = data.current; setLive(titleOf(data.current)); autosave.markSaved()
    history.record({ puck: data.current, title: 'Harness page', label })
  }
  return (
    <div style={{ padding: 16, background: '#050505', color: '#fff', minHeight: '100vh' }}>
      <h1 style={{ fontSize: 18 }}>Server drafts and version history harness</h1>
      <p>Live page says: <b data-live>{live}</b></p>
      {autosave.recovery ? (
        <div role="alert" data-recovery>
          <span>We found unsaved changes from {autosave.recovery.serverIsNewer ? 'an older session (the saved page is newer)' : 'your last session'}.</span>
          <button type="button" onClick={() => { const r = autosave.restore(); if (r?.puck) apply(r.puck) }}>Restore them</button>
          <button type="button" onClick={() => autosave.discard()}>Discard</button>
        </div>
      ) : null}
      <div data-autosave-status aria-live="polite">{autosave.statusText}</div>
      <div data-history-source>{history.source}</div>
      <label>Draft headline <input aria-label="Draft headline" value={text} style={{ color: '#000' }} onChange={(e) => { setText(e.target.value); data.current = mk(e.target.value); autosave.markEdited() }} /></label>
      <button type="button" onClick={() => save('saved')}>Save</button>
      <button type="button" onClick={() => save('published')}>Publish</button>
      <div data-note>{note}</div>
      <VersionHistory versions={history.versions} onRestore={(v: any) => { history.resolve(v).then((r) => apply(r.puck)).catch(() => setNote('Could not load that version. Try again.')) }} />
    </div>
  )
}

export default function HarnessDrafts() {
  const [q, setQ] = useState<any>(null)
  useEffect(() => { const s = new URLSearchParams(window.location.search); setQ({ owner: s.get('owner') || 'owner_a', pageId: s.get('page') || 'pg1', base: s.get('base') || '2026-01-01T00:00:00.000Z', server: s.get('server') || s.get('base') || '2026-01-01T00:00:00.000Z' }) }, [])
  if (!q) return null
  return <Inner {...q} />
}
