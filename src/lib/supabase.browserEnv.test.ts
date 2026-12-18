import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Regression: the browser Supabase client used a dynamic `process.env[name]`
// helper, which Next.js cannot inline. In the browser the client then threw
// "Missing NEXT_PUBLIC_SUPABASE_URL ..." from the root layout's notification
// sync and every signed-in page (e.g. /studio) showed "Something went wrong".
describe('src/lib/supabase browser client env access', () => {
  const source = readFileSync(resolve(__dirname, 'supabase.ts'), 'utf8')
  const browserClient = source.slice(
    source.indexOf('function getBrowserClient'),
    source.indexOf('export const supabase')
  )

  it('reads NEXT_PUBLIC_* with literal process.env expressions so Next inlines them', () => {
    expect(browserClient).toContain('process.env.NEXT_PUBLIC_SUPABASE_URL')
    expect(browserClient).toContain('process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY')
  })

  it('does not read NEXT_PUBLIC_* through the dynamic env() helper', () => {
    expect(browserClient).not.toMatch(/env\(\s*['"]NEXT_PUBLIC_/)
  })
})
