import { NextRequest, NextResponse } from 'next/server'
import { uploadStatus } from '@/src/server/uploadPost'
import { requireMotionStudioUser } from '../../lib/auth'
import { loadPublishAccount } from '../../lib/publishAccount'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** GET ?requestId=: where a post stands on each platform, read with the account's own key. */
export async function GET(req: NextRequest) {
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  const requestId = req.nextUrl.searchParams.get('requestId') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return NextResponse.json({ error: 'Bad request id' }, { status: 400 })
  const acc = await loadPublishAccount(user.userId).catch(() => null)
  if (!acc) return NextResponse.json({ error: 'Add your Upload-Post key first', code: 'NO_ACCOUNT' }, { status: 400 })
  try {
    return NextResponse.json(await uploadStatus(fetch, acc.key, requestId))
  } catch {
    // A status that cannot be read is not a failure: the post may still be publishing.
    return NextResponse.json({ status: 'unknown', completed: 0, total: null, results: [] })
  }
}
