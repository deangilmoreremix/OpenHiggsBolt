'use client'
// TEMPORARY e2e harness (not committed to app/): mounts the saved-section/template panel and the "My templates" list
// with a fixed owner, so the real components run in a real browser without a signed-in session.
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'
import { createLibraryStore } from '@/src/lib/landingPages/enhance/library.js'
import LibraryPanel from '@/src/apps/video-pages/LibraryPanel'
import MyTemplates from '@/src/apps/video-pages/MyTemplates'
const Dummy = dynamic(async () => ({ default: () => null }), { ssr: false })
export default function HarnessLibrary() {
  const data = useRef<any>(JSON.parse(JSON.stringify((TEMPLATES as any[])[0].puckData)))
  const [count, setCount] = useState(data.current.content.length)
  const [tick, setTick] = useState(0)
  const [accent, setAccent] = useState('')
  // read the owner and the stored templates after mount, so the server HTML and the first client render match
  const [owner, setOwner] = useState('')
  const [mine, setMine] = useState<any[]>([])
  useEffect(() => { setOwner(new URLSearchParams(window.location.search).get('owner') || 'owner_a') }, [])
  useEffect(() => { if (owner) setMine(createLibraryStore(window.localStorage, owner).read().templates) }, [owner, tick, count])
  if (!owner) return null
  return (
    <div style={{ minHeight: '100vh', background: '#050505', color: '#fff', padding: 16 }}>
      <p data-section-count>{count}</p>
      <p data-accent>{accent}</p>
      <button type="button" onClick={() => setTick((t) => t + 1)}>refresh templates</button>
      <LibraryPanel ownerId={owner} getData={() => data.current} getConfig={() => ({ template: 'clean', puck: data.current, publish: { slug: 'private-slug' }, video_url: 'https://v.test/a.mp4', contacts: [{ email: 'a@b.co' }] })} applyData={(d: any) => { data.current = d; setCount(d.content.length); setAccent(String(d.root?.props?.accent || '')) }} brandKit={{ colors: ['#b91c1c'], fonts: [], logoUrl: 'https://cdn.test/logo.png', tone: 'friendly' }} onBrandKit={(k: any) => { (window as any).__kit = k }} />
      <h2 data-tick={tick}>Templates in the picker</h2>
      <MyTemplates templates={mine} onChoose={(t: any) => { (window as any).__chosen = t.id }} />
      <Dummy />
    </div>
  )
}
