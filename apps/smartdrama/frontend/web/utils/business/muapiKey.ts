import type { ApiEnvelope } from '~/types/business-api'
import { request } from '~/utils/api'
import { unwrap } from '~/utils/business/shared'

/** The key is write only: the server reports whether one is saved, never its value. */
export interface MuapiKeyStatus {
  configured: boolean
  updatedAt?: string | null
}

const BASE = '/api/user/muapi-key'

export async function muapiKeyStatus(): Promise<MuapiKeyStatus> {
  return unwrap(await request.get<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/status`))
}

export async function muapiKeySave(apiKey: string): Promise<MuapiKeyStatus> {
  return unwrap(await request.post<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/save`, { apiKey }))
}

export async function muapiKeyRemove(): Promise<MuapiKeyStatus> {
  return unwrap(await request.post<ApiEnvelope<MuapiKeyStatus>>(`${BASE}/remove`, {}))
}
