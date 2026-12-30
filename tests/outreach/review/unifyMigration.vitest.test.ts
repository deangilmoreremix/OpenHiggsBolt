// The one-time copy is additive and idempotent: checked on the SQL text (nothing is applied here).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
const sql = readFileSync(new URL('../../../supabase/migrations/20261229090000_unify_outreach_approval_stores.sql', import.meta.url), 'utf8')
const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n').toLowerCase()
describe('20261229090000_unify_outreach_approval_stores.sql', () => {
  it('only inserts, and every insert is "on conflict do nothing"', () => {
    expect((code.match(/insert into/g) || []).length).toBe(2)
    expect((code.match(/on conflict \(clerk_user_id, campaign_id, contact_id\) do nothing/g) || []).length).toBe(2)
    for (const bad of ['drop ', 'alter ', 'delete ', 'truncate', 'update ', 'create ', 'grant ', 'revoke ', 'disable row level', 'policy']) expect(code).not.toContain(bad)
  })
  it('keeps the owner of every copied row and skips a missing old table', () => {
    expect(code).toContain('r.clerk_user_id,'); expect(code).toContain('b.clerk_user_id,')
    expect(code.match(/to_regclass\('public\.outreach_(prospect_reviews|business_profiles)'\) is not null/g)).toHaveLength(2)
  })
  it('uses the same id rules as approvalContract.js', () => {
    expect(code).toContain("'h' || encode(sha256(convert_to(r.contact_key, 'utf8')), 'hex')")
    expect(code).toContain("'b' || encode(sha256(convert_to(b.business_key, 'utf8')), 'hex')")
    expect(code).toContain("'ohb_business'"); expect(code).toContain("left(encode(sha256(convert_to(r.campaign_key, 'utf8')), 'hex'), 40)")
  })
})
