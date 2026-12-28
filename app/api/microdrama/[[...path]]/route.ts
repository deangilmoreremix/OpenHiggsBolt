import { NextRequest, NextResponse } from 'next/server'
import { requireMotionStudioUser } from '@/app/api/motion-studio/lib/auth'
import { getDesignAgentApiKey } from '@/app/api/design-agent/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path?: string[] }> }
type Body = Record<string, unknown>

const fail = (status: number, error: string) => NextResponse.json({ error }, { status })
const pick = (body: Body, keys: string[]) => Object.fromEntries(keys.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]))

/** Turns the gateway's relative signed media paths into absolute links. */
function absolute(value: unknown, base: string): unknown {
  if (Array.isArray(value)) return value.map((v) => absolute(v, base))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value as Body).map(([k, v]) => [
    k, k.endsWith('_url') && typeof v === 'string' && v.startsWith('/media/') ? `${base}${v}` : absolute(v, base),
  ]))
}

/** Signed-in, entitled users only; the gateway token never leaves the server. */
async function handle(req: NextRequest, ctx: Ctx) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response

  const base = process.env.MICRODRAMA_GATEWAY_URL?.replace(/\/+$/, '')
  const token = process.env.MICRODRAMA_GATEWAY_TOKEN
  if (!base || !token) return fail(503, 'AI Micro Drama is not set up on this site yet')

  const path = (await ctx.params).path?.join('/') ?? ''
  const method = req.method
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const owner = `owner=${encodeURIComponent(user.userId)}`
  const project = /^projects\/[0-9a-f]{32}$/.test(path)
  const op = /^projects\/[0-9a-f]{32}\/(actions|estimate)$/.exec(path)?.[1]

  let url = `${base}/${path}`
  let body: Body | undefined
  // What the browser may send for this route; everything else (owner, muapi_key) is dropped.
  let allowed: string[] | undefined
  let needsKey = false

  if (method === 'POST' && path === 'jobs') {
    allowed = ['idea', 'script', 'style', 'mode', 'user_requirement', 'aspect_ratio', 'clip_seconds', 'video_model']
    needsKey = true
  } else if (method === 'POST' && path === 'projects') {
    allowed = ['settings']
  } else if (method === 'PATCH' && project) {
    allowed = ['settings', 'story', 'scenes', 'assets', 'shots']
  } else if (method === 'POST' && op) {
    allowed = op === 'actions' ? ['action', 'ids', 'instruction', 'skip_missing'] : ['action', 'ids']
    needsKey = true
  } else if (method === 'GET' && (project || path === 'projects' || /^jobs\/[0-9a-f]{32}$/.test(path))) {
    url += `?${owner}`
  } else {
    return fail(404, 'Not found')
  }

  if (allowed) {
    let key: string | undefined
    if (needsKey) {
      try {
        key = await getDesignAgentApiKey(req)
      } catch (e) {
        if (e instanceof Response) return fail(e.status, await e.text())
        throw e
      }
    }
    const input = await req.json().catch(() => null)
    if (!input || typeof input !== 'object') return fail(400, 'Invalid request')
    body = { ...pick(input as Body, allowed), owner: user.userId, ...(key ? { muapi_key: key } : {}) }
  }

  try {
    const res = await fetch(url, { method, headers, cache: 'no-store', body: body && JSON.stringify(body), signal: AbortSignal.timeout(25_000) })
    const data = await res.json()
    if (!res.ok) return fail(res.status, typeof data.detail === 'string' ? data.detail : 'AI Micro Drama request failed')
    const { video_path, ...rest } = data
    return NextResponse.json(absolute(video_path ? { ...rest, video_url: `${base}${video_path}` } : rest, base), { status: res.status })
  } catch {
    return fail(502, 'The AI Micro Drama server did not answer. Try again in a moment.')
  }
}

export const GET = handle
export const POST = handle
export const PATCH = handle
