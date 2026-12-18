import { NextRequest, NextResponse } from 'next/server'
import { checkAccount, UploadPostError } from '@/src/server/uploadPost'
import { rateLimit, rateLimit429 } from '../../../../../lib/rateLimit'
import { requireMotionStudioUser } from '../../lib/auth'
import { deletePublishAccount, loadPublishAccount, maskKey, savePublishAccount } from '../../lib/publishAccount'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** GET: whether this account has its own Upload-Post key saved, the key masked, the profile and its connected platforms. */
export async function GET(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  try {
    const acc = await loadPublishAccount(user.userId)
    if (!acc) return NextResponse.json({ configured: false })
    let connected: string[] | null = null
    try {
      connected = (await checkAccount(fetch, acc.key, acc.user)).connected
    } catch {
      connected = null
    }
    return NextResponse.json({ configured: true, masked: maskKey(acc.key), user: acc.user, connected, updatedAt: acc.updatedAt })
  } catch {
    return NextResponse.json({ configured: false, error: 'The saved account could not be read' }, { status: 503 })
  }
}

/** POST { apiKey, user }: check the key and profile with Upload-Post, then save them (the key encrypted). */
export async function POST(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  const limit = rateLimit(`motion-studio-publish-account:${user.userId}`, { windowMs: 10 * 60_000, max: 20 })
  if (!limit.allowed) return rateLimit429(limit.retryAfterMs)
  let apiKey = ''
  let profile = ''
  try {
    const body = await req.json()
    apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : ''
    profile = typeof body?.user === 'string' ? body.user.trim() : ''
  } catch {
    // validated below
  }
  if (apiKey.length < 8 || apiKey.length > 2000 || /\s/.test(apiKey)) return NextResponse.json({ error: 'Paste the Upload-Post API key', code: 'BAD_KEY' }, { status: 400 })
  if (!/^[\w.@-]{1,100}$/.test(profile)) return NextResponse.json({ error: 'Give the Upload-Post profile name', code: 'BAD_PROFILE' }, { status: 400 })
  let connected: string[]
  try {
    connected = (await checkAccount(fetch, apiKey, profile)).connected
  } catch (err) {
    if (err instanceof UploadPostError && (err.kind === 'auth' || err.kind === 'validation' || err.kind === 'forbidden')) {
      return NextResponse.json({ error: err.kind === 'auth' ? 'Upload-Post did not accept this key' : err.message, code: 'UPLOAD_POST_REFUSED' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Upload-Post did not answer; try again', code: 'UPLOAD_POST_UNAVAILABLE' }, { status: 502 })
  }
  try {
    await savePublishAccount(user.userId, apiKey, profile)
  } catch {
    return NextResponse.json({ error: 'The account could not be saved', code: 'SAVE_FAILED' }, { status: 503 })
  }
  return NextResponse.json({ configured: true, masked: maskKey(apiKey), user: profile, connected })
}

/** DELETE: forget this account's Upload-Post key. */
export async function DELETE(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  try {
    await deletePublishAccount(user.userId)
    return NextResponse.json({ configured: false })
  } catch {
    return NextResponse.json({ error: 'The account could not be removed' }, { status: 503 })
  }
}
