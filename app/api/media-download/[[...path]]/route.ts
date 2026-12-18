import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { callWorker, isEnabled, planRequest, QUALITIES, workerResolver } from '../../../../lib/mediaDownload/adapter.mjs'
import { rateLimit, rateLimit429 } from '../../../../lib/rateLimit'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** One resolver per process, so the worker's registered address is cached between requests. */
const resolver = workerResolver()

/** Per-user limits on the two expensive calls (analyzing a link, starting a download). */
const LIMITS = { analyze: { windowMs: 60_000, max: 20 }, create: { windowMs: 60_000, max: 10 } } as const

/**
 * /api/media-download/*  → the shared opengrab-worker, for the signed-in user only.
 * Off (404) unless MEDIA_DOWNLOADER=opengrab. See lib/mediaDownload/adapter.mjs.
 */
async function handle(req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }) {
  if (!isEnabled()) return NextResponse.json({ error: 'media_downloader_disabled' }, { status: 404 })

  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { path = [] } = await ctx.params
  let body: unknown
  if (req.method === 'POST') {
    try {
      body = await req.json()
    } catch {
      body = {}
    }
  }
  const plan = planRequest(req.method, path, { body, search: req.nextUrl.search })
  if ('error' in plan && plan.error) return NextResponse.json({ error: plan.error }, { status: plan.status ?? 400 })
  if ('local' in plan) return NextResponse.json({ enabled: true, qualities: QUALITIES, notice: 'permission_required' })

  if (plan.limit) {
    const l = LIMITS[plan.limit as keyof typeof LIMITS]
    const rl = rateLimit(`media-download:${plan.limit}:${userId}`, l)
    if (!rl.allowed) return rateLimit429(rl.retryAfterMs)
  }
  const { status, json } = await callWorker({ userId, method: plan.method, path: plan.path, body: plan.body, timeoutMs: plan.timeoutMs, resolver })
  return status === 204 ? new NextResponse(null, { status: 204 }) : NextResponse.json(json, { status })
}

export { handle as GET, handle as POST, handle as DELETE }
