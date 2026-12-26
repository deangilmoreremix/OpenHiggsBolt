import { NextResponse } from 'next/server'
import { getOpenAiKeyForUser } from '@/src/lib/openaiKeyServer'
import { maskKey, pushKeyToPod, readPodKey, removePodKey, type KeyView } from '@/src/lib/smartsalesKeySync'
import { authorizeSmartSales, mintToken, noStore } from '@/src/lib/smartsalesServer'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Advanced AI key connection (Phase 6). The customer's OpenAI key is already saved (encrypted) in SmartVideo API settings, so the
 * studio never asks for it again:
 *   GET    → masked status of the key the pod holds + whether a SmartVideo key is saved (masked). Reads only.
 *   POST   → { consent: true } pushes the SmartVideo key server-to-pod with a short-lived `smartsales-key` token (replaces any key).
 *   DELETE → removes the key from the pod (the SmartVideo key is untouched).
 * Same gate as the session route (Clerk sign-in + verified email; SmartSales AI is free). The response never contains a key or a token.
 */
async function localState(): Promise<{ key: string | null; saved: boolean; mask: string | null }> {
  const key = await getOpenAiKeyForUser()
  return { key, saved: Boolean(key), mask: maskKey(key) }
}

const reply = (v: Omit<KeyView, 'smartvideoKeySaved' | 'smartvideoMask'>, saved: boolean, mask: string | null, status = 200) =>
  NextResponse.json({ ...v, smartvideoKeySaved: saved, smartvideoMask: mask } satisfies KeyView, { status, headers: noStore })

export async function GET() {
  const gate = await authorizeSmartSales()
  if (!gate.ok) return gate.response
  const { caller } = gate
  const local = await localState()
  const pod = await readPodKey({ origin: caller.origin, token: mintToken(caller, 'key') })
  return reply(pod, local.saved, local.mask)
}

export async function POST(request: Request) {
  const gate = await authorizeSmartSales()
  if (!gate.ok) return gate.response
  const { caller } = gate

  let consent = false
  try { consent = (await request.json())?.consent === true } catch { consent = false }
  if (!consent) return NextResponse.json({ error: 'consent_required' }, { status: 400, headers: noStore })

  const local = await localState()
  if (!local.key) return NextResponse.json({ error: 'no_smartvideo_key' }, { status: 409, headers: noStore })

  const token = mintToken(caller, 'key')
  const before = await readPodKey({ origin: caller.origin, token })
  const pod = await pushKeyToPod({ origin: caller.origin, token, key: local.key, previousMask: before.status === 'connected' || before.status === 'invalid' ? before.mask : null })
  return reply(pod, local.saved, local.mask)
}

export async function DELETE() {
  const gate = await authorizeSmartSales()
  if (!gate.ok) return gate.response
  const { caller } = gate
  const pod = await removePodKey({ origin: caller.origin, token: mintToken(caller, 'key') })
  const local = await localState()
  return reply(pod, local.saved, local.mask)
}
