/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
/**
 * VP-023 Automatic Logo Import and VP-024 Logo Variations: the owner's panel.
 *   - the approved logo pictures found on the website, each classified (primary, light on dark, dark on light, icon, wordmark) with the reasons
 *   - side-by-side previews on a light, a dark and the brand-colour background, with a contrast check
 *   - one logo per slot (header, hero, footer, browser tab icon, share image), with an automatic suggestion and why
 *   - "Check logos" (measures them in this browser; one the website does not allow us to read is reported as unreadable, never guessed)
 *   - "Keep a copy" (explicit; stores the logo in the owner's media library so the page does not link to the other website)
 *   - upload your own logo, and an optional, previewed, undoable "one-colour version" made from the owner's logo
 *   - apply to the page (editor only), with undo; a logo the owner put in by hand is kept unless confirmed
 * The profile is updated through `onProfile`; nothing is published here. Only approved, rights-cleared logos are offered for a slot.
 */
import { useMemo, useRef, useState } from 'react'
import { ScanSearch, Undo2, Upload } from 'lucide-react'
import { measureAssets } from '@/src/lib/landingPages/enhance/assetIntel.js'
import { approvedView } from '@/src/lib/landingPages/enhance/approvedView.js'
import * as logos from '@/src/lib/landingPages/enhance/logos.js'
import { ui } from './ui'

const L = logos as any
const SLOTS: string[] = L.LOGO_SLOTS
const MEASURE_WHY: Record<string, string> = {
  cors: 'its website does not allow other sites to read it',
  blocked: 'it is not at a secure (https) address',
  unsupported: 'this browser cannot read this kind of picture',
  error: 'it could not be loaded',
}
const ONE_COLOURS = [{ id: 'white', hex: '#ffffff', label: 'White' }, { id: 'dark', hex: '#0f172a', label: 'Dark' }]
const SAFE_ID = /[^A-Za-z0-9_.:-]/g

type Doc = { puck: any; publish?: any }

export default function LogoVariants({ profile, onProfile, getDoc, setDoc, defaultOpen = false }: {
  profile: any
  onProfile: (next: any) => void
  /** Only in the editor: the open page, so the chosen logos can be applied to it. */
  getDoc?: () => Doc
  setDoc?: (doc: Doc) => void
  defaultOpen?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [unreadable, setUnreadable] = useState<Record<string, string>>({})
  const [copying, setCopying] = useState('')
  const [made, setMade] = useState<{ from: string; dataUrl: string; blob: Blob; colour: string; width: number; height: number } | null>(null)
  const [applied, setApplied] = useState<any[]>([])
  const [log, setLog] = useState<any[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const all: any[] = useMemo(() => L.logoCandidates(profile || {}), [profile])
  const cands: any[] = useMemo(() => L.logoCandidates(profile || {}, { approvedOnly: true }), [profile])
  const waiting = all.length - cands.length
  const brandColour: string = (profile?.brand?.colors || []).find((c: string) => /^#[0-9a-f]{6}$/i.test(c)) || ''
  const backgrounds = useMemo(() => L.previewBackgrounds(brandColour), [brandColour])
  const owner = useMemo(() => L.sanitizeLogoSlots(profile?.brand?.logoSlots), [profile])
  const suggestions = useMemo(() => L.suggestSlots(cands, { brandColour }), [cands, brandColour])
  const nameOf = (id: string) => { const a = all.find((x) => x.id === id); return a ? `${L.LOGO_ROLE_LABEL[L.classifyLogo(a).role]} (${L.LOGO_SOURCE_LABEL[L.sourceOf(a)] || 'website'}${a.width ? `, ${a.width}×${a.height}` : ''})` : id }

  const patchAsset = (id: string, patch: any) => onProfile({ ...profile, assets: (profile.assets || []).map((a: any) => (a.id === id ? { ...a, ...patch } : a)) })
  const setSlots = (slots: Record<string, string>, extra: any = {}) => {
    const clean = L.sanitizeLogoSlots(slots)
    const brand = { ...(profile.brand || {}), logoSlots: clean, ...extra }
    if (!Object.keys(clean).length) delete brand.logoSlots
    onProfile({ ...profile, brand })
  }
  const assign = (slot: string, id: string) => {
    const next = { ...owner }; if (id) next[slot] = id; else delete next[slot]
    setSlots(next, slot === 'header' && id ? { logoId: id } : {})
  }

  const check = async () => {
    setBusy(true); setMessage('')
    try {
      const res: Record<string, any> = await measureAssets(cands)
      const bad: Record<string, string> = {}
      const assets = (profile.assets || []).map((a: any) => {
        const r = res[a.id]; if (!r) return a
        if (!r.ok) { bad[a.id] = MEASURE_WHY[r.reason] || MEASURE_WHY.error; return a }
        return { ...a, hasTransparency: !!r.hasTransparency, meanLuminance: Math.round(r.meanLuminance * 1000) / 1000, width: a.width || r.width, height: a.height || r.height }
      })
      setUnreadable(bad)
      onProfile({ ...profile, assets })
      const n = Object.keys(bad).length
      setMessage(`${cands.length - n} of ${cands.length} logo${cands.length === 1 ? '' : 's'} checked${n ? `, ${n} could not be read (nothing was guessed)` : ''}.`)
    } finally { setBusy(false) }
  }

  const keepCopy = async (a: any) => {
    setCopying(a.id); setMessage('')
    try {
      const r: any = await L.copyLogoBlob(L.logoUrlOf(a))
      if (!r.ok) {
        setMessage(r.reason === 'unsafe' ? 'That SVG has nothing safe to keep (it only held scripts or links), so no copy was made.' : 'This logo cannot be copied from its website (the website does not allow it). Download the file and use "Upload your own logo" instead.')
        return
      }
      const file = new File([r.blob], `logo-${String(a.id).replace(SAFE_ID, '').slice(0, 30)}.${r.ext}`, { type: r.blob.type || 'image/png' })
      const { saveUploadedFile } = await import('studio/src/lib/assetStore.js')
      const saved: any = await saveUploadedFile(file)
      if (!saved?.url) { setMessage('The copy could not be saved (are you signed in?). The logo is still shown from the website.'); return }
      patchAsset(a.id, { localUrl: saved.url })
      setMessage(`A copy is kept in your media library. The page now uses your copy. ${r.note || ''}`.trim())
    } catch {
      setMessage('This logo cannot be copied from its website. Download the file and use "Upload your own logo" instead.')
    } finally { setCopying('') }
  }

  const upload = async (file: File | undefined) => {
    if (!file) return
    setMessage('')
    try {
      let f = file
      if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
        const safe = L.sanitizeSvg(await file.text())
        if (!safe.ok) { setMessage('That SVG has nothing safe to use (scripts, links and embedded pictures are removed).'); return }
        f = new File([new Blob([safe.svg], { type: 'image/svg+xml' })], file.name, { type: 'image/svg+xml' })
      } else if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) { setMessage('Use a PNG, JPG, WebP or SVG picture.'); return }
      const { saveUploadedFile } = await import('studio/src/lib/assetStore.js')
      const saved: any = await saveUploadedFile(f)
      if (!saved?.url || !/^https:\/\//i.test(saved.url)) { setMessage('The logo could not be saved (are you signed in?).'); return }
      const asset = L.uploadedLogoAsset({ url: saved.url, name: file.name })
      if (!asset) { setMessage('That logo could not be used.'); return }
      onProfile({ ...profile, assets: [...(profile.assets || []).filter((a: any) => a.id !== asset.id), asset] })
      setMessage('Your logo was added. Check it, then give it a place.')
    } catch { setMessage('The logo could not be saved.') }
  }

  const makeOne = async (a: any, hex: string) => {
    setMessage(''); setMade(null)
    const r: any = await L.renderOneColour(L.logoUrlOf(a), hex)
    if (!r.ok) { setMessage(L.ONE_COLOUR_REASON[r.reason] || L.ONE_COLOUR_REASON.error); return }
    setMade({ from: a.id, dataUrl: r.dataUrl, blob: r.blob, colour: r.colour, width: r.width, height: r.height })
  }
  const keepMade = async () => {
    if (!made) return
    const from = all.find((a) => a.id === made.from); if (!from) return
    const { saveUploadedFile } = await import('studio/src/lib/assetStore.js')
    const file = new File([made.blob], `logo-one-colour-${made.colour.slice(1)}.png`, { type: 'image/png' })
    const saved: any = await saveUploadedFile(file)
    if (!saved?.url) { setMessage('The one-colour version could not be saved (are you signed in?).'); return }
    const asset = L.generatedLogoAsset({ from, url: saved.url, colour: made.colour, width: made.width, height: made.height, name: nameFor() })
    if (!asset) return
    onProfile({ ...profile, assets: [...(profile.assets || []).filter((x: any) => x.id !== asset.id), { ...asset, approved: true, rights: from.rights }] })
    setMade(null); setMessage('The one-colour version was added as a new logo, labelled as made from your logo. You can undo it below.')
  }
  const undoMade = (id: string) => {
    const slots = { ...owner }; SLOTS.forEach((s) => { if (slots[s] === id) delete slots[s] })
    const clean = L.sanitizeLogoSlots(slots)
    const brand = { ...(profile.brand || {}), ...(Object.keys(clean).length ? { logoSlots: clean } : {}) }
    if (!Object.keys(clean).length) delete brand.logoSlots
    if (brand.logoId === id) delete brand.logoId
    onProfile({ ...profile, brand, assets: (profile.assets || []).filter((a: any) => a.id !== id) })
    setMessage('The one-colour version was removed.')
  }
  const nameFor = () => String(profile?.business?.name?.value ?? profile?.business?.name ?? 'Logo')

  const view = () => approvedView(profile)
  const apply = (confirmIds: string[] = []) => {
    if (!getDoc || !setDoc) return
    const cur = getDoc()
    const r = L.applyLogos(cur.puck, view(), { confirmIds, brandColour })
    const pub = L.planPublishLogos(view(), cur.publish || {})
    const publish = { ...(cur.publish || {}) }; pub.filter((p: any) => p.state === 'apply').forEach((p: any) => { publish[p.key] = p.url })
    if (r.kept.length && !confirmIds.length) {
      if (window.confirm(`${r.kept.map((k: any) => k.label).join(', ')}: you put a logo here yourself. Replace it with the chosen one?`)) return apply(r.kept.map((k: any) => k.id))
    }
    if (!r.applied.length && !pub.some((p: any) => p.state === 'apply')) { setMessage(r.kept.length ? 'Your own logo was left as it is.' : 'Nothing to apply: the page is already up to date, or no logo is chosen for its slots.'); return }
    setLog((l) => [...l, { puck: cur.puck, publish: cur.publish || {} }]); setApplied(r.applied)
    setDoc({ puck: r.data, publish })
    setMessage(`${r.applied.length ? r.applied.map((x: any) => x.label).join(', ') : 'Tab icon and share image'} filled in.`)
  }
  const undoApply = () => {
    const last = log[log.length - 1]; if (!last || !setDoc) return
    setDoc({ puck: last.puck, publish: last.publish }); setLog((l) => l.slice(0, -1)); setApplied([]); setMessage('Undone.')
  }

  if (!profile) return null
  const hasAny = all.length > 0
  return (
    <details data-logo-variants open={defaultOpen || undefined} className={`${ui.panel} text-xs min-w-0`}>
      <summary className="cursor-pointer font-bold text-white">Logo and logo versions</summary>
      <div className="grid gap-3 mt-3">
        <p className="text-white/50">Only logos you approved, and have the right to use, can go on the page. The logo is shown as a picture (never inline code); without one, the business name shows as text.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" data-logo-check className={ui.ghost} disabled={busy || !cands.length} onClick={() => void check()}><ScanSearch size={12} aria-hidden /> {busy ? 'Checking…' : 'Check logos'}</button>
          <button type="button" data-logo-upload className={ui.ghost} onClick={() => fileRef.current?.click()}><Upload size={12} aria-hidden /> Upload your own logo</button>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" aria-label="Upload your own logo" className="sr-only" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {message ? <p role="status" data-logo-message className="text-white/70">{message}</p> : null}
        {!hasAny ? <p data-logo-empty className="text-white/50">No logo was found on the website. The page shows the business name as text. You can upload your own logo.</p> : null}
        {hasAny && !cands.length ? <p data-logo-none-approved className="text-amber-200">{waiting} logo{waiting === 1 ? '' : 's'} found but not approved yet. Approve the logo in the pictures list (and confirm you may use it) to use it here.</p> : null}
        {cands.length && waiting ? <p className="text-white/40">{waiting} more logo{waiting === 1 ? '' : 's'} wait{waiting === 1 ? 's' : ''} for your approval and cannot be used yet.</p> : null}

        <ul className="grid gap-3">
          {cands.map((a) => {
            const c = L.classifyLogo(a)
            const checks = L.previewChecks(a, backgrounds)
            const src = L.sourceOf(a)
            const url = L.logoUrlOf(a)
            const hot = !a.localUrl && !a.generated && src !== 'upload'
            const canOne = a.hasTransparency === true
            return (
              <li key={a.id} data-logo-candidate={a.id} className={`${ui.card} grid gap-2 min-w-0`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-white">{L.LOGO_ROLE_LABEL[c.role]}</span>
                  <span className={ui.chipMuted}>{L.LOGO_SOURCE_LABEL[src] || 'website'}</span>
                  {a.generated ? <span data-logo-generated className={ui.chip}>Made from your logo (one colour)</span> : null}
                  {a.width ? <span className="text-white/40">{a.width}×{a.height}{c.aspect ? ` · shape ${c.aspect}` : ''}</span> : null}
                </div>
                <p data-logo-why className="text-white/50">{c.by === 'owner' ? 'You chose this. ' : c.by === 'measured' ? 'Measured here: ' : c.by === 'name' ? 'From its name: ' : c.by === 'hint' ? 'From the scan: ' : 'A guess: '}{c.reasons.join('; ')}</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {checks.map((k: any) => (
                    <div key={k.id} data-logo-preview={k.id} className="grid gap-1">
                      <div className="flex h-16 items-center justify-center overflow-hidden rounded-lg border border-white/10" style={{ background: k.hex }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`${nameFor()} logo on ${k.label.toLowerCase()}`} loading="lazy" style={{ maxHeight: 48, maxWidth: '90%', width: 'auto', height: 'auto', objectFit: 'contain' }} onError={(e) => { e.currentTarget.style.display = 'none' }} />
                      </div>
                      <span className="text-[10px] text-white/50">{k.label}</span>
                      <span data-logo-contrast={k.id} className={`text-[10px] ${k.ok === false ? 'text-amber-300' : k.ok ? 'text-emerald-300' : 'text-white/40'}`}>{k.ratio != null ? `${k.ratio}:1. ` : ''}{k.note}</span>
                    </div>
                  ))}
                </div>
                {unreadable[a.id] ? <p data-logo-unreadable className="text-amber-300">Could not be checked: {unreadable[a.id]}. Its colours and see-through background are not known, so nothing was guessed.</p> : null}
                {c.warnings.map((w: string) => <p key={w} className="text-amber-300">{w}</p>)}
                {hot ? <p data-logo-hotlink className="text-amber-200">This logo is shown from the website it came from. If that website moves or removes it, your page loses it. Use &quot;Keep a copy&quot; to store it in your media library.</p> : null}
                <div className="flex flex-wrap items-end gap-2">
                  <label className="grid gap-1 text-[10px] text-white/40 min-w-0 max-w-full">What is this logo?
                    <select data-logo-role className={`${ui.input} min-w-0 max-w-full`} value={a.logoRole || ''} onChange={(e) => patchAsset(a.id, { logoRole: e.target.value || undefined })}>
                      <option value="">Automatic ({L.LOGO_ROLE_LABEL[c.role]})</option>
                      {L.LOGO_ROLES.map((r: string) => <option key={r} value={r}>{L.LOGO_ROLE_LABEL[r]}</option>)}
                    </select>
                  </label>
                  {hot ? <button type="button" data-logo-keep className={ui.ghost} disabled={copying === a.id} onClick={() => void keepCopy(a)}>{copying === a.id ? 'Keeping…' : 'Keep a copy'}</button> : <span className="text-emerald-300 text-[11px]">{a.localUrl ? 'A copy is in your media library.' : 'Stored with you.'}</span>}
                  {a.generated ? <button type="button" data-logo-undo-made className={ui.ghost} onClick={() => undoMade(a.id)}><Undo2 size={12} /> Remove this version</button> : null}
                  {!a.generated ? ONE_COLOURS.map((o) => (
                    <button key={o.id} type="button" data-logo-onecolour={o.id} className={ui.ghost} disabled={!canOne} title={canOne ? '' : 'Needs a logo with a see-through background; run Check logos first'} onClick={() => void makeOne(a, o.hex)}>{o.label} one-colour version</button>
                  )) : null}
                </div>
                {made && made.from === a.id ? (
                  <div data-logo-made className="grid gap-2 rounded-lg border border-white/10 p-2">
                    <p className="text-white/70">Preview of a one-colour version made from your logo (every visible part becomes {made.colour}). Nothing is saved until you keep it.</p>
                    <div className="flex flex-wrap gap-2">
                      {['#ffffff', '#0f172a', ...(brandColour ? [brandColour] : [])].map((bg) => (
                        <span key={bg} className="flex h-14 w-32 items-center justify-center rounded-lg border border-white/10" style={{ background: bg }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={made.dataUrl} alt={`One-colour version on ${bg}`} style={{ maxHeight: 40, maxWidth: '90%', width: 'auto', height: 'auto' }} />
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button type="button" data-logo-made-keep className={ui.ghost} onClick={() => void keepMade()}>Keep this version</button>
                      <button type="button" data-logo-made-discard className={ui.ghost} onClick={() => setMade(null)}>Discard</button>
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>

        {cands.length ? (
          <fieldset data-logo-slots className={`${ui.panel} grid gap-2 min-w-0`}>
            <legend className="px-1 text-xs font-bold text-white">Where each logo goes</legend>
            {SLOTS.map((slot) => {
              const sug = suggestions[slot]
              const chosen = owner[slot] || ''
              return (
                <div key={slot} data-logo-slot={slot} className="grid gap-1 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center min-w-0">
                  <label htmlFor={`logo-slot-${slot}`} className="font-bold text-white">{L.LOGO_SLOT_LABEL[slot]}</label>
                  <div className="grid gap-1 min-w-0">
                    <select id={`logo-slot-${slot}`} data-logo-slot-select={slot} className={`${ui.input} min-w-0 max-w-full`} value={chosen} onChange={(e) => assign(slot, e.target.value)}>
                      <option value="">{slot === 'header' || slot === 'footer' ? 'Automatic suggestion' : 'None'}</option>
                      {cands.map((a) => <option key={a.id} value={a.id}>{nameOf(a.id)}</option>)}
                    </select>
                    <span data-logo-slot-reason={slot} className="text-[10px] text-white/50">
                      {chosen ? `You assigned: ${nameOf(chosen)}.` : sug?.assetId ? `Suggested: ${nameOf(sug.assetId)}. ${sug.reason}` : sug?.reason || ''}
                      {!chosen && sug?.assetId && (slot === 'hero' || slot === 'favicon' || slot === 'share') ? ' It is only used if you assign it.' : ''}
                    </span>
                    {!chosen && sug?.assetId ? <button type="button" data-logo-use-suggestion={slot} className={`${ui.ghost} justify-self-start`} onClick={() => assign(slot, sug.assetId)}>Use the suggestion</button> : null}
                  </div>
                </div>
              )
            })}
          </fieldset>
        ) : null}

        {getDoc && setDoc && cands.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-logo-apply className={ui.ghost} onClick={() => apply()}>Apply logos to the page</button>
            {log.length ? <button type="button" data-logo-apply-undo className={ui.ghost} onClick={undoApply}><Undo2 size={12} /> Undo</button> : null}
            {applied.length ? <span data-logo-applied className="text-white/60">{applied.map((x) => x.label).join(', ')}</span> : null}
          </div>
        ) : null}
      </div>
    </details>
  )
}
