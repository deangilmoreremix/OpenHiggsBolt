/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import React, { useEffect, useMemo, useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { sanitizePublish, validateSlug, slugify, zonedToUtc, buildMetadata, publicPath, slugPath, claimedSlug, qrSvgFor, embedHtml, scheduleState, VISIBILITY, NEEDS_HTTPS_NOTE, SLUG_UNSAVED_NOTE, endBeforeStart } from '@/src/lib/landingPages/enhance/publishing.js'
import { brandColors, qrInk, recolorQr, shareCardSvg } from '@/src/lib/landingPages/enhance/shareAssets.js'
import { ui } from './ui'
import VpTip from './VpTip'

/** What the server refused on the last save or publish, shown next to the field it is about. Cleared as soon as the owner edits that field. */
export type PublishServerErrors = { slug?: string; schedule?: string; expiredUrl?: string }
type Props = {
  page: any; publish: any; onChange: (next: any) => void; origin: string
  serverErrors?: PublishServerErrors
  onClearError?: (field: keyof PublishServerErrors) => void
  /** The page has changes that are not saved yet (a typed link name is only claimed on save). */
  dirty?: boolean
}

const ZONES = ['UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney']
const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' } }
const VIS_LABEL: Record<string, string> = { public: 'Public: anyone, and search engines', unlisted: 'Unlisted: anyone with the link, hidden from search', private: 'Private: only you' }
const CHIP: Record<string, string> = { live: 'Live', scheduled: 'Scheduled', expired: 'Expired' }

/** UTC ISO -> "YYYY-MM-DDTHH:mm" wall clock in `zone`, for datetime-local inputs. */
function utcToLocal(iso: string, zone: string) {
  const t = Date.parse(iso || ''); if (!Number.isFinite(t)) return ''
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]))
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
  } catch { return '' }
}

/** Text field that keeps exactly what the owner types (spaces included) and hands the stored (trimmed) value to the parent; the stored value only replaces the draft when it changes from outside. */
function DraftText({ id, value, maxLength, rows, onCommit }: { id: string; value: string; maxLength: number; rows?: number; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft((d) => (d.replace(/\s+/g, ' ').trim() === value ? d : value)) }, [value])
  const change = (v: string) => { setDraft(v); onCommit(v) }
  return rows
    ? <textarea id={id} className={ui.input} rows={rows} value={draft} maxLength={maxLength} onChange={(e) => change(e.target.value)} onBlur={() => setDraft(value)} />
    : <input id={id} className={ui.input} value={draft} maxLength={maxLength} onChange={(e) => change(e.target.value)} onBlur={() => setDraft(value)} />
}

export default function PublishPanel({ page, publish, onChange, origin, serverErrors = {}, onClearError, dirty = false }: Props) {
  const pub = useMemo(() => sanitizePublish(publish), [publish])
  const zone = pub.timeZone || browserZone()
  const [slugDraft, setSlugDraft] = useState(pub.slug)
  const [originDraft, setOriginDraft] = useState('')
  const [qr, setQr] = useState<{ svg?: string; error?: string }>({})
  const [copied, setCopied] = useState(false)
  // Values the owner typed that cannot be stored (end before start, http links): kept visible with a message instead of vanishing.
  const [whenErr, setWhenErr] = useState<{ field: 'publishAt' | 'expiresAt'; msg: string; draft: string } | null>(null)
  const [linkErr, setLinkErr] = useState<{ ogImage?: string; expiredUrl?: string }>({})

  const slugCheck = slugDraft ? validateSlug(slugDraft) : { ok: true as const, slug: '' }
  const update = (patch: any) => {
    if ('timeZone' in patch || 'publishAt' in patch || 'expiresAt' in patch) onClearError?.('schedule')
    onChange({ ...pub, ...patch })
  }

  const commitSlug = (v: string) => {
    setSlugDraft(v)
    onClearError?.('slug')
    const r = validateSlug(v)
    if (r.ok) update({ slug: r.slug }); else if (!v) update({ slug: '' })
  }

  const pageForMeta = useMemo(() => ({ ...page, config: { ...(page?.config || {}), publish: pub } }), [page, pub])
  const meta: any = useMemo(() => buildMetadata(pageForMeta, { origin }), [pageForMeta, origin])
  const path = publicPath(pageForMeta)
  const savedSlugPath = slugPath(pageForMeta)
  const claimed = claimedSlug(page)
  const slugErr = slugCheck.ok ? (serverErrors.slug || '') : slugCheck.error
  const url = `${origin}${path}`
  const secure = (() => { try { const u = new URL(url); return u.protocol === 'https:' && u.hostname.includes('.') } catch { return false } })()
  const state = scheduleState(pub)
  const embed = secure ? embedHtml(url, { title: meta.title }) : ''

  useEffect(() => {
    if (!secure) { setQr({}); return }
    let live = true
    qrSvgFor(url, origin).then((svg: string) => live && setQr({ svg })).catch((e: any) => live && setQr({ error: e?.message || 'Could not make a QR code.' }))
    return () => { live = false }
  }, [url, origin, secure])

  const setWhen = (key: 'publishAt' | 'expiresAt', local: string) => {
    const next = local ? zonedToUtc(local, zone) : ''
    const start = key === 'publishAt' ? next : pub.publishAt; const end = key === 'expiresAt' ? next : pub.expiresAt
    if (endBeforeStart(start, end)) {
      setWhenErr({ field: key, draft: local, msg: key === 'expiresAt' ? 'The take-down time must be after the go-live time, so it was not saved.' : 'The go-live time must be before the take-down time, so it was not saved.' })
      return
    }
    setWhenErr(null)
    update({ [key]: next, timeZone: zone })
  }
  const whenValue = (key: 'publishAt' | 'expiresAt') => (whenErr?.field === key ? whenErr.draft : utcToLocal(pub[key], zone))
  const whenProps = (key: 'publishAt' | 'expiresAt') => (whenErr?.field === key || (serverErrors.schedule && key === 'expiresAt') ? { 'aria-invalid': true as const, 'aria-describedby': 'pp-when-err' } : {})
  /** Link fields: only https links can be stored. A rejected value stays in the box with a message. */
  const commitLink = (key: 'ogImage' | 'expiredUrl', raw: string, msg: string) => {
    const v = raw.trim()
    const kept = v ? sanitizePublish({ [key]: v })[key] : ''
    if (v && !kept) { setLinkErr((e) => ({ ...e, [key]: msg })); return }
    setLinkErr((e) => ({ ...e, [key]: undefined })); if (key === 'expiredUrl') onClearError?.('expiredUrl'); update({ [key]: kept })
  }
  const linkProps = (key: 'ogImage' | 'expiredUrl') => (linkErr[key] || (key === 'expiredUrl' && serverErrors.expiredUrl) ? { 'aria-invalid': true as const, 'aria-describedby': `pp-${key}-err` } : {})
  const linkMsg = (key: 'ogImage' | 'expiredUrl') => <p id={`pp-${key}-err`} role="alert" className="text-xs text-red-400">{linkErr[key] || (key === 'expiredUrl' ? serverErrors.expiredUrl : '') || ''}</p>
  const download = (href: string, name: string) => { const a = document.createElement('a'); a.href = href; a.download = name; a.click() }
  const downloadSvg = () => { if (!qr.svg) return; const u = URL.createObjectURL(new Blob([qr.svg], { type: 'image/svg+xml' })); download(u, `${pub.slug || 'page'}-qr.svg`); URL.revokeObjectURL(u) }
  const downloadPng = () => {
    if (!qr.svg) return
    const img = new Image(); const u = URL.createObjectURL(new Blob([qr.svg], { type: 'image/svg+xml' }))
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); if (x) { x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 1024); x.drawImage(img, 0, 0, 1024, 1024); download(c.toDataURL('image/png'), `${pub.slug || 'page'}-qr.png`) } URL.revokeObjectURL(u) }
    img.src = u
  }
  // Branded sharing assets (VP-114): built here from the page's own colours, title and link. Downloads only: nothing is uploaded or hosted.
  const colors = useMemo(() => brandColors(page?.config), [page?.config])
  const brandedQr = useMemo(() => (qr.svg ? recolorQr(qr.svg, colors.accent) : ''), [qr.svg, colors.accent])
  const cardSvg = useMemo(() => (secure ? shareCardSvg({ title: meta.openGraph?.title || meta.title, business: (() => { const n = page?.config?.businessProfile?.business?.name; return typeof n === 'string' ? n : String(n?.value || '') })(), line: meta.openGraph?.description || '', host: url, colors, qrSvg: brandedQr }) : ''), [secure, meta, page?.config, url, colors, brandedQr])
  const svgToPng = (svg: string, w: number, h: number, name: string, flat?: string) => {
    const img = new Image(); const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    img.onload = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (x) { if (flat) { x.fillStyle = flat; x.fillRect(0, 0, w, h) } x.drawImage(img, 0, 0, w, h); download(c.toDataURL('image/png'), name) } URL.revokeObjectURL(u) }
    img.src = u
  }
  const downloadSvgText = (svg: string, name: string) => { const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); download(u, name); URL.revokeObjectURL(u) }
  const copyEmbed = async () => { try { await navigator.clipboard.writeText(embed); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { setCopied(false) } }
  const addOrigin = () => { const o = sanitizePublish({ embedOrigins: [originDraft.trim()] }).embedOrigins[0]; if (o) { update({ embedOrigins: [...new Set([...pub.embedOrigins, o])], embedAnywhere: false }); setOriginDraft('') } }

  const field = (id: string, label: React.ReactNode, el: React.ReactNode, hint?: string) => (
    <div className="space-y-1"><label htmlFor={id} className={ui.label}>{label}</label>{el}{hint && <p className="text-[11px] text-white/40" id={`${id}-hint`}>{hint}</p>}</div>
  )

  return (
    <section className="space-y-5" aria-label="Publish settings">
      <div className="flex items-center gap-2">
        <span className={state === 'live' ? ui.chip : ui.chipMuted} data-testid="schedule-chip" role="status">{CHIP[state]}</span>
        <code className="text-xs text-white/60 break-all" data-testid="page-path">{path}</code>
      </div>

      {field('pp-slug', 'Link name', <>
        <input id="pp-slug" className={ui.input} value={slugDraft} onChange={(e) => commitSlug(e.target.value)} aria-invalid={!!slugErr} aria-describedby="pp-slug-err" maxLength={60} />
        <div className="flex items-center gap-2"><button type="button" className={ui.ghost} onClick={() => commitSlug(slugify(page?.title || ''))}>Suggest from title</button></div>
        <p id="pp-slug-err" role="alert" className="text-xs text-red-400" data-testid="slug-error">{slugErr}</p>
        {savedSlugPath && slugCheck.ok && !serverErrors.slug && (claimed && claimed === pub.slug
          ? <p className="text-xs text-emerald-300" data-testid="slug-claimed">This link name is yours: <code className="break-all">{savedSlugPath}</code>. The link, QR code and embed code below use it.</p>
          : dirty
            ? <p className="text-xs text-white/60" data-testid="slug-unsaved">Link name <code className="break-all">{savedSlugPath}</code>. {SLUG_UNSAVED_NOTE}</p>
            : <p className="text-xs text-white/60" data-testid="slug-pending">Saved as <code className="break-all">{savedSlugPath}</code>. It goes live when custom links are switched on. Until then, share the link shown at the top.</p>)}
      </>, 'Letters, numbers and single hyphens, 3 to 60 characters.')}

      {field('pp-vis', 'Who can see it', <select id="pp-vis" className={ui.input} value={pub.visibility} onChange={(e) => update({ visibility: e.target.value })}>{VISIBILITY.map((v: string) => <option key={v} value={v}>{VIS_LABEL[v]}</option>)}</select>)}

      <fieldset className="space-y-3"><legend className={ui.label}>Search and sharing</legend>
        {field('pp-seo', `Search title (${pub.seoTitle.length}/70)`, <DraftText id="pp-seo" value={pub.seoTitle} maxLength={70} onCommit={(v) => update({ seoTitle: v })} />)}
        {field('pp-desc', `Search description (${pub.metaDescription.length}/160)`, <DraftText id="pp-desc" value={pub.metaDescription} maxLength={160} rows={2} onCommit={(v) => update({ metaDescription: v })} />)}
        {field('pp-ogt', 'Social card title', <DraftText id="pp-ogt" value={pub.ogTitle} maxLength={70} onCommit={(v) => update({ ogTitle: v })} />)}
        {field('pp-ogd', 'Social card description', <DraftText id="pp-ogd" value={pub.ogDescription} maxLength={200} rows={2} onCommit={(v) => update({ ogDescription: v })} />)}
        {field('pp-ogi', 'Social card picture (https link)', <><input id="pp-ogi" className={ui.input} defaultValue={pub.ogImage} {...linkProps('ogImage')} onChange={() => linkErr.ogImage && setLinkErr((e) => ({ ...e, ogImage: undefined }))} onBlur={(e) => commitLink('ogImage', e.target.value, 'Only https picture links are allowed, so this was not saved.')} />{linkMsg('ogImage')}</>)}
      </fieldset>

      <div className={ui.panel} aria-label="Preview of how the page appears" data-testid="meta-preview">
        <p className={ui.label}>Search result</p>
        <p className="text-sm text-sky-300 mt-1" data-testid="meta-title">{meta.title}</p>
        <p className="text-[11px] text-emerald-300 break-all">{url}</p>
        <p className="text-xs text-white/60">{meta.description || 'No description yet.'}</p>
        <p className={`${ui.label} mt-3`}>Social card</p>
        <div className="mt-1 rounded-lg border border-white/10 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {meta.openGraph.images?.[0] && <img src={meta.openGraph.images[0]} alt="" className="w-full max-h-40 object-cover" />}
          <div className="p-2"><p className="text-sm font-bold">{meta.openGraph.title}</p><p className="text-xs text-white/60">{meta.openGraph.description || ''}</p></div>
        </div>
        {meta.robots.index === false && <p className="text-[11px] text-white/40 mt-2">Search engines are asked to skip this page.</p>}
      </div>

      <fieldset className="space-y-3"><legend className={ui.label}>Schedule</legend>
        {field('pp-tz', 'Time zone', <select id="pp-tz" className={ui.input} value={zone} onChange={(e) => update({ timeZone: e.target.value })}>{[...new Set([zone, ...ZONES])].map((z) => <option key={z} value={z}>{z}</option>)}</select>)}
        {field('pp-start', <>Go live at ({zone}) <VpTip id="scheduleGoLive" /></>, <input id="pp-start" type="datetime-local" className={ui.input} value={whenValue('publishAt')} {...whenProps('publishAt')} onChange={(e) => setWhen('publishAt', e.target.value)} />)}
        {field('pp-end', <>Take down at ({zone}) <VpTip id="scheduleExpiry" /></>, <input id="pp-end" type="datetime-local" className={ui.input} value={whenValue('expiresAt')} {...whenProps('expiresAt')} onChange={(e) => setWhen('expiresAt', e.target.value)} />, 'Must be after the go-live time.')}
        <p id="pp-when-err" role="alert" className="text-xs text-red-400" data-testid="when-error">{whenErr?.msg || serverErrors.schedule || ''}</p>
        {field('pp-exm', 'Message after it ends', <DraftText id="pp-exm" value={pub.expiredMessage} maxLength={160} onCommit={(v) => update({ expiredMessage: v })} />)}
        {field('pp-exu', 'Or send visitors to (https link)', <><input id="pp-exu" className={ui.input} defaultValue={pub.expiredUrl} {...linkProps('expiredUrl')} onChange={() => { onClearError?.('expiredUrl'); if (linkErr.expiredUrl) setLinkErr((e) => ({ ...e, expiredUrl: undefined })) }} onBlur={(e) => commitLink('expiredUrl', e.target.value, 'Only https links are allowed, so this was not saved.')} />{linkMsg('expiredUrl')}</>)}
      </fieldset>

      <fieldset className="space-y-2"><legend className={ui.label}>Embedding</legend>
        <label className="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" checked={pub.embedAnywhere} onChange={(e) => update({ embedAnywhere: e.target.checked })} />Allow embedding on any website</label>
        {!pub.embedAnywhere && (<>
          <ul className="space-y-1">{pub.embedOrigins.map((o: string) => <li key={o} className="text-xs flex gap-2">{o}<button type="button" className={ui.danger} aria-label={`Remove ${o}`} onClick={() => update({ embedOrigins: pub.embedOrigins.filter((x: string) => x !== o) })}>Remove</button></li>)}</ul>
          <div className="flex gap-2"><input aria-label="Allowed website (https://example.com)" className={ui.input} value={originDraft} onChange={(e) => setOriginDraft(e.target.value)} placeholder="https://example.com" /><button type="button" className={ui.ghost} onClick={addOrigin}>Add</button></div>
        </>)}
        {secure
          ? <textarea readOnly aria-label="Embed code" className={`${ui.input} font-mono text-[11px]`} rows={4} value={embed} />
          : <p className="text-xs text-white/60" data-testid="embed-needs-https">{NEEDS_HTTPS_NOTE}</p>}
        <button type="button" className={ui.ghost} disabled={!secure} onClick={() => void copyEmbed()}><Copy size={14} aria-hidden />{copied ? 'Copied' : 'Copy embed code'}</button>
      </fieldset>

      <div className={ui.panel}>
        <p className={ui.label}>QR code <VpTip id="publishQr" /></p>
        {!secure ? <p className="text-xs text-white/60 mt-2" data-testid="qr-needs-https">{NEEDS_HTTPS_NOTE}</p> : qr.svg ? <div className="bg-white p-2 w-40 h-40 mt-2" role="img" aria-label="QR code for this page" data-testid="qr" dangerouslySetInnerHTML={{ __html: qr.svg }} /> : <p className="text-xs text-white/50 mt-2">{qr.error || 'Making the QR code…'}</p>}
        <p className="text-[11px] text-white/50 mt-2">This QR code opens the general page for everyone. Personal links get their own QR code from the Personal links tab.</p>
        <div className="flex gap-2 mt-2">
          <button type="button" className={ui.ghost} onClick={downloadSvg} disabled={!qr.svg}><Download size={14} aria-hidden />SVG</button>
          <button type="button" className={ui.ghost} onClick={downloadPng} disabled={!qr.svg}><Download size={14} aria-hidden />PNG</button>
        </div>
      </div>

      <div className={ui.panel} data-testid="share-assets">
        <p className={ui.label}>Branded sharing pictures <VpTip id="publishShareCard" /></p>
        {!secure ? <p className="text-xs text-white/60 mt-2">{NEEDS_HTTPS_NOTE}</p> : (
          <>
            <div className="bg-white mt-2 w-full max-w-sm overflow-hidden [&>svg]:block [&>svg]:w-full [&>svg]:h-auto" role="img" aria-label="Social card preview" data-testid="share-card" dangerouslySetInnerHTML={{ __html: cardSvg }} />
            <p className="text-[11px] text-white/50 mt-2">Made from this page's colours, title and link: a 1200 x 630 social card and a QR code in your accent colour ({colors.accent}; near-black instead if the accent would be hard to scan, now {qrInk(colors.accent)}). These are downloads. Upload the card where you host pictures and paste its https link in "Social card picture" above; it is not hosted for you.</p>
            <div className="flex flex-wrap gap-2 mt-2">
              <button type="button" className={ui.ghost} onClick={() => svgToPng(cardSvg, 1200, 630, `${pub.slug || 'page'}-social-card.png`)} disabled={!cardSvg}><Download size={14} aria-hidden />Social card (PNG)</button>
              <button type="button" className={ui.ghost} onClick={() => downloadSvgText(cardSvg, `${pub.slug || 'page'}-social-card.svg`)} disabled={!cardSvg}><Download size={14} aria-hidden />Social card (SVG)</button>
              <button type="button" className={ui.ghost} onClick={() => downloadSvgText(brandedQr, `${pub.slug || 'page'}-qr-branded.svg`)} disabled={!brandedQr}><Download size={14} aria-hidden />Branded QR (SVG)</button>
              <button type="button" className={ui.ghost} onClick={() => svgToPng(brandedQr, 1024, 1024, `${pub.slug || 'page'}-qr-branded.png`, '#fff')} disabled={!brandedQr}><Download size={14} aria-hidden />Branded QR (PNG)</button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
