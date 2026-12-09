'use client'
// TEMPORARY e2e harness (not committed to app/): mounts the REAL PublishPanel, QualityPanel and useAutosave hook with a
// fixed owner and an https origin, so signed-in-only and https-only features run in a real browser.
//   ?mode=panel     PublishPanel with state shown as JSON (origin from ?origin=, default https://smartvid.app)
//   ?mode=quality   QualityPanel on window.__puck / window.__page (set with addInitScript)
//   ?mode=autosave  useAutosave for ?owner= with the same recovery banner PageEditor shows
import { useEffect, useMemo, useRef, useState } from 'react'
import PublishPanel from '@/src/apps/video-pages/PublishPanel'
import QualityPanel from '@/src/apps/video-pages/QualityPanel'
import { useAutosave } from '@/src/apps/video-pages/useAutosave'

const SERVER_PUCK = { content: [{ type: 'Note', props: { id: 'n1', text: 'server version' } }], root: { props: {} } }
const mk = (text: string) => ({ content: [{ type: 'Note', props: { id: 'n1', text } }], root: { props: {} } })

function PanelMode({ origin }: { origin: string }) {
  const [publish, setPublish] = useState<any>({})
  const page = { id: 'pubQrPage01', title: 'Pub QR page', published: true, config: { subhead: 'A subhead for the page' } }
  useEffect(() => { (window as any).__publish = publish }, [publish])
  return (
    <div style={{ maxWidth: 560, padding: 16 }}>
      <PublishPanel page={{ ...page, config: { ...page.config, publish } }} publish={publish} onChange={setPublish} origin={origin} />
      <pre data-state style={{ fontSize: 10, whiteSpace: 'pre-wrap' }}>{JSON.stringify(publish)}</pre>
    </div>
  )
}

function QualityMode() {
  const w = window as any
  const getData = useRef(() => w.__puck)
  return <div style={{ maxWidth: 560, padding: 16 }}><QualityPanel getData={() => getData.current()} page={w.__page || {}} templateId="" imports={[]} /></div>
}

function AutosaveMode({ owner }: { owner: string }) {
  const [text, setText] = useState('server version')
  const data = useRef<any>(mk(text))
  const as = useAutosave({ userId: owner, pageId: 'pubDraft001', getData: () => data.current, getTitle: () => 'Title', baseUpdatedAt: '2026-01-01T00:00:00Z', serverUpdatedAt: '2026-01-01T00:00:00Z', serverPuck: SERVER_PUCK })
  const set = (v: string) => { setText(v); data.current = mk(v); as.markEdited() }
  return (
    <div style={{ maxWidth: 560, padding: 16 }}>
      <textarea aria-label="Page text" value={text} onChange={(e) => set(e.target.value)} rows={3} style={{ width: '100%', color: '#000' }} />
      {as.recovery ? (
        <div role="status" data-recovery>
          <span>We found unsaved changes from {as.recovery.serverIsNewer ? 'an older session (the saved page is newer)' : 'your last session'}.</span>
          <button type="button" onClick={() => { const r = as.restore(); if (r?.puck) { data.current = r.puck; setText(r.puck.content[0].props.text) } }}>Restore them</button>
          <button type="button" onClick={() => as.discard()}>Discard</button>
        </div>
      ) : null}
      <div data-status aria-live="polite">{as.statusText}</div>
      <button type="button" onClick={() => { as.markSaved() }}>Simulate real Save</button>
    </div>
  )
}

export default function HarnessPublish() {
  const [q, setQ] = useState<URLSearchParams | null>(null)
  useEffect(() => { setQ(new URLSearchParams(window.location.search)) }, [])
  const body = useMemo(() => {
    if (!q) return null
    const mode = q.get('mode') || 'panel'
    if (mode === 'quality') return <QualityMode />
    if (mode === 'autosave') return <AutosaveMode owner={q.get('owner') || 'owner_a'} />
    return <PanelMode origin={q.get('origin') || 'https://smartvid.app'} />
  }, [q])
  if (!body) return null
  return <div style={{ minHeight: '100vh', background: '#050505', color: '#fff' }}>{body}</div>
}
