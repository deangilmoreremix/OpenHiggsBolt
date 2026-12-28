'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { buildPublishContent } from '../../services/postmill/host-core/src/content'
import {
  costHeadline, costLines, defaultSpendCap, formatUsd, nativeActionButtonLabel, nativeActionFacts, nativePublishButtonLabel, nativePublishFacts, nativeThreadButtonLabel, nativeThreadFacts, publishButtonLabel, publishFacts,
  spendButtonLabel, spendInputProblem,
} from '../../services/postmill/host-core/src/dialogModel'
import { buildNativePublishContent, type NativePublishApproval, type NativePublishDisplay, type NativePublishSummary } from '../../services/postmill/muapi/src/publish/nativeContent'
import { buildNativeActionContent, type NativeActionApproval, type NativeActionSummary } from '../../services/postmill/muapi/src/publish/nativeActionContent'
import { commentActionButtonLabel, commentActionFacts, commentActionIntro, commentActionTitle } from '../../services/postmill/host-core/src/commentActionModel'
import type { WireActionKind as NativeActionWireKind } from '../../services/postmill/muapi/src/publish/nativeActionWire'
import type { ApprovalClient } from '../../services/postmill/host-core/src/client'
import type { PublishSummary } from '../../services/postmill/host-core/src/content'
import type { PlanSummary } from '../../services/postmill/host-core/src/plan'
import type { PublishApproval } from '../../services/postmill/muapi/src/publish/types'
import type { SpendAuthorization } from '../../services/postmill/muapi/src/spend'

// ---------------------------------------------------------------------------
// PostmillApprovalDialog
//
// The explicit human step in front of anything the Postmill / MuAPI layer does for you:
//   kind="publish"  "Publish now to YouTube and TikTok", with the exact post, media, accounts and its content fingerprint.
//   kind="spend"    "Approve spend up to $N for M jobs", with the SERVER's estimate; jobs without a price are flagged "Price unknown".
//   kind="native-publish"  "Publish now to Bluesky" (PUB-02): ONE post that the Postmill server stored, exactly as the server will publish it.
//                   The dialog rebuilds the content and its fingerprint itself and shows the person the text and media; it refuses to offer
//                   the button when its fingerprint differs from the server's. The signed approval is for that fingerprint only.
// Nothing is approved until the button is pressed, and the signed approval comes from the server
// (app/api/postmill/approvals), never from this page. There is no schedule, calendar or "later" here: Publish Now only.
// Same behaviour and wording as the Vite app's components/modals/PostmillApprovalDialog.jsx (both use host-core/dialogModel).
// ---------------------------------------------------------------------------

interface BaseProps {
  open: boolean
  onCancel: () => void
  client: ApprovalClient
}
interface PublishProps extends BaseProps {
  kind?: 'publish'
  /** Clerk user id (the content fingerprint covers it; the server uses the authenticated user). */
  userId: string
  /** { postId, asset, copy, thumbnail?, destinations } */
  content: Record<string, unknown>
  onApproved: (r: { approval: PublishApproval; summary: PublishSummary }) => void
}
interface SpendProps extends BaseProps {
  kind: 'spend'
  plan: Record<string, unknown>
  limitUsd?: number
  onApproved: (r: { authorization: SpendAuthorization; signature: string; plan: PlanSummary }) => void
}
interface NativePublishProps extends BaseProps {
  kind: 'native-publish'
  /** Clerk user id of the signed-in person (null = signed out: nothing can be approved). */
  userId: string | null
  /** The Postmill server's preview `content` for the post. */
  content: Record<string, unknown>
  /** The server's content hash (preview.contentHash). The dialog offers the button only when its own hash equals it. */
  expectedHash: string
  display?: NativePublishDisplay
  onApproved: (r: { approval: NativePublishApproval; summary: NativePublishSummary }) => void
}
interface NativeActionProps extends BaseProps {
  kind: 'native-action'
  /** Which action (PORT-FIX-02 phase 2c: only 'delete' has a dialog). */
  action: 'delete'
  /** Clerk user id of the signed-in person (null = signed out: nothing can be approved). */
  userId: string | null
  /** The Postmill server's action preview `content` (account, remote post id, link in `settings`). */
  content: Record<string, unknown>
  /** The server's content hash (preview.contentHash). The dialog offers the button only when its own hash equals it. */
  expectedHash: string
  display?: NativePublishDisplay
  onApproved: (r: { approval: NativeActionApproval; summary: NativeActionSummary }) => void
}
/** PORT-FIX-02 phase 2a (patch 0071): ONE reply or ONE like on a comment of a native channel. */
interface NativeCommentActionProps extends BaseProps {
  kind: 'native-comment-action'
  action: NativeActionWireKind
  /** Clerk user id of the signed-in person (null = signed out: nothing can be approved). */
  userId: string | null
  /** The Postmill server's action content (unpacked from the bridge request): account, comment id, reply text or like flag. */
  content: Record<string, unknown>
  /** The server's content hash. The dialog offers the button only when its own hash equals it. */
  expectedHash: string
  display?: NativePublishDisplay
  onApproved: (r: { approval: NativeActionApproval; summary: NativeActionSummary }) => void
}
export type PostmillApprovalDialogProps = PublishProps | SpendProps | NativePublishProps | NativeActionProps | NativeCommentActionProps

type ErrorLike = { message?: string; code?: string; details?: { plan?: PlanSummary } }

const btnPrimary = 'min-h-[42px] rounded-xl border px-5 text-sm font-extrabold transition-colors disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-white/30 border-cyan-400 bg-cyan-400 text-black hover:bg-cyan-300'
const btnGhost = 'min-h-[42px] rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-bold text-white/80 hover:bg-white/10 disabled:opacity-50'
const warnBox = 'mt-2.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-[12.5px] leading-snug text-amber-300'
const badBox = 'mt-2.5 rounded-lg border border-red-500/60 bg-red-500/10 px-3 py-2 text-[12.5px] leading-snug text-red-300'

function PublishBody({ userId, content, client, onApproved, onCancel }: Omit<PublishProps, 'open' | 'kind'>) {
  const built = useMemo(() => buildPublishContent(content, userId || 'pending'), [content, userId])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!built.ok) {
    return (
      <>
        <h2 id="postmill-approval-title" className="mb-2 text-lg font-bold">This post cannot be published yet</h2>
        <div className={badBox} role="alert">{built.issues.join(' ')}</div>
        <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onCancel}>Back</button></div>
      </>
    )
  }
  const { summary } = built
  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      // The server rebuilds the content and hashes it itself; our hash is only a check that it is the post you are looking at.
      const res = await client.approvePublish(content, { contentHash: built.contentHash })
      if (res.approval.contentHash !== built.contentHash) throw new Error('The post changed while it was being approved. Review it and try again.')
      onApproved({ approval: res.approval, summary: res.summary })
    } catch (e) {
      setError((e as ErrorLike)?.message || 'Could not approve this post.')
      setBusy(false)
    }
  }
  return (
    <>
      <h2 id="postmill-approval-title" className="mb-1 text-lg font-bold">{publishButtonLabel(summary)}?</h2>
      <p className="mb-3 text-[13px] leading-relaxed text-white/60">
        This posts to your connected accounts right now. Check exactly what goes out. It cannot be unsent from here.
      </p>
      <div>
        {publishFacts(summary).map((f) => (
          <div key={f.label} className="grid grid-cols-[120px_1fr] gap-2.5 border-t border-white/10 py-[7px] text-[12.5px] leading-snug">
            <div className="pt-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white/50">{f.label}</div>
            <div className="break-all text-white">{f.value}</div>
          </div>
        ))}
      </div>
      {summary.estimatedPublishCostUsd === 'unknown' && <div className={warnBox}>The platform fee for one of these destinations is unknown.</div>}
      {error && <div className={badBox} role="alert">{error}</div>}
      <div className="mt-4 flex justify-end gap-2.5">
        <button type="button" className={btnGhost} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={approve} data-action="approve-publish">
          {busy ? 'Approving...' : publishButtonLabel(summary)}
        </button>
      </div>
    </>
  )
}

function NativePublishBody({ userId, content, expectedHash, display, client, onApproved, onCancel }: Omit<NativePublishProps, 'open' | 'kind'>) {
  const built = useMemo(() => buildNativePublishContent(content, userId || 'pending', display || {}), [content, userId, display])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const back = (title: string, text: string) => (
    <>
      <h2 id="postmill-approval-title" className="mb-2 text-lg font-bold">{title}</h2>
      <div className={badBox} role="alert">{text}</div>
      <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onCancel}>Back</button></div>
    </>
  )
  if (!userId) return back('Sign in to publish', 'You need to be signed in to approve a post.')
  if (!built.ok) return back('This post cannot be published yet', (built.issues?.length ? built.issues : [built.message]).join(' '))
  // The fingerprint the server computed from ITS copy of the post must equal the one this page computes for the signed-in person.
  // A difference means a different person, a different post or an edited post: nothing is offered for approval.
  if (typeof expectedHash !== 'string' || built.contentHash !== expectedHash) {
    return back('This post changed', 'The post no longer matches what the server stored. Close this window, review the post and press Post now again.')
  }
  const { summary } = built
  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await client.approveNativePublish(content, { contentHash: built.contentHash, display: display || undefined })
      if (res.approval.contentHash !== built.contentHash) throw new Error('The post changed while it was being approved. Review it and try again.')
      onApproved({ approval: res.approval, summary: res.summary })
    } catch (e) {
      setError((e as ErrorLike)?.message || 'Could not approve this post.')
      setBusy(false)
    }
  }
  return (
    <>
      <h2 id="postmill-approval-title" className="mb-1 text-lg font-bold">{nativePublishButtonLabel(summary)}?</h2>
      <p className="mb-3 text-[13px] leading-relaxed text-white/60">
        This posts to your connected {summary.providerLabel} account right now. Check exactly what goes out. It cannot be unsent from here.
        Adding a post to the calendar never publishes it.
      </p>
      <div>
        {nativePublishFacts(summary).map((f) => (
          <div key={f.label} className="grid grid-cols-[120px_1fr] gap-2.5 border-t border-white/10 py-[7px] text-[12.5px] leading-snug">
            <div className="pt-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white/50">{f.label}</div>
            <div className="break-all text-white">{f.value}</div>
          </div>
        ))}
      </div>
      {error && <div className={badBox} role="alert">{error}</div>}
      <div className="mt-4 flex justify-end gap-2.5">
        <button type="button" className={btnGhost} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={approve} data-action="approve-native-publish">
          {busy ? 'Approving...' : nativePublishButtonLabel(summary)}
        </button>
      </div>
    </>
  )
}

function NativeActionBody({ action, userId, content, expectedHash, display, client, onApproved, onCancel }: Omit<NativeActionProps, 'open' | 'kind'>) {
  const built = useMemo(() => buildNativeActionContent(action, content, userId || 'pending', display || {}), [action, content, userId, display])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const back = (title: string, text: string) => (
    <>
      <h2 id="postmill-approval-title" className="mb-2 text-lg font-bold">{title}</h2>
      <div className={badBox} role="alert">{text}</div>
      <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onCancel}>Back</button></div>
    </>
  )
  if (!userId) return back('Sign in to delete', 'You need to be signed in to approve a deletion.')
  if (!built.ok) return back('This post cannot be deleted from the network', (built.issues?.length ? built.issues : [built.message]).join(' '))
  // The server's fingerprint (built from ITS record of the published post) must equal this page's: nothing else is offered for approval.
  if (typeof expectedHash !== 'string' || built.contentHash !== expectedHash) {
    return back('This post changed', 'The post no longer matches what the server stored. Close this window, review the post and try again.')
  }
  const { summary } = built
  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await client.approveNativeDelete(content, { contentHash: built.contentHash, display: display || undefined })
      if (res.approval.contentHash !== built.contentHash) throw new Error('The post changed while it was being approved. Review it and try again.')
      onApproved({ approval: res.approval, summary: res.summary })
    } catch (e) {
      setError((e as ErrorLike)?.message || 'Could not approve this deletion.')
      setBusy(false)
    }
  }
  return (
    <>
      <h2 id="postmill-approval-title" className="mb-1 text-lg font-bold">{nativeActionButtonLabel(summary)}?</h2>
      <p className="mb-3 text-[13px] leading-relaxed text-white/60">
        This removes this one post from your connected {summary.providerLabel} account right now. It cannot be undone from here. Nothing else is deleted, and
        removing a post from SmartSocial alone never deletes it on {summary.providerLabel}.
      </p>
      <div>
        {nativeActionFacts(summary, built.content.kind === 'delete' ? built.content.settings : undefined).map((f) => (
          <div key={f.label} className="grid grid-cols-[120px_1fr] gap-2.5 border-t border-white/10 py-[7px] text-[12.5px] leading-snug">
            <div className="pt-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white/50">{f.label}</div>
            <div className="break-all text-white">{f.value}</div>
          </div>
        ))}
      </div>
      {error && <div className={badBox} role="alert">{error}</div>}
      <div className="mt-4 flex justify-end gap-2.5">
        <button type="button" className={btnGhost} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={approve} data-action="approve-native-delete">
          {busy ? 'Approving...' : nativeActionButtonLabel(summary)}
        </button>
      </div>
    </>
  )
}

function NativeCommentActionBody({ action, userId, content, expectedHash, display, client, onApproved, onCancel }: Omit<NativeCommentActionProps, 'open' | 'kind'>) {
  const built = useMemo(() => buildNativeActionContent(action, content, userId || 'pending', display || {}), [action, content, userId, display])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const back = (title: string, text: string) => (
    <>
      <h2 id="postmill-approval-title" className="mb-2 text-lg font-bold">{title}</h2>
      <div className={badBox} role="alert">{text}</div>
      <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onCancel}>Back</button></div>
    </>
  )
  if (!userId) return back(`Sign in to ${action}`, `You need to be signed in to approve a ${action}.`)
  if (!built.ok) return back(`This ${action} cannot be sent`, (built.issues?.length ? built.issues : [built.message]).join(' '))
  // The server's fingerprint (built from ITS records of the comment, the account and the text) must equal this page's.
  if (typeof expectedHash !== 'string' || built.contentHash !== expectedHash) {
    return back(`This ${action} changed`, `The ${action} no longer matches what the server stored. Close this window, review it and try again.`)
  }
  const { summary } = built
  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = action === 'reply'
        ? await client.approveNativeReply(content, { contentHash: built.contentHash, display: display || undefined })
        : await client.approveNativeLike(content, { contentHash: built.contentHash, display: display || undefined })
      if (res.approval.contentHash !== built.contentHash) throw new Error(`The ${action} changed while it was being approved. Review it and try again.`)
      onApproved({ approval: res.approval, summary: res.summary })
    } catch (e) {
      setError((e as ErrorLike)?.message || `Could not approve this ${action}.`)
      setBusy(false)
    }
  }
  return (
    <>
      <h2 id="postmill-approval-title" className="mb-1 text-lg font-bold">{commentActionTitle(summary)}</h2>
      <p className="mb-3 text-[13px] leading-relaxed text-white/60">{commentActionIntro(summary)}</p>
      <div>
        {commentActionFacts(summary).map((f) => (
          <div key={f.label} className="grid grid-cols-[120px_1fr] gap-2.5 border-t border-white/10 py-[7px] text-[12.5px] leading-snug">
            <div className="pt-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white/50">{f.label}</div>
            <div className="whitespace-pre-wrap break-all text-white">{f.value}</div>
          </div>
        ))}
      </div>
      {error && <div className={badBox} role="alert">{error}</div>}
      <div className="mt-4 flex justify-end gap-2.5">
        <button type="button" className={btnGhost} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={approve} data-action={`approve-native-${action}`}>
          {busy ? 'Approving...' : commentActionButtonLabel(summary)}
        </button>
      </div>
    </>
  )
}

/** PORT-FIX-02 phase 2b (patch 0072): the server's preview of a thread (or a post with a first comment) says `kind: 'thread'`. */
const isThreadContent = (content: unknown): boolean => !!content && typeof content === 'object' && (content as { kind?: unknown }).kind === 'thread'

/**
 * "Publish a thread": the SAME Publish Now step, for a post with several parts. Every part (text and media, first comment last) is listed, the
 * fingerprint covers all of them, and the one approval that is signed is for exactly that list, in that order.
 */
function NativeThreadBody({ userId, content, expectedHash, display, client, onApproved, onCancel }: Omit<NativePublishProps, 'open' | 'kind'>) {
  const built = useMemo(() => buildNativeActionContent('thread', content, userId || 'pending', display || {}), [content, userId, display])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const back = (title: string, text: string) => (
    <>
      <h2 id="postmill-approval-title" className="mb-2 text-lg font-bold">{title}</h2>
      <div className={badBox} role="alert">{text}</div>
      <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onCancel}>Back</button></div>
    </>
  )
  if (!userId) return back('Sign in to publish', 'You need to be signed in to approve a thread.')
  if (!built.ok) return back('This thread cannot be published yet', (built.issues?.length ? built.issues : [built.message]).join(' '))
  // Same rule as a single post: the server's fingerprint of ITS copy of every part must equal this page's, or nothing is offered.
  if (typeof expectedHash !== 'string' || built.contentHash !== expectedHash) {
    return back('This thread changed', 'The thread no longer matches what the server stored. Close this window, review the thread and press Post now again.')
  }
  const { summary } = built
  const approve = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await client.approveNativeThread(content, { contentHash: built.contentHash, display: display || undefined })
      if (res.approval.contentHash !== built.contentHash) throw new Error('The thread changed while it was being approved. Review it and try again.')
      onApproved({ approval: res.approval, summary: res.summary } as never)
    } catch (e) {
      setError((e as ErrorLike)?.message || 'Could not approve this thread.')
      setBusy(false)
    }
  }
  return (
    <>
      <h2 id="postmill-approval-title" className="mb-1 text-lg font-bold">{nativeThreadButtonLabel(summary)}?</h2>
      <p className="mb-3 text-[13px] leading-relaxed text-white/60">
        This posts all {summary.itemCount} parts to your connected {summary.providerLabel} account right now, one after the other. Check every part. It cannot be unsent from here,
        and if a part fails the thread stops with the earlier parts left live. Adding a post to the calendar never publishes it.
      </p>
      <div>
        {nativeThreadFacts(summary).map((f) => (
          <div key={f.label} className="grid grid-cols-[120px_1fr] gap-2.5 border-t border-white/10 py-[7px] text-[12.5px] leading-snug">
            <div className="pt-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white/50">{f.label}</div>
            <div className="whitespace-pre-wrap break-all text-white">{f.value}</div>
          </div>
        ))}
      </div>
      {error && <div className={badBox} role="alert">{error}</div>}
      <div className="mt-4 flex justify-end gap-2.5">
        <button type="button" className={btnGhost} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={busy} onClick={approve} data-action="approve-native-thread">
          {busy ? 'Approving...' : nativeThreadButtonLabel(summary)}
        </button>
      </div>
    </>
  )
}

function SpendBody({ plan: planRequest, client, limitUsd, onApproved, onCancel }: Omit<SpendProps, 'open' | 'kind'>) {
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; plan: PlanSummary | null; limit: number; error: string | null }>({
    status: 'loading', plan: null, limit: limitUsd || 100, error: null,
  })
  const [cap, setCap] = useState('')
  const [accept, setAccept] = useState(false)
  const [busy, setBusy] = useState(false)
  const capTouched = useRef(false)

  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, status: 'loading', error: null }))
    client.previewSpend(planRequest).then(
      (res) => {
        if (!alive) return
        setState({ status: 'ready', plan: res.plan, limit: res.maxSpendUsdLimit, error: null })
        const d = defaultSpendCap(res.plan)
        if (!capTouched.current) setCap(d === null ? '' : String(d))
      },
      (e: ErrorLike) => { if (alive) setState({ status: 'error', plan: null, limit: limitUsd || 100, error: e?.message || 'Could not price this plan.' }) },
    )
    return () => { alive = false }
  }, [client, planRequest, limitUsd])

  const plan = state.plan
  const capNumber = cap.trim() === '' ? null : Number(cap)
  const problem = plan ? spendInputProblem(plan, { cap: capNumber, acceptUnpriced: accept }, state.limit) : 'Loading'
  const approve = async () => {
    if (!plan || problem) return
    setBusy(true)
    try {
      // planHash: if the plan changed since the price was shown, the server refuses and returns the new price.
      const res = await client.approveSpend(planRequest, { planHash: plan.planHash, maxSpendUsd: capNumber ?? undefined, acceptUnpriced: plan.cost.status === 'unknown' ? true : undefined })
      onApproved({ authorization: res.authorization, signature: res.signature, plan: res.plan })
    } catch (err) {
      const e = err as ErrorLike
      const changed = e?.code === 'plan_changed' ? e.details?.plan : undefined
      if (changed) {
        setState((s) => ({ ...s, plan: changed, error: 'The price changed. Review the new estimate.' }))
        setCap(String(defaultSpendCap(changed) ?? ''))
      } else setState((s) => ({ ...s, error: e?.message || 'Could not approve this spend.' }))
      setBusy(false)
    }
  }

  if (state.status === 'loading') return <div role="status" className="p-5 text-white/60">Pricing this plan on the server...</div>
  if (!plan) {
    return (
      <>
        <h2 id="postmill-approval-title" className="mb-2 text-lg font-bold">This plan cannot be priced</h2>
        <div className={badBox} role="alert">{state.error}</div>
        <div className="mt-4 flex justify-end"><button type="button" className={btnGhost} onClick={onCancel}>Back</button></div>
      </>
    )
  }
  const head = costHeadline(plan)
  return (
    <>
      <h2 id="postmill-approval-title" className="mb-1 text-lg font-bold">Approve paid generation</h2>
      <p className="mb-3 text-[13px] leading-relaxed text-white/60">
        This spends your MuAPI credits. It approves this exact plan only, for {plan.jobCount} job{plan.jobCount === 1 ? '' : 's'}, until it expires. The estimate is computed by the server, not by this page.
      </p>
      <div>
        {costLines(plan).map((l, i) => (
          <div key={`${l.model}-${i}`} className="grid grid-cols-[120px_1fr] gap-2.5 border-t border-white/10 py-[7px] text-[12.5px] leading-snug">
            <div className="pt-0.5 text-[10.5px] font-bold uppercase tracking-wider text-white/50">{l.rows} row{l.rows === 1 ? '' : 's'}</div>
            <div className="flex justify-between gap-2.5 break-all text-white">
              <span>{l.model}</span>
              <span className={l.unknown ? 'font-extrabold text-amber-300' : 'font-semibold'}>{l.unknown ? 'Price unknown' : l.price}</span>
            </div>
          </div>
        ))}
      </div>
      <div className={head.unknown ? warnBox : 'mt-2.5 text-[13px] font-bold'} role={head.unknown ? 'alert' : undefined}>{head.text}</div>
      {plan.warnings.map((w: string) => <div key={w} className="mt-1.5 text-xs text-white/50">{w}</div>)}
      {plan.blockers.map((b: string) => <div key={b} className={badBox} role="alert">{b}</div>)}
      <label className="mt-3.5 block text-[11px] font-bold uppercase tracking-wider text-white/50">
        Most you are willing to spend (USD, up to {formatUsd(state.limit)})
        <input
          type="number" min="0.01" step="0.01" value={cap} inputMode="decimal"
          onChange={(e) => { capTouched.current = true; setCap(e.target.value) }}
          className="mt-1.5 block min-h-[40px] w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white"
        />
      </label>
      {plan.cost.status === 'unknown' && (
        <label className="mt-3 flex items-start gap-2 text-[12.5px] leading-snug">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1" />
          <span>I accept jobs whose price is unknown. The limit above cannot be checked for them; the job count still applies.</span>
        </label>
      )}
      {state.error && <div className={badBox} role="alert">{state.error}</div>}
      <div className="mt-4 flex justify-end gap-2.5">
        <button type="button" className={btnGhost} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={btnPrimary} disabled={busy || !!problem} title={problem || undefined} onClick={approve} data-action="approve-spend">
          {busy ? 'Approving...' : spendButtonLabel(capNumber ?? 0, plan.jobCount)}
        </button>
      </div>
    </>
  )
}

export default function PostmillApprovalDialog(props: PostmillApprovalDialogProps) {
  const { open, onCancel } = props
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onCancel?.() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onCancel])
  if (!open) return null
  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel?.() }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="postmill-approval-title" className="max-h-[90vh] w-[min(560px,100%)] overflow-y-auto rounded-2xl border border-white/10 bg-[#111] p-5 text-white">
        {props.kind === 'spend'
          ? <SpendBody plan={props.plan} limitUsd={props.limitUsd} client={props.client} onApproved={props.onApproved} onCancel={onCancel} />
          : props.kind === 'native-comment-action'
            ? <NativeCommentActionBody action={props.action} userId={props.userId} content={props.content} expectedHash={props.expectedHash} display={props.display} client={props.client} onApproved={props.onApproved} onCancel={onCancel} />
          : props.kind === 'native-action'
            ? <NativeActionBody action={props.action} userId={props.userId} content={props.content} expectedHash={props.expectedHash} display={props.display} client={props.client} onApproved={props.onApproved} onCancel={onCancel} />
          : props.kind === 'native-publish'
            ? (isThreadContent(props.content)
              ? <NativeThreadBody userId={props.userId} content={props.content} expectedHash={props.expectedHash} display={props.display} client={props.client} onApproved={props.onApproved} onCancel={onCancel} />
              : <NativePublishBody userId={props.userId} content={props.content} expectedHash={props.expectedHash} display={props.display} client={props.client} onApproved={props.onApproved} onCancel={onCancel} />)
            : <PublishBody userId={props.userId} content={props.content} client={props.client} onApproved={props.onApproved} onCancel={onCancel} />}
      </div>
    </div>
  )
}
