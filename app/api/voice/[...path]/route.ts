import type { NextRequest } from 'next/server'
import { requireMotionStudioUser } from '@/app/api/motion-studio/lib/auth'
import { createVoiceStudio } from '@/src/lib/voiceStudio/core.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Voice Studio (docs/features/studio/voice-studio.md). Customers need SmartVideo GO access; the Beam worker signs its own requests. */
async function handle(req: NextRequest) {
  try {
    const studio = createVoiceStudio({ app: 'go' })
    if (studio.isWorker(req)) return await studio.worker(req)
    const user = await requireMotionStudioUser(req)
    if (!user.ok) return user.response
    return await studio.customer(req, user.userId)
  } catch (e) {
    console.error('[voice-studio route]', e instanceof Error ? e.message : e)
    return Response.json({ detail: 'Voice Studio had a problem. Try again in a moment.' }, { status: 500 })
  }
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const DELETE = handle
