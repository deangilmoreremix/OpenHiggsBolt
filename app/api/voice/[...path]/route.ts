import type { NextRequest } from 'next/server'
import { requireMotionStudioUser } from '@/app/api/motion-studio/lib/auth'
import { createVoiceStudio } from '@/src/lib/voiceStudio/core.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Voice Studio (docs/features/studio/voice-studio.md). Customers need SmartVideo GO access; the Beam worker signs its own requests. */
async function handle(req: NextRequest) {
  const studio = createVoiceStudio({ app: 'go' })
  if (studio.isWorker(req)) return studio.worker(req)
  const user = await requireMotionStudioUser(req)
  if (!user.ok) return user.response
  return studio.customer(req, user.userId)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const DELETE = handle
