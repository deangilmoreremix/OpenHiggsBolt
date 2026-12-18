/** Pure helpers for Video Outreach: merge tags, mail links, CSV in/out. Unit tested. */
import { parseCsv, guessMapping, buildContacts } from '@/src/lib/landingPages/csv.js'

export const MERGE_TAGS = ['firstname', 'lastname', 'company', 'role', 'city', 'video_link'] as const
export const RECIPIENT_STATUSES = ['draft', 'ready', 'sent', 'replied'] as const
export type RecipientStatus = (typeof RECIPIENT_STATUSES)[number]
export const MAX_RECIPIENTS_PER_IMPORT = 500
export const MAX_RECIPIENTS_PER_CAMPAIGN = 2000

export type Recipient = {
  id: string
  campaign_id: string
  fields: Record<string, string>
  video_url: string | null
  status: RecipientStatus
  created_at: string
}

export const DEFAULT_SUBJECT = 'A quick video for {{company}}'
export const DEFAULT_BODY = `Hi {{firstname}},

I recorded a short video for {{company}}: {{video_link}}

Worth a quick look? Reply and tell me what you think.`

/** Replace {{tag}} with the recipient's value; a missing value becomes an empty string (never "undefined"). */
export function renderTemplate(template: string, vars: Record<string, string | undefined>): string {
  return String(template ?? '').replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_, key: string) => vars[key.toLowerCase()] ?? '')
}

/** The link a recipient gets: their own video when set, else the campaign's video. */
export function videoLinkFor(recipient: Pick<Recipient, 'video_url'>, campaignVideo: string | null | undefined): string {
  return recipient.video_url || campaignVideo || ''
}

export function renderMessage(
  campaign: { subject: string; body: string; video_url: string | null },
  recipient: Pick<Recipient, 'fields' | 'video_url'>,
) {
  const vars = { ...recipient.fields, video_link: videoLinkFor(recipient, campaign.video_url) }
  return { to: recipient.fields.email || '', subject: renderTemplate(campaign.subject, vars), body: renderTemplate(campaign.body, vars) }
}

export function mailtoUrl(message: { to: string; subject: string; body: string }): string {
  return `mailto:${encodeURIComponent(message.to)}?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.body)}`
}

/** Messages that cannot go out yet: no address, or {{video_link}} is in the body but there is no video. */
export function problemsFor(campaign: { subject: string; body: string; video_url: string | null }, recipient: Pick<Recipient, 'fields' | 'video_url'>): string[] {
  const out: string[] = []
  if (!recipient.fields.email) out.push('No email address')
  if (/\{\{\s*video_link\s*\}\}/i.test(campaign.body) && !videoLinkFor(recipient, campaign.video_url)) out.push('No video link')
  return out
}

/** Parse pasted/uploaded CSV text into recipient field sets, skipping duplicates and bad rows. */
export function recipientsFromCsv(text: string, existingEmails: Iterable<string> = []) {
  const { headers, rows } = parseCsv(text)
  if (!headers.length || !rows.length) return { recipients: [] as { fields: Record<string, string> }[], skipped: [{ line: 1, reason: 'no rows' }] }
  const mapping = guessMapping(headers)
  if (!mapping.includes('email')) return { recipients: [], skipped: [{ line: 1, reason: 'no email column' }] }
  const { contacts, skipped } = buildContacts(rows, mapping, {
    existing: new Set([...existingEmails].map((e) => e.toLowerCase())),
    limit: MAX_RECIPIENTS_PER_IMPORT,
  })
  return { recipients: contacts as { fields: Record<string, string> }[], skipped: skipped as { line: number; reason: string }[] }
}

const cell = (value: string) => {
  let s = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // neutralize spreadsheet formulas
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** A mail-merge CSV (to, subject, body, video_link, status) any email tool can import. */
export function exportMergeCsv(
  campaign: { subject: string; body: string; video_url: string | null },
  recipients: Pick<Recipient, 'fields' | 'video_url' | 'status'>[],
): string {
  const lines = [['email', 'firstname', 'company', 'subject', 'body', 'video_link', 'status'].join(',')]
  for (const r of recipients) {
    const m = renderMessage(campaign, r)
    lines.push([r.fields.email, r.fields.firstname, r.fields.company, m.subject, m.body, videoLinkFor(r, campaign.video_url), r.status].map((v) => cell(v ?? '')).join(','))
  }
  return lines.join('\r\n')
}
