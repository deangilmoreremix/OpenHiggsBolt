import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { createClerkTokenSupplier } from './supabaseToken'

function env(name: string, fallback = '') {
  return (process.env as Record<string, string | undefined>)[name] ?? fallback
}

let browserSingleton: SupabaseClient | undefined

function getBrowserClient(): SupabaseClient {
  if (browserSingleton) return browserSingleton

  // Reference NEXT_PUBLIC_* as literal `process.env.NAME` expressions. Next.js
  // only inlines them into the browser bundle when written this way; going
  // through `env(name)` leaves `process.env` empty in the browser and this
  // client then throws on every signed-in page (see regression test).
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable'
    )
  }

  // Signed-in requests carry the verified Supabase token (minted from the Clerk session) so RLS sees the user; signed out, or
  // while Clerk is not ready, supabase-js falls back to the anon key. `accessToken` also feeds Realtime. This client has no
  // `.auth` (nothing uses it: sign-in is Clerk's).
  browserSingleton = createClient(url, key, { accessToken: createClerkTokenSupplier() })
  return browserSingleton
}

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop: string | symbol) {
    return Reflect.get(getBrowserClient(), prop)
  },
}) as SupabaseClient

export function createServerClient(): SupabaseClient {
  const url = env('SUPABASE_URL') || env('NEXT_PUBLIC_SUPABASE_URL') || ''
  const key = env('SUPABASE_SERVICE_ROLE_KEY') || ''

  if (!url || !key) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable'
    )
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

export async function mirrorUrlToStorage(
  url: string,
  filename: string,
  folder: string
): Promise<string> {
  const client = createServerClient()

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${url}: ${response.status} ${response.statusText}`
    )
  }

  const blob = await response.blob()
  const path = `${folder}/${filename}`

  const { error } = await client.storage.from('brand-assets').upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'application/octet-stream',
  })

  if (error) throw error

  const { data } = client.storage.from('brand-assets').getPublicUrl(path)
  return data.publicUrl
}
