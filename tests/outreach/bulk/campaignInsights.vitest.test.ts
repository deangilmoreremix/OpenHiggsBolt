// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { renderEngagementCard, renderBulkCard } from '../../../apps/video-outreach/src/components/outreach/CampaignInsights.js'

const contacts = [{ id: 'c1', firstName: 'Ann', lastName: 'Lee', company: 'Lee', email: 'ann@x.co', page: { pageId: 'abcdefgh12', contactId: 'ct1234', url: 'https://a.example/p/abcdefgh12?c=ct1234' } }, { id: 'c2', firstName: 'Bo', company: 'B' }]
const links = [{ contactId: 'c1', link: 'https://w/1', name: 'Ann Lee' }, { contactId: 'c2', link: '', name: 'Bo' }]

describe('engagement card', () => {
  it('waits for data, then lists prospects by score without emails', () => {
    const wait = renderEngagementCard({ links, contacts, byContact: null, loading: true, downloadText: vi.fn(), rerender: vi.fn() })
    expect(wait.textContent).toMatch(/Loading activity/)
    const card = renderEngagementCard({ links, contacts, byContact: { c2: { views: 1, plays: 1, completes: 1, ctaClicks: 1, progress: 100 } }, downloadText: vi.fn(), rerender: vi.fn() })
    const rows = [...card.querySelectorAll('[data-engagement-row]')].map((r) => r.getAttribute('data-engagement-row'))
    expect(rows).toEqual(['c2', 'c1'])
    expect(card.textContent).toMatch(/Clicked the button/); expect(card.textContent).toMatch(/No activity recorded yet/)
    expect(card.textContent).not.toContain('ann@x.co')
    expect(card.textContent).toMatch(/say nothing about whether someone will buy/)
  })
  it('downloads the csv and offers page activity only when a page exists', () => {
    const dl = vi.fn()
    const card = renderEngagementCard({ links, contacts, byContact: {}, loadPageStats: async () => [], downloadText: dl, rerender: vi.fn() })
    const btns = [...card.querySelectorAll('button')]
    expect(btns.map((b) => b.textContent)).toEqual(['Download engagement (CSV)', 'Add personal page activity'])
    btns[0].click(); expect(dl).toHaveBeenCalledOnce(); expect(dl.mock.calls[0][1].split('\r\n')[0]).toMatch(/^name,company,score/)
    const noPage = renderEngagementCard({ links, contacts: [{ id: 'c1' }], byContact: {}, loadPageStats: async () => [], downloadText: dl, rerender: vi.fn() })
    expect(noPage.querySelectorAll('button')).toHaveLength(1)
  })
})

describe('readiness card', () => {
  it('shows the staged limit, who is missing what, and exports', () => {
    const dl = vi.fn(); const setStage = vi.fn()
    const draft = { video: { url: 'https://v/x.mp4' }, greeting: 'Hi', email: { subject: 's', body: 'b' }, campaign: { links } }
    const card = renderBulkCard({ draft, contacts, links, stage: 30, setStage, downloadText: dl })
    expect(card.querySelector('[data-readiness-row="c2"]')?.textContent).toMatch(/blocked/)
    expect(card.textContent).toMatch(/Everyone fits/)
    const sel = card.querySelector('select')!; sel.value = '100'; sel.dispatchEvent(new Event('change')); expect(setStage).toHaveBeenCalledWith(100)
    ;[...card.querySelectorAll('button')].find((b) => /Download links/.test(b.textContent || ''))!.click()
    const csv = dl.mock.calls[0][1] as string
    expect(csv).toContain('https://w/1'); expect(csv).toContain('https://a.example/p/abcdefgh12?c=ct1234'); expect(csv).not.toContain('ann@x.co')
  })
})
