// @vitest-environment node
// Task 07 fixes: lead counts come ONLY from the server path (service role, after the lead is stored). No OHB client path may record
// a `lead` event through the anon-executable `record_page_event` (the hardening SQL removes that kind for anon).
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { NextRequest } from 'next/server'
import { recordPageEvent, PAGE_EVENT_KINDS } from '../../../../apps/video-outreach/src/lib/landingPages/client.js'

const ROOT = join(__dirname, '../../../..')
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.next', '__tests__', 'dist'].includes(name) || name.startsWith('.')) continue
    const p = join(dir, name); const s = statSync(p)
    if (s.isDirectory()) sources(p, out)
    else if (/\.(js|jsx|ts|tsx|mjs)$/.test(name) && !/\.test\./.test(name)) out.push(p)
  }
  return out
}

describe('no OHB client path records a lead through the anon record_page_event RPC', () => {
  it('the browser helper of the studio sub-app refuses a lead kind and sends nothing', async () => {
    expect(PAGE_EVENT_KINDS).not.toContain('lead')
    const fetchImpl = vi.fn(async () => new Response('{}'))
    await recordPageEvent('Page12345A', { kind: 'lead', contactId: 'c1' }, { url: 'https://x.supabase.co', key: 'anon', fetchImpl })
    expect(fetchImpl).not.toHaveBeenCalled()
    await recordPageEvent('Page12345A', { kind: 'view', contactId: 'c1' }, { url: 'https://x.supabase.co', key: 'anon', fetchImpl })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(JSON.parse((fetchImpl.mock.calls[0] as any)[1].body).kind).toBe('view')
  })

  it('the only OHB code that names the anon record_page_event function is that guarded helper', () => {
    const hits = [...sources(join(ROOT, 'src')), ...sources(join(ROOT, 'app')), ...sources(join(ROOT, 'apps')), ...sources(join(ROOT, 'lib'))]
      .filter((f) => /rest\/v1\/rpc\/record_page_event|rpc\(\s*['"]record_page_event['"]/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f))
    expect(hits).toEqual(['apps/video-outreach/src/lib/landingPages/client.js'])
  })

  it('the public page and its API helper never send a lead event; the browser events route refuses it', async () => {
    for (const f of ['app/p/[slug]/PublicPage.tsx', 'src/lib/landingPages/api.js']) {
      expect(readFileSync(join(ROOT, f), 'utf8')).not.toMatch(/kind:\s*['"]lead['"]/)
    }
    const route = readFileSync(join(ROOT, 'app/api/landing-pages/[id]/events/route.ts'), 'utf8')
    expect(route).toContain("body.kind === 'lead'")
  })

  it('the lead event is written only by the lead route path (service role), through landing_page_record_event', () => {
    const pages = readFileSync(join(ROOT, 'src/lib/landingPages/server/pages.js'), 'utf8')
    expect(pages).toMatch(/recordEvent\(db, pageId, 'lead', contact\)/)
    expect(pages).toContain("db.rpc('landing_page_record_event'")
    expect(pages).not.toContain("rpc('record_page_event'")
  })
})
