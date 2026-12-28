import { describe, expect, it } from 'vitest'
import { shortenCandidates, keepsProtected } from '../shortenLine'

describe('shorter wording never touches protected items', () => {
  const keep = ['Sarah', 'AcmeDental']
  it('removes a duplicated greeting, a hedge and a trailing "today", and keeps names, price and web address', () => {
    const c = shortenCandidates('Hello Sarah, welcome to AcmeDental, really book your cleaning for $50 at AcmeDental.com today.', { language: 'en', keep })
    expect(c.length).toBeGreaterThan(0)
    const last = c[c.length - 1].text
    expect(last).not.toMatch(/really/); expect(last).not.toMatch(/today/)
    for (const x of c) {
      expect(x.text).toContain('Sarah'); expect(x.text).toContain('AcmeDental.com'); expect(x.text).toContain('$50')
      expect(x.text.split('AcmeDental').length - 1).toBe(2)
      expect(keepsProtected('Hello Sarah, welcome to AcmeDental, really book your cleaning for $50 at AcmeDental.com today.', x.text, keep)).toBe(true)
    }
    // each candidate is shorter than the one before
    for (let i = 1; i < c.length; i++) expect(c[i].text.length).toBeLessThan(c[i - 1].text.length)
  })
  it('drops the earlier of two greetings (Arabic) and a trailing "today", keeping the name, brand, price and address as written', () => {
    const t = 'مرحبا Sarah، مرحبا بكم في AcmeDental، احجز تنظيفك مقابل 50 دولارًا في AcmeDental.com اليوم.'
    const c = shortenCandidates(t, { language: 'ar', keep })
    expect(c.length).toBeGreaterThan(0)
    const last = c[c.length - 1].text
    expect(last).not.toMatch(/اليوم/)
    expect(last.match(/مرحبا/g)?.length).toBe(1)
    expect(last).toContain('Sarah'); expect(last).toContain('50'); expect(last).toContain('AcmeDental.com')
    expect(last.length).toBeLessThan(t.length)
  })
  it('works without spaces (Japanese, Chinese)', () => {
    const ja = shortenCandidates('こんにちは、Sarah、とても素晴らしいAcmeDentalへようこそ。50ドルで今日。', { language: 'ja', keep })
    expect(ja[ja.length - 1].text).not.toMatch(/とても/)
    expect(ja[ja.length - 1].text).toMatch(/Sarah.*AcmeDental.*50/)
    const zh = shortenCandidates('您好 Sarah,非常欢迎来到 AcmeDental,预订清洁50美元 AcmeDental.com 今天。', { language: 'zh', keep })
    expect(zh[zh.length - 1].text).not.toMatch(/非常|今天/)
    expect(zh[zh.length - 1].text).toMatch(/Sarah/); expect(zh[zh.length - 1].text).toMatch(/50/)
  })
  it('keeps personalization tokens, a call to action phrase passed in keep, and every number', () => {
    const t = 'Hi {{firstName}}, hello there, very simply call 555-0100 and book today for 20% off.'
    const c = shortenCandidates(t, { language: 'en', keep: ['book today'] })
    expect(c.length).toBeGreaterThan(0)
    for (const x of c) {
      expect(x.text).toContain('{{firstName}}'); expect(x.text).toContain('555-0100'); expect(x.text).toContain('20%'); expect(x.text).toContain('book today')
    }
  })
  it('keeps politeness words and "now" (they can be part of the call to action)', () => {
    expect(shortenCandidates('Please call now.', { language: 'en' })).toEqual([])
  })
  it('keepsProtected rejects a wording that loses or changes a protected item', () => {
    const t = 'Book for $50 at AcmeDental.com with Sarah.'
    expect(keepsProtected(t, 'Book for $50 at AcmeDental.com.', ['Sarah'])).toBe(false)
    expect(keepsProtected(t, 'Book for $5 at AcmeDental.com with Sarah.', ['Sarah'])).toBe(false)
    expect(keepsProtected(t, 'Book at AcmeDental.com with Sarah.', ['Sarah'])).toBe(false)
    expect(keepsProtected(t, 'Book for $50 at AcmeDental.com with Sarah.', ['Sarah'])).toBe(true)
  })
  it('returns nothing when there is nothing low-value to remove', () => {
    expect(shortenCandidates('Book your cleaning at AcmeDental.com.', { language: 'en', keep })).toEqual([])
  })
})
