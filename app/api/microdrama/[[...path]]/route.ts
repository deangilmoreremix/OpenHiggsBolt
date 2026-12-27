import { NextRequest, NextResponse } from 'next/server'
import { requireMotionStudioUser } from '@/app/api/motion-studio/lib/auth'
import { getDesignAgentApiKey } from '@/app/api/design-agent/lib/auth'
import { uploadPayload, uploadsError } from 'studio/src/microdramaUploads.js'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path?: string[] }> }

const fail = (status: number, error: string) => NextResponse.json({ error }, { status })

/** Signed-in, entitled users only; the gateway token never leaves the server. */
async function handle(req: NextRequest, ctx: Ctx) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response

  const base = process.env.MICRODRAMA_GATEWAY_URL?.replace(/\/+$/, '')
  const token = process.env.MICRODRAMA_GATEWAY_TOKEN
  if (!base || !token) return fail(503, 'AI Micro Drama is not set up on this site yet')

  const path = (await ctx.params).path?.join('/') ?? ''
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  let url: string
  let init: RequestInit = { headers, cache: 'no-store' }

  if (req.method === 'POST' && path === 'jobs') {
    let key: string
    try {
      key = await getDesignAgentApiKey(req)
    } catch (e) {
      if (e instanceof Response) return fail(e.status, await e.text())
      throw e
    }
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') return fail(400, 'Invalid request')
    const { idea, script, style, mode, user_requirement, aspect_ratio, clip_seconds, video_model, characters = [], images = [] } = body as Record<string, unknown>
    const bad = uploadsError(characters as [], images as [])
    if (bad) return fail(400, bad)
    url = `${base}/jobs`
    init = { ...init, method: 'POST', body: JSON.stringify({ idea, script, style, mode, user_requirement, aspect_ratio, clip_seconds, video_model, characters: uploadPayload(characters as []), images: uploadPayload(images as []), owner: user.userId, muapi_key: key }) }
  } else if (req.method === 'GET' && /^jobs\/[0-9a-f]{32}$/.test(path)) {
    url = `${base}/${path}?owner=${encodeURIComponent(user.userId)}`
  } else {
    return fail(404, 'Not found')
  }

  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) })
    const data = await res.json()
    if (!res.ok) return fail(res.status, typeof data.detail === 'string' ? data.detail : 'AI Micro Drama request failed')
    const { video_path, ...rest } = data
    return NextResponse.json(video_path ? { ...rest, video_url: `${base}${video_path}` } : rest)
  } catch {
    return fail(502, 'The AI Micro Drama server did not answer. Try again in a moment.')
  }
}

export const GET = handle
export const POST = handle
