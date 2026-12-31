import type { ApiEnvelope } from '~/types/business-api'
import { request } from '~/utils/api'
import { unwrap } from '~/utils/business/shared'

/** The key is write only: the server reports whether one is saved, never its value. */
export interface MuapiKeyStatus {
  configured: boolean
  updatedAt?: string | null
  /** The key comes from the site the user signed in through, and is changed there. */
  fromSite?: boolean
}

const BASE = '/api/user/muapi-key'

export async function muapiKeyStatus(): Promise<MuapiKeyStatus> {
  return unwrap(await request.get<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/status`))
}

/** Ask the server to re-read the key saved on the user's site. */
export async function muapiKeySync(clerkToken: string): Promise<MuapiKeyStatus> {
  return unwrap(await request.post<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/sync`, {}, { headers: { 'X-Clerk-Token': clerkToken } }))
}

export async function muapiKeySave(apiKey: string): Promise<MuapiKeyStatus> {
  return unwrap(await request.post<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/save`, { apiKey }))
}

export async function muapiKeyRemove(): Promise<MuapiKeyStatus> {
  return unwrap(await request.post<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/remove`, {}))
}
