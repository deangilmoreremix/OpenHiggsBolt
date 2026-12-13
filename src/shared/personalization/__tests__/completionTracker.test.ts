import { describe, expect, it } from 'vitest'
import path from 'node:path'
import { findTestBody } from '../../../../scripts/completion-tracker.mjs'

const root = path.resolve(__dirname, '../../../..')
const own = (p: string) => path.join(root, p)

describe('completion tracker test lookup', () => {
  it('finds a real test by its title and returns its body', () => {
    const body = findTestBody(own('src/shared/personalization/__tests__/profileMerge.test.ts'), 'never mixes two different websites')
    expect(body).toContain('combineSameSite')
    expect(body).toContain('expect(')
  })
  it('finds a python test by function name', () => {
    const body = findTestBody(own('services/scrapling-worker/tests/test_website_discovery.py'), 'test_one_page_under_many_addresses_has_one_name')
    expect(body).toContain('canonical_page_url')
    expect(body).toContain('assert')
  })
  it('returns nothing for a title that is not in the file, however many of its words appear elsewhere', () => {
    expect(findTestBody(own('src/shared/personalization/__tests__/profileMerge.test.ts'), 'never mixes websites')).toBeNull()
    expect(findTestBody(own('src/shared/personalization/__tests__/profileMerge.test.ts'), 'a test that does not exist')).toBeNull()
    expect(findTestBody(own('src/shared/personalization/__tests__/no-such-file.test.ts'), 'x')).toBeNull()
  })
  it('keeps one test body from running into the next test', () => {
    const body = findTestBody(own('src/shared/personalization/__tests__/profileMerge.test.ts'), 'never mixes two different websites') ?? ''
    expect(body).not.toContain('uses the new profile when nothing was held')
  })
})
