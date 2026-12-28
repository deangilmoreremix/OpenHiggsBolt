import { headers } from 'next/headers'
import { explainUnavailable } from '@/src/lib/landingPages/server/publicAccess.js'

export const dynamic = 'force-dynamic'

/**
 * Shown (HTTP 404, noindex) when /p/<page> cannot be opened. A page that is scheduled or has ended says so in plain words;
 * private, unpublished and unknown pages all look the same, so nothing leaks about which exist.
 */
export default async function PageNotAvailable() {
  let reason = ''
  let message = ''
  try {
    const path = (await headers()).get('x-pathname') || ''
    const m = /^\/p\/([^/]+)\/?$/.exec(path)
    if (m) {
      const { createServerClient } = await import('@/lib/supabase')
      const why = await explainUnavailable(createServerClient(), decodeURIComponent(m[1]))
      reason = why.reason
      message = why.message
    }
  } catch {
    reason = ''
  }
  const title = reason === 'scheduled' ? 'This page is not live yet' : reason === 'expired' ? 'This page has ended' : 'Page not found'
  const body = reason === 'scheduled' ? 'It has been scheduled and will be available soon. Please check back later.' : reason === 'expired' ? message : 'This page is not available.'
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        <p className="mt-3 text-base text-slate-600">{body}</p>
      </div>
    </main>
  )
}
