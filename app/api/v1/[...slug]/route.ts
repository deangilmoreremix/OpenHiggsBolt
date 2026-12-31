import { NextRequest, NextResponse } from 'next/server'
import { getMuApiKeyFromRequest } from '../lib/auth'
import { requireApiEntitlement, entitlementForbiddenResponse } from '@/access/apiRequireEntitlement'
import { ENTITLEMENTS } from '@/access/entitlements'
import { safeApiJson } from '@/lib/safeApiResponse'

export const dynamic = "force-dynamic";

const GENERATION_GET_PATTERNS = [
  /\/gpt-image-2$/,
  /\/text-to-video$/,
  /\/image-generation$/,
  /\/video-generation$/,
  /\/predictions\/[^/]+\/result$/,
]

function isGenerationGet(path: string): boolean {
  return GENERATION_GET_PATTERNS.some((re) => re.test(path))
}

const BASE = 'https://api.muapi.ai/api/v1'

function isDevBypass(req: NextRequest): boolean {
  if (process.env.NODE_ENV === 'production') return false
  return req.cookies.get('__e2e_auth_bypass')?.value === '1'
}

/** Pass MuAPI's Retry-After on, so a 429 tells the studio how long to wait. */
function retryAfterHeaders(res: Response): HeadersInit | undefined {
  const value = res.headers.get('retry-after')
  return value ? { 'Retry-After': value } : undefined
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  const path = '/' + (slug || []).join('/')

  if (isGenerationGet(path) && !isDevBypass(req)) {
    const entitlementCheck = await requireApiEntitlement(ENTITLEMENTS.SMARTVIDEO_GO);
    if (!entitlementCheck.allowed) {
      if (entitlementCheck.status === 401) {
        return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
      }
      return entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO);
    }
  }

  try {
    let key: string
    try {
      key = await getMuApiKeyFromRequest(req)
    } catch {
      return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 })
    }
    if (!key) {
      return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 })
    }
    const { searchParams } = new URL(req.url)
    const qs = searchParams.toString()
    const url = `${BASE}${path}${qs ? `?${qs}` : ''}`
    const res = await fetch(url, {
      headers: { 'x-api-key': key },
      signal: AbortSignal.timeout(60000),
    })
    const data = await safeApiJson(res)
    return NextResponse.json(data, { status: res.status, headers: retryAfterHeaders(res) })
  } catch (err: any) {
    const status = err instanceof Response ? err.status : 500
    const message = status === 401 ? 'Unauthorized' : status === 400 ? err.message : 'Internal server error'
    return NextResponse.json({ error: message }, { status })
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  const path = '/' + (slug || []).join('/')

  if (!isDevBypass(req)) {
    const entitlementCheck = await requireApiEntitlement(ENTITLEMENTS.SMARTVIDEO_GO);
    if (!entitlementCheck.allowed) {
      if (entitlementCheck.status === 401) {
        return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 });
      }
      return entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO);
    }
  }

  try {
    let key: string
    try {
      key = await getMuApiKeyFromRequest(req)
    } catch {
      return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 })
    }
    if (!key) {
      return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 })
    }
    const contentType = req.headers.get('content-type') || ''
    let body: any
    if (contentType.includes('multipart/form-data')) {
      body = await req.formData()
    } else {
      body = await req.json().catch(() => ({}))
    }
    const isJson = !contentType.includes('multipart/form-data')
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: {
        'x-api-key': key,
        ...(isJson ? { 'content-type': 'application/json' } : {}),
      },
      body: isJson ? JSON.stringify(body) : body,
      signal: AbortSignal.timeout(120000),
    })
    const data = await safeApiJson(res)
    return NextResponse.json(data, { status: res.status, headers: retryAfterHeaders(res) })
  } catch (err: any) {
    const status = err instanceof Response ? err.status : 500
    const message = status === 401 ? 'Unauthorized' : status === 400 ? err.message : 'Internal server error'
    return NextResponse.json({ error: message }, { status })
  }
}

/**
 * DELETE/PATCH are only for MuAPI's connected-social-account management
 * (`/social/ext/accounts/{id}` and `/social/accounts/{id}`): disconnect and rename.
 * Everything else stays GET/POST. Same auth + entitlement as POST.
 */
const ACCOUNT_MGMT = /^\/social\/(ext\/)?accounts\/[A-Za-z0-9_-]+$/

async function forwardAccountMgmt(req: NextRequest, params: Promise<{ slug: string[] }>, method: 'DELETE' | 'PATCH') {
  const { slug } = await params
  const path = '/' + (slug || []).join('/')
  if (!ACCOUNT_MGMT.test(path)) {
    return NextResponse.json({ error: 'Method not allowed' }, { status: 405 })
  }
  if (!isDevBypass(req)) {
    const entitlementCheck = await requireApiEntitlement(ENTITLEMENTS.SMARTVIDEO_GO)
    if (!entitlementCheck.allowed) {
      if (entitlementCheck.status === 401) {
        return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
      }
      return entitlementForbiddenResponse(ENTITLEMENTS.SMARTVIDEO_GO)
    }
  }
  try {
    let key: string
    try {
      key = await getMuApiKeyFromRequest(req)
    } catch {
      return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 })
    }
    if (!key) return NextResponse.json({ error: 'Unauthorized: Missing API key' }, { status: 401 })
    const { searchParams } = new URL(req.url)
    const qs = searchParams.toString()
    const body = method === 'PATCH' ? await req.json().catch(() => ({})) : undefined
    const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ''}`, {
      method,
      headers: { 'x-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60000),
    })
    const data = await safeApiJson(res)
    return NextResponse.json(data, { status: res.status, headers: retryAfterHeaders(res) })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
  return forwardAccountMgmt(req, params, 'DELETE')
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ slug: string[] }> }) {
  return forwardAccountMgmt(req, params, 'PATCH')
}
