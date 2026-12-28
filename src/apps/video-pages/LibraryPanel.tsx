/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { BookmarkPlus, LayoutTemplate, Plus, Trash2 } from 'lucide-react'
import { puckConfig } from '@/src/lib/landingPages/puck/config.jsx'
import { createLibraryStore, importSection, listPageSections, makeSavedSection, makeSavedTemplate, missingTypes, LIBRARY_LIMITS, TEMPLATE_LEAVES_OUT } from '@/src/lib/landingPages/enhance/library.js'
import { createKitStore, makeSavedKit, kitForPage, applySavedKit } from '@/src/lib/landingPages/enhance/brandKits.js'
import { ui } from './ui'
import { syncNote, useLibrarySync } from './useLibrarySync'

const KNOWN_TYPES = Object.keys((puckConfig as any).components || {})
const labelFor = (t: string) => (puckConfig as any).components?.[t]?.label || t
const LEFT_OUT_TEXT: Record<string, string> = { publish: 'link name and publish settings', imports: 'website details', experiments: 'A/B tests', video_url: 'the video', poster_url: 'the video', contacts: 'personal links', leads: 'leads' }

export type LibraryStore = ReturnType<typeof createLibraryStore>

/** The owner's private store in this browser. Without a signed-in owner nothing is kept. */
export function useLibraryStore(ownerId: string): LibraryStore | null {
  return useMemo(() => (ownerId && typeof window !== 'undefined' ? createLibraryStore(window.localStorage, ownerId) : null), [ownerId])
}

type Props = { ownerId: string; getData: () => any; getConfig: () => any; applyData: (next: any) => void; brandKit?: any; onBrandKit?: (kit: any) => void }

/** Saved sections (reuse one block on another page) and templates (reuse a whole design). Both stay in this browser, private to the signed-in owner. */
export default function LibraryPanel({ ownerId, getData, getConfig, applyData, brandKit, onBrandKit }: Props) {
  const store = useLibraryStore(ownerId)
  const kitStore = useMemo(() => (ownerId && typeof window !== 'undefined' ? createKitStore(window.localStorage, ownerId) : null), [ownerId])
  const [kits, setKits] = useState<any[]>([])
  const [kitName, setKitName] = useState('')
  const [lib, setLib] = useState<any>({ sections: [], templates: [] })
  const [pageSections, setPageSections] = useState<any[]>([])
  const [pick, setPick] = useState('0')
  const [secName, setSecName] = useState('')
  const [tplName, setTplName] = useState('')
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const account = useLibrarySync(ownerId)   // the same lists on the account, so they follow the owner to another device

  const refresh = useCallback(() => { if (store) setLib(store.read()); if (kitStore) setKits(kitStore.read()); setPageSections(listPageSections(getData(), labelFor)) }, [store, kitStore, getData])
  useEffect(() => { refresh() }, [refresh, account.version])

  if (!store) return <div className={`${ui.panel} text-xs text-white/50`}>Sign in to keep your own sections and templates.</div>

  const saveSection = () => {
    const r = makeSavedSection({ data: getData(), index: Number(pick), name: secName })
    if (!r.ok) { setNote({ kind: 'error', text: r.error }); return }
    const w = store.saveSection(r.section)
    if (!w.ok) { setNote({ kind: 'error', text: w.error }); return }
    setLib(w.library); setSecName('')
    account.push('section', w.library.sections.find((x: any) => x.name.toLowerCase() === r.section.name.toLowerCase()))
    setNote({ kind: 'ok', text: `${w.replaced ? 'Updated' : 'Saved'} “${r.section.name}”.${r.section.removed ? ` ${r.section.removed} private setting${r.section.removed === 1 ? '' : 's'} left out.` : ''}` })
  }
  const addSection = (s: any) => {
    const r = importSection(getData(), s, { knownTypes: KNOWN_TYPES })
    if (!r.ok) { setNote({ kind: 'error', text: r.error }); return }
    applyData(r.data); setNote({ kind: 'ok', text: `Added “${s.name}” at the end of the page. Drag it where you want it in the Outline.` })
    setPageSections(listPageSections(r.data, labelFor))
  }
  const saveTemplate = () => {
    const r = makeSavedTemplate({ config: getConfig(), name: tplName })
    if (!r.ok) { setNote({ kind: 'error', text: r.error }); return }
    const w = store.saveTemplate(r.template)
    if (!w.ok) { setNote({ kind: 'error', text: w.error }); return }
    setLib(w.library); setTplName('')
    account.push('template', w.library.templates.find((x: any) => x.name.toLowerCase() === r.template.name.toLowerCase()))
    setNote({ kind: 'ok', text: `${w.replaced ? 'Updated' : 'Saved'} template “${r.template.name}”. Find it under “My templates” when you create a page.` })
  }
  const saveKit = () => {
    if (!kitStore) return
    const r = makeSavedKit({ kit: brandKit, name: kitName })
    if (!r.ok) { setNote({ kind: 'error', text: r.error }); return }
    const w = kitStore.save(r.kit)
    if (!w.ok) { setNote({ kind: 'error', text: w.error }); return }
    setKits(w.kits); setKitName('')
    account.push('brand_kit', w.kits.find((x: any) => x.name.toLowerCase() === r.kit.name.toLowerCase()))
    setNote({ kind: 'ok', text: `${w.replaced ? 'Updated' : 'Saved'} brand kit “${r.kit.name}”. Use it on any of your pages.` })
  }
  const applyKit = (k: any) => {
    const data = getData()
    applyData({ ...data, root: { ...(data?.root || {}), props: applySavedKit(data?.root?.props, k) } })
    onBrandKit?.(kitForPage(k))
    setNote({ kind: 'ok', text: `Applied “${k.name}”: its colour and fonts are on this page. Save the page to keep them.` })
  }
  const delKit = (id: string) => {
    const r = kitStore?.remove(id)
    if (r?.ok) { setKits(r.kits); setNote(null); account.remove('brand_kit', id) } else if (r) setNote({ kind: 'error', text: r.error })
  }
  const del = (kind: 'section' | 'template', id: string) => {
    const r = kind === 'section' ? store.removeSection(id) : store.removeTemplate(id)
    if (r.ok) { setLib(r.library); setNote(null); account.remove(kind, id) } else setNote({ kind: 'error', text: r.error })
  }

  return (
    <div className="grid gap-5" data-library-panel>
      <p data-library-sync={account.state} className="text-[11px] text-white/40">{syncNote(account.state)}</p>
      {note ? <div role={note.kind === 'error' ? 'alert' : 'status'} className={note.kind === 'error' ? ui.error : ui.ok}>{note.text}</div> : null}

      <section aria-labelledby="lib-sec">
        <h3 id="lib-sec" className={ui.label}>Saved sections</h3>
        <p className="text-xs text-white/50 mt-1 mb-2">Keep a section you like and add it to any page. Only you can see these. They stay in this browser and, when you are signed in, are also saved to your account.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[11px] text-white/50">Section on this page
            <select className={ui.input} value={pick} onChange={(e) => setPick(e.target.value)} onFocus={refresh} aria-label="Section to save">
              {pageSections.map((s) => <option key={s.index} value={s.index}>{s.index + 1}. {s.label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-[11px] text-white/50">Name
            <input className={ui.input} value={secName} maxLength={LIBRARY_LIMITS.name} placeholder="e.g. Pricing band" aria-label="Section name" onChange={(e) => setSecName(e.target.value)} />
          </label>
          <button type="button" className={ui.ghost} disabled={!pageSections.length} onClick={saveSection}><BookmarkPlus size={14} /> Save section</button>
        </div>
        {lib.sections.length ? (
          <ul className="mt-3 grid gap-2">
            {lib.sections.map((s: any) => {
              const missing = missingTypes(s, KNOWN_TYPES)
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
                  <span className="font-bold text-white">{s.name}</span>
                  <span className="text-white/40">{labelFor(s.type)} · version {s.version}</span>
                  {missing.length ? <span className="text-amber-300">Not available in this editor</span> : null}
                  <span className="ml-auto flex items-center gap-2">
                    <button type="button" className={ui.ghost} disabled={!!missing.length} onClick={() => addSection(s)} aria-label={`Add ${s.name} to this page`}><Plus size={14} /> Add to this page</button>
                    <button type="button" className={ui.danger} onClick={() => del('section', s.id)} aria-label={`Delete ${s.name}`}><Trash2 size={14} /></button>
                  </span>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-xs text-white/40 mt-3">Nothing saved yet.</p>}
      </section>

      <section aria-labelledby="lib-tpl">
        <h3 id="lib-tpl" className={ui.label}>My templates</h3>
        <p className="text-xs text-white/50 mt-1 mb-2">Save this whole design to start new pages from it. It does not include {TEMPLATE_LEAVES_OUT.filter((k) => k !== 'leads').map((k) => LEFT_OUT_TEXT[k]).filter((v, i, a) => a.indexOf(v) === i).join(', ')}. Read the text first: words you typed are kept.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[11px] text-white/50">Template name
            <input className={ui.input} value={tplName} maxLength={LIBRARY_LIMITS.name} placeholder="e.g. Spring offer" aria-label="Template name" onChange={(e) => setTplName(e.target.value)} />
          </label>
          <button type="button" className={ui.ghost} onClick={saveTemplate}><LayoutTemplate size={14} /> Save as template</button>
        </div>
        {lib.templates.length ? (
          <ul className="mt-3 grid gap-2">
            {lib.templates.map((t: any) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
                <span className="font-bold text-white">{t.name}</span>
                <span className="text-white/40">version {t.version} · saved {new Date(t.savedAt).toLocaleDateString()}</span>
                <button type="button" className={`${ui.danger} ml-auto`} onClick={() => del('template', t.id)} aria-label={`Delete template ${t.name}`}><Trash2 size={14} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-white/40 mt-3">No templates yet. They appear under “My templates” when you create a page.</p>}
      </section>

      <section aria-labelledby="lib-kit">
        <h3 id="lib-kit" className={ui.label}>My brand kits</h3>
        <p className="text-xs text-white/50 mt-1 mb-2">Keep this page&apos;s colours, fonts, logo and tone as a kit and apply it to another page. Only you can see these. They stay in this browser and, when you are signed in, are also saved to your account.</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-[11px] text-white/50">Kit name
            <input className={ui.input} value={kitName} maxLength={LIBRARY_LIMITS.name} placeholder="e.g. Joe's Pizza brand" aria-label="Brand kit name" onChange={(e) => setKitName(e.target.value)} />
          </label>
          <button type="button" className={ui.ghost} onClick={saveKit}><BookmarkPlus size={14} /> Save brand kit</button>
        </div>
        {kits.length ? (
          <ul className="mt-3 grid gap-2">
            {kits.map((k: any) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
                <span className="flex gap-1" aria-hidden="true">{k.kit.colors.slice(0, 4).map((c: string) => <span key={c} className="inline-block w-3 h-3 rounded-full border border-white/20" style={{ background: c }} />)}</span>
                <span className="font-bold text-white">{k.name}</span>
                <span className="text-white/40">version {k.version}</span>
                <span className="ml-auto flex items-center gap-2">
                  <button type="button" className={ui.ghost} onClick={() => applyKit(k)} aria-label={`Use ${k.name} on this page`}><Plus size={14} /> Use on this page</button>
                  <button type="button" className={ui.danger} onClick={() => delKit(k.id)} aria-label={`Delete brand kit ${k.name}`}><Trash2 size={14} /></button>
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-white/40 mt-3">No brand kits yet.</p>}
      </section>
    </div>
  )
}
