import { decryptMuapiKey, encryptMuapiKey } from '@/src/lib/muapiKeyCrypto'

/** An account's own Upload-Post key and profile (table motion_publish_accounts, service role only). */
export interface PublishAccount { key: string; user: string; updatedAt: string | null }

const table = async () => {
  const { getSupabaseAdmin } = await import('@/src/lib/supabaseServer')
  return getSupabaseAdmin().from('motion_publish_accounts')
}

export async function loadPublishAccount(userId: string): Promise<PublishAccount | null> {
  const { data } = await (await table()).select('upload_post_key, upload_post_user, updated_at').eq('clerk_user_id', userId).maybeSingle()
  const key = data?.upload_post_key ? decryptMuapiKey(data.upload_post_key) : null
  return key && data?.upload_post_user ? { key, user: data.upload_post_user, updatedAt: data.updated_at ?? null } : null
}

export async function savePublishAccount(userId: string, key: string, user: string): Promise<void> {
  const { error } = await (await table()).upsert({ clerk_user_id: userId, upload_post_key: encryptMuapiKey(key), upload_post_user: user, updated_at: new Date().toISOString() }, { onConflict: 'clerk_user_id' })
  if (error) throw new Error(error.message)
}

export async function deletePublishAccount(userId: string): Promise<void> {
  const { error } = await (await table()).delete().eq('clerk_user_id', userId)
  if (error) throw new Error(error.message)
}

/** The first characters of a key, the rest hidden; the full key never goes back to the browser. */
export const maskKey = (key: string): string => (key.length > 8 ? `${key.slice(0, 6)}••••••••` : '••••••••')
