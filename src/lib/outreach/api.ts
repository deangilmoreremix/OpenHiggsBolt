/** Browser client for /api/outreach (Clerk session cookie). A 403 PAYMENT_REQUIRED sets `paymentRequired` on the error. */
import type { Recipient, RecipientStatus } from './merge'

export type Campaign = { id: string; name: string; video_url: string | null; subject: string; body: string; created_at: string; updated_at: string; recipient_count?: number }

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/outreach/campaigns${path}`, {
    method: init.method || 'GET',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(20_000),
    headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const paymentRequired = res.status === 403 && data?.error === 'PAYMENT_REQUIRED'
    const message = res.status === 401 ? 'Sign in to use Video Outreach' : paymentRequired ? 'Video Outreach is sold separately' : data?.error || `Request failed (${res.status})`
    throw Object.assign(new Error(message), { status: res.status, paymentRequired })
  }
  return data as T
}

export const outreachApi = {
  list: async () => (await call<{ campaigns: Campaign[] }>('')).campaigns,
  create: async (input: Partial<Campaign>) => (await call<{ campaign: Campaign }>('', { method: 'POST', body: input })).campaign,
  get: (id: string) => call<{ campaign: Campaign; recipients: Recipient[] }>(`/${id}`),
  update: async (id: string, patch: Partial<Pick<Campaign, 'name' | 'video_url' | 'subject' | 'body'>>) => (await call<{ campaign: Campaign }>(`/${id}`, { method: 'PATCH', body: patch })).campaign,
  remove: (id: string) => call(`/${id}`, { method: 'DELETE' }),
  addRecipients: async (id: string, recipients: { fields: Record<string, string>; video_url?: string }[]) => (await call<{ recipients: Recipient[] }>(`/${id}/recipients`, { method: 'POST', body: { recipients } })).recipients,
  updateRecipient: async (id: string, recipientId: string, patch: { status?: RecipientStatus; video_url?: string | null }) => (await call<{ recipient: Recipient }>(`/${id}/recipients`, { method: 'PATCH', body: { recipientId, ...patch } })).recipient,
  removeRecipient: (id: string, recipientId: string) => call(`/${id}/recipients`, { method: 'DELETE', body: { recipientId } }),
}
