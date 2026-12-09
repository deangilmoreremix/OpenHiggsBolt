/** Video Outreach data layer. Every query is scoped to the Clerk user; browser input is validated here. */
import { HttpError } from '@/src/lib/landingPages/server/pages.js'
import { CONTACT_FIELDS } from '@/src/lib/landingPages/csv.js'
import { RECIPIENT_STATUSES, MAX_RECIPIENTS_PER_IMPORT, MAX_RECIPIENTS_PER_CAMPAIGN } from './merge'

type Db = any // Supabase service-role client; the project does not generate table types.

const CAMPAIGN_COLUMNS = 'id, name, video_url, subject, body, created_at, updated_at'
const RECIPIENT_COLUMNS = 'id, campaign_id, fields, video_url, status, created_at'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const bad = (code: string, message: string) => new HttpError(400, code, message)
const dbFail = (error: { message: string } | null, fallback?: string) => { if (error) throw new HttpError(500, 'DB_ERROR', fallback || error.message) }
const httpsOrNull = (v: unknown) => {
  if (v == null || v === '') return null
  if (typeof v !== 'string' || v.length > 2048 || !/^https:\/\/\S+$/i.test(v)) throw bad('BAD_VIDEO_URL', 'The video needs an https link')
  return v
}
export const validId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
const notFound = () => new HttpError(404, 'NOT_FOUND', 'Not found')
const text = (v: unknown, max: number) => String(v ?? '').slice(0, max)

export async function listCampaigns(db: Db, userId: string) {
  const { data, error } = await db.from('outreach_campaigns').select(`${CAMPAIGN_COLUMNS}, outreach_recipients(count)`)
    .eq('clerk_user_id', userId).order('updated_at', { ascending: false }).limit(200)
  dbFail(error, 'Could not load your campaigns')
  return (data || []).map((c: any) => ({ ...c, recipient_count: c.outreach_recipients?.[0]?.count ?? 0, outreach_recipients: undefined }))
}

export async function getCampaign(db: Db, userId: string, id: string) {
  if (!validId(id)) throw notFound()
  const { data, error } = await db.from('outreach_campaigns').select(CAMPAIGN_COLUMNS).eq('id', id).eq('clerk_user_id', userId).maybeSingle()
  dbFail(error)
  if (!data) throw notFound()
  const rec = await db.from('outreach_recipients').select(RECIPIENT_COLUMNS).eq('campaign_id', id).eq('clerk_user_id', userId).order('created_at').limit(MAX_RECIPIENTS_PER_CAMPAIGN)
  dbFail(rec.error, 'Could not load recipients')
  return { campaign: data, recipients: rec.data || [] }
}

export async function createCampaign(db: Db, userId: string, input: Record<string, unknown>) {
  const row = {
    clerk_user_id: userId,
    name: text(input.name, 200).trim() || 'Untitled campaign',
    video_url: httpsOrNull(input.video_url),
    subject: text(input.subject, 300),
    body: text(input.body, 8000),
  }
  const { data, error } = await db.from('outreach_campaigns').insert(row).select(CAMPAIGN_COLUMNS).single()
  dbFail(error, 'Could not create the campaign')
  return data
}

export async function updateCampaign(db: Db, userId: string, id: string, patch: Record<string, unknown>) {
  if (!validId(id)) throw notFound()
  const row: Record<string, unknown> = {}
  if ('name' in patch) row.name = text(patch.name, 200).trim() || 'Untitled campaign'
  if ('video_url' in patch) row.video_url = httpsOrNull(patch.video_url)
  if ('subject' in patch) row.subject = text(patch.subject, 300)
  if ('body' in patch) row.body = text(patch.body, 8000)
  if (!Object.keys(row).length) throw bad('NOTHING_TO_UPDATE', 'Nothing to update')
  row.updated_at = new Date().toISOString()
  const { data, error } = await db.from('outreach_campaigns').update(row).eq('id', id).eq('clerk_user_id', userId).select(CAMPAIGN_COLUMNS).maybeSingle()
  dbFail(error, 'Could not save the campaign')
  if (!data) throw notFound()
  return data
}

export async function deleteCampaign(db: Db, userId: string, id: string) {
  if (!validId(id)) throw notFound()
  const { error } = await db.from('outreach_campaigns').delete().eq('id', id).eq('clerk_user_id', userId)
  dbFail(error, 'Could not delete the campaign')
}

const cleanFields = (input: unknown) => {
  const out: Record<string, string> = {}
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const key of CONTACT_FIELDS as readonly string[]) {
      const v = String((input as Record<string, unknown>)[key] ?? '').trim().slice(0, 200)
      if (v) out[key] = v
    }
  }
  return out
}

async function ownCampaign(db: Db, userId: string, id: string) {
  if (!validId(id)) throw notFound()
  const { data, error } = await db.from('outreach_campaigns').select('id').eq('id', id).eq('clerk_user_id', userId).maybeSingle()
  dbFail(error)
  if (!data) throw notFound()
}

export async function addRecipients(db: Db, userId: string, campaignId: string, list: unknown) {
  await ownCampaign(db, userId, campaignId)
  if (!Array.isArray(list) || !list.length) throw bad('NO_RECIPIENTS', 'Send at least one recipient')
  if (list.length > MAX_RECIPIENTS_PER_IMPORT) throw bad('TOO_MANY', `At most ${MAX_RECIPIENTS_PER_IMPORT} recipients per import`)
  const rows = list.map((r: any) => ({ campaign_id: campaignId, clerk_user_id: userId, fields: cleanFields(r?.fields), video_url: httpsOrNull(r?.video_url), status: 'draft' }))
    .filter((r) => r.fields.email)
  if (!rows.length) throw bad('NO_EMAIL', 'Every recipient needs an email address')
  // A campaign is loaded whole, so its size is capped here rather than silently truncated on read.
  const { count, error: countError } = await db.from('outreach_recipients').select('id', { count: 'exact', head: true }).eq('campaign_id', campaignId).eq('clerk_user_id', userId)
  dbFail(countError, 'Could not check the campaign size')
  if ((count ?? 0) + rows.length > MAX_RECIPIENTS_PER_CAMPAIGN) throw bad('CAMPAIGN_FULL', `A campaign holds at most ${MAX_RECIPIENTS_PER_CAMPAIGN} recipients`)
  const { data, error } = await db.from('outreach_recipients').insert(rows).select(RECIPIENT_COLUMNS)
  dbFail(error, 'Could not add recipients')
  return data || []
}

export async function updateRecipient(db: Db, userId: string, campaignId: string, recipientId: unknown, patch: Record<string, unknown>) {
  if (!validId(campaignId) || !validId(recipientId)) throw notFound()
  const row: Record<string, unknown> = {}
  if ('status' in patch) {
    if (!(RECIPIENT_STATUSES as readonly string[]).includes(String(patch.status))) throw bad('BAD_STATUS', 'Unknown status')
    row.status = patch.status
  }
  if ('video_url' in patch) row.video_url = httpsOrNull(patch.video_url)
  if ('fields' in patch) row.fields = cleanFields(patch.fields)
  if (!Object.keys(row).length) throw bad('NOTHING_TO_UPDATE', 'Nothing to update')
  const { data, error } = await db.from('outreach_recipients').update(row).eq('id', recipientId).eq('campaign_id', campaignId).eq('clerk_user_id', userId).select(RECIPIENT_COLUMNS).maybeSingle()
  dbFail(error, 'Could not save the recipient')
  if (!data) throw notFound()
  return data
}

export async function deleteRecipient(db: Db, userId: string, campaignId: string, recipientId: unknown) {
  if (!validId(campaignId) || !validId(recipientId)) throw notFound()
  const { error } = await db.from('outreach_recipients').delete().eq('id', recipientId).eq('campaign_id', campaignId).eq('clerk_user_id', userId)
  dbFail(error, 'Could not remove the recipient')
}
