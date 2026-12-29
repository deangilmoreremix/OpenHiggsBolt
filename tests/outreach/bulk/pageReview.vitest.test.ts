/* eslint-disable @typescript-eslint/no-explicit-any */
// @vitest-environment jsdom
// VO-10 slice C: the review table and its glue (approve, one explicit Publish, share outputs), and a guard that nothing here sends, mails or publishes on its own.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInsightsGlue } from '../../../apps/video-outreach/src/components/outreach/BulkAndPages.js'
import { createPageReviewGlue } from '../../../apps/video-outreach/src/components/outreach/PageReviewGlue.js'
import { renderPageReviewCard } from '../../../apps/video-outreach/src/components/outreach/PageReview.js'
import { qrSvg, qrTarget } from '../../../apps/video-outreach/src/lib/outreach/qrPack.js'

const A_THUMB = 'https://cdn.example/thumbs/ann.jpg'; const B_THUMB = 'https://cdn.example/thumbs/bob.jpg'
const draftOf = (): any => ({
  name: 'Campaign', cta: {}, video: { url: 'https://cdn.example/v.mp4' }, email: { subject: 'For {{company}}', body: 'Hi {{firstname}}\n\n{{link}}' }, fallbacks: {},
  campaign: { id: 'camp1', url: 'https://w.example/watch/abc', links: [{ contactId: 'a', link: 'https://w.example/watch/a', stillUrl: A_THUMB, thumbnailUrl: A_THUMB }, { contactId: 'b', link: 'https://w.example/watch/b', stillUrl: B_THUMB, thumbnailUrl: B_THUMB }] },
  contacts: [
    { id: 'a', firstName: 'Ann', company: 'Acme Plumbing', website: 'https://acme-plumbing.example', email: 'ann@acme-plumbing.example' },
    { id: 'b', firstName: 'Bob', company: 'Bobs Bakery', website: 'https://bobs-bakery.example', email: 'bob@bobs-bakery.example' },
  ],
  research: { a: { identity: 'acme-plumbing.example', approved: { businessName: 'Acme Plumbing' }, overrides: {} }, b: { identity: 'bobs-bakery.example', approved: { businessName: 'Bobs Bakery' }, overrides: {} } },
})
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } as any }
function setup(over: any = {}) {
  const draft = draftOf(); const host = vi.fn(async (i: any) => { const id = i.contact.company.startsWith('Acme') ? 'a' : 'b'; return { pageId: 'abcdefgh12', masterPageId: 'abcdefgh12', contactId: `ct_${id}_123456`, url: `https://x.example/p/abcdefgh12?c=ct_${id}_123456`, published: false } })
  const live = vi.fn(async () => ({ published: true, blocked: [] as string[] }))
  const hold = vi.fn(async (_id: string, i: any) => ({ done: [...(i.revoke || []).map((contactId: string) => ({ contactId, held: true })), ...(i.restore || []).map((contactId: string) => ({ contactId, held: false }))], failed: [] }))
  const win: any = { __ovCreatePersonalPage: host, __ovHoldPersonalLinks: hold, ...(over.noPublish ? {} : { __ovPublishPersonalPages: live }) }; win.parent = win
  const root = document.createElement('div'); document.body.appendChild(root)
  const rerender = vi.fn(() => { root.replaceChildren(glue.pageReviewCard({ downloadText })) })
  const downloadText = vi.fn()
  const glue: any = createInsightsGlue({ getDraft: () => draft, persist: vi.fn(), rerender, research: { runner: { profileOf: () => null } }, review: { factsStatusOf: () => 'approved' }, userId: () => 'u', win, storage: store(), thumbnail: null })
  root.replaceChildren(glue.pageReviewCard({ downloadText }))
  return { draft, host, live, win, root, glue, downloadText, rerender }
}
const q = (root: HTMLElement, sel: string) => root.querySelector(sel) as HTMLElement
afterEach(() => { document.body.innerHTML = '' })

describe('the review table', () => {
  it('before any page exists it says so and offers nothing to share', () => {
    const { root } = setup()
    expect(root.querySelectorAll('[data-page-review-row]')).toHaveLength(2); expect(q(root, '[data-page-review-link="a"]').textContent).toContain('No page yet')
    expect((q(root, '[data-page-review-approve="a"]') as HTMLInputElement).disabled).toBe(true)
    expect((q(root, '[data-page-review-csv]') as HTMLButtonElement).disabled).toBe(true); expect(root.querySelectorAll('[data-page-share-row]')).toHaveLength(0)
    expect((q(root, '[data-page-review-publish]') as HTMLButtonElement).disabled).toBe(true)
  })
  it('Make draft pages runs the bulk step: each prospect gets a DRAFT page with their own thumbnail, and nothing is published or shared yet', async () => {
    const { root, host, live, glue, draft } = setup()
    q(root, '[data-page-review-make]').click(); await new Promise((r) => setTimeout(r, 50)); await vi.waitFor(() => expect(glue.bulk().snapshot.counts?.done).toBe(2), { timeout: 4000 })
    expect(host).toHaveBeenCalledTimes(2); expect(host.mock.calls[0][0].variant.thumbnail).toBe(A_THUMB); expect(host.mock.calls[1][0].variant.thumbnail).toBe(B_THUMB)
    expect(JSON.stringify(host.mock.calls[0][0])).not.toContain('thumbs/bob'); expect(JSON.stringify(host.mock.calls[0][0])).not.toContain('@')
    expect(draft.contacts.map((c: any) => c.page.status)).toEqual(['draft', 'draft']); expect(live).not.toHaveBeenCalled()
    const fresh = glue.pageReviewCard({ downloadText: vi.fn() }); expect(fresh.querySelector('[data-page-review-summary]')!.textContent).toMatch(/2 of 2 have a draft page, 2 have a thumbnail, 0 approved/)
    expect(fresh.querySelector('[data-page-review-thumb="a"] img')!.getAttribute('src')).toBe(A_THUMB); expect(fresh.querySelector('[data-page-review-thumb="b"] img')!.getAttribute('src')).toBe(B_THUMB)
    expect(fresh.querySelector('[data-page-review-facts="a"]')!.textContent).toContain('business name'); expect(fresh.querySelector('[data-page-share-row]')).toBeNull()
  })
})

describe('approval, Publish and sharing', () => {
  async function made() {
    const s = setup(); q(s.root, '[data-page-review-make]').click(); await vi.waitFor(() => expect(s.glue.bulk().snapshot.counts?.done).toBe(2), { timeout: 4000 }); s.rerender(); return s
  }
  it('Publish does nothing until a page is approved and the person confirms; then it publishes the campaign page once and only approved pages are marked live', async () => {
    const s = await made(); const confirm = vi.fn(() => false)
    let el = renderPageReviewCard({ draft: s.draft, available: true, publishAvailable: true, approve: () => {}, makeDrafts: () => {}, publish: () => {}, downloadText: s.downloadText, confirm, masterId: 'abcdefgh12' })
    expect((q(el, '[data-page-review-publish]') as HTMLButtonElement).disabled).toBe(true)
    // tick Ann
    const gl = createPageReviewGlue({ getDraft: () => s.draft, persist: vi.fn(), rerender: vi.fn(), driver: s.glue.driver, setPagesOption: () => {}, pagesReason: () => '', win: s.win })
    gl.approve(['a'], true)
    el = renderPageReviewCard({ draft: s.draft, available: true, publishAvailable: true, approve: gl.approve, makeDrafts: () => {}, publish: gl.publish, downloadText: s.downloadText, confirm, masterId: 'abcdefgh12' })
    expect(s.draft.contacts[0].page.status).toBe('approved'); expect(q(el, '[data-page-review-publish]').textContent).toBe('Publish (1)')
    q(el, '[data-page-review-publish]').click(); expect(confirm).toHaveBeenCalledOnce(); expect(confirm.mock.calls[0][0]).toMatch(/1 personal link \(the pages you ticked\) will go live.*1 other personal link with a draft page stays switched off/); await Promise.resolve()
    expect(s.live).not.toHaveBeenCalled()                       // confirm said no
    confirm.mockReturnValue(true)
    q(el, '[data-page-review-publish]').click(); await vi.waitFor(() => expect(s.live).toHaveBeenCalledOnce()); expect(s.live).toHaveBeenCalledWith('abcdefgh12')
    await vi.waitFor(() => expect(s.draft.contacts[0].page.status).toBe('published')); expect(s.draft.contacts[1].page.status).toBe('draft')
  })
  it('a page the server will not publish stays a draft and says why', async () => {
    const s = await made(); s.live.mockResolvedValueOnce({ published: false, blocked: ['The video needs a title'] })
    const rerender = vi.fn(); const gl = createPageReviewGlue({ getDraft: () => s.draft, persist: vi.fn(), rerender, driver: s.glue.driver, setPagesOption: () => {}, pagesReason: () => '', win: s.win })
    gl.approve(['a'], true); await gl.publish()
    expect(s.draft.contacts[0].page.status).toBe('approved'); const m = gl.card({ downloadText: vi.fn() }).querySelector('[data-page-review-message]')!
    expect(m.textContent).toMatch(/stays a draft/); expect(m.textContent).toContain('The video needs a title')
  })
  it('without the host\u2019s publish tool the button is off and says so', async () => {
    const s = setup({ noPublish: true }); expect((q(s.root, '[data-page-review-publish]') as HTMLButtonElement).disabled).toBe(true); expect(s.root.textContent).toMatch(/publishing is not available here/)
  })
  it('only approved pages are offered for sharing: CSV, copy link, copy all, QR PNG, email text, preview link', async () => {
    const s = await made(); const gl = createPageReviewGlue({ getDraft: () => s.draft, persist: vi.fn(), rerender: vi.fn(), driver: s.glue.driver, setPagesOption: () => {}, pagesReason: () => '', win: s.win })
    gl.approve(['a'], true)
    const copied: string[] = []; const saved: any[] = []; const png = new Blob(['png'], { type: 'image/png' })
    const el = renderPageReviewCard({ draft: s.draft, available: true, publishAvailable: true, approve: gl.approve, makeDrafts: () => {}, publish: gl.publish, downloadText: s.downloadText, copyText: async (t: string) => { copied.push(t) }, qr: async () => png, save: (b: Blob, n: string) => saved.push([b, n]) })
    document.body.appendChild(el)
    expect(el.querySelectorAll('[data-page-share-row]')).toHaveLength(1); expect(el.querySelector('[data-page-share-row="b"]')).toBeNull()
    q(el, '[data-page-review-csv]').click(); expect(s.downloadText).toHaveBeenCalledOnce()
    const [name, csv] = s.downloadText.mock.calls[0]; expect(name).toMatch(/^personal-pages-\d{4}-\d{2}-\d{2}\.csv$/); expect(csv).toContain(`Ann,Acme Plumbing,https://x.example/p/abcdefgh12?c=ct_a_123456,${A_THUMB},`); expect(csv).not.toContain('Bob')
    q(el, '[data-page-share-copy]').click(); q(el, '[data-page-review-copy-all]').click(); q(el, '[data-page-share-email]').click(); q(el, '[data-page-review-copy-emails]').click()
    await vi.waitFor(() => expect(copied).toHaveLength(4))
    expect(copied[0]).toBe('https://x.example/p/abcdefgh12?c=ct_a_123456'); expect(copied[1]).toBe('Ann: https://x.example/p/abcdefgh12?c=ct_a_123456')
    expect(copied[2]).toMatch(/^Subject: For Acme Plumbing\n\nHi Ann\n\nhttps:\/\/x\.example\/p\/abcdefgh12\?c=ct_a_123456/); expect(copied.join('\n')).not.toMatch(/Bob|ct_b_/)
    q(el, '[data-page-share-qr]').click(); await vi.waitFor(() => expect(saved).toHaveLength(1)); expect(saved[0][0]).toBe(png); expect(saved[0][1]).toBe('Ann-qr.png')
    const prev = q(el, '[data-page-share-preview="a"]') as HTMLAnchorElement; expect(prev.href).toBe('https://x.example/p/abcdefgh12?c=ct_a_123456&preview=1'); expect(prev.rel).toContain('noopener')
  })
  it('writes the card for the browser check when E2E_OUT is set', async () => {
    if (!process.env.E2E_OUT) return
    const s = await made(); const gl = createPageReviewGlue({ getDraft: () => s.draft, persist: vi.fn(), rerender: vi.fn(), driver: s.glue.driver, setPagesOption: () => {}, pagesReason: () => '', win: s.win })
    gl.approve(['a'], true)
    const fs = await import('node:fs'); fs.mkdirSync(process.env.E2E_OUT, { recursive: true }); fs.writeFileSync(`${process.env.E2E_OUT}/review-card.html`, gl.card({ downloadText: vi.fn() }).outerHTML)
  })
  it('the QR holds only an https link: a real QR is made for the personal link and refused for anything else', async () => {
    expect(await qrSvg('https://x.example/p/abcdefgh12?c=ct_a_123456')).toContain('<svg')
    for (const bad of ['http://x.example/p', 'javascript:alert(1)', 'https://u:p@x.example/p', 'not a link']) expect(() => qrTarget(bad)).toThrow()
  })
})

describe('guard: the review code sends, mails and publishes nothing on its own', () => {
  const SRC = resolve(__dirname, '../../../apps/video-outreach/src')
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
  it.each(['lib/outreach/pageShare.js', 'components/outreach/PageReview.js', 'components/outreach/PageReviewGlue.js'])('%s', (f) => {
    const code = strip(readFileSync(resolve(SRC, f), 'utf8'))
    for (const re of [/\bfetch\s*\(/, /XMLHttpRequest|sendBeacon|WebSocket|EventSource/, /mailto:/i, /window\.open\s*\(/, /\.submit\s*\(/, /\b(sendMail|sendEmail|sendMessage|autoSend|smtp)\s*\(/i, /\b(muapiGenerate|writeWithAI|generateAudio|cloneVoice|renderLipsync|generateVideo|generateImage|textToSpeech)\b/i]) expect(code, `${f}: ${re}`).not.toMatch(re)
  })
  it('the host publish tool is called from exactly one place: the glue\u2019s publish(), which only the Publish button reaches', () => {
    const users = ['components/outreach/BulkAndPages.js', 'components/outreach/PageReview.js', 'components/outreach/PageReviewGlue.js', 'lib/outreach/bulkSteps.js', 'lib/outreach/bulkDriver.js', 'lib/outreach/personalPage.js'].filter((f) => /hostPersonalPagesLive\(win\)\(/.test(readFileSync(resolve(SRC, f), 'utf8')))
    expect(users).toEqual(['components/outreach/PageReviewGlue.js'])
    const glue = readFileSync(resolve(SRC, 'components/outreach/PageReviewGlue.js'), 'utf8'); expect(glue.match(/hostPersonalPagesLive\(win\)\(/g)).toHaveLength(1)
    const card = readFileSync(resolve(SRC, 'components/outreach/PageReview.js'), 'utf8'); expect(card).toMatch(/if \(\(o\.confirm \|\| \(\(t\) => window\.confirm\(t\)\)\)\(note\)\) o\.publish\(\)/)
  })
  it('a bulk run alone never calls the publish tool', async () => {
    const s = setup(); s.glue.bulk().setOption('pages', true); await s.glue.bulk().actions.start(30)
    expect(s.glue.bulk().snapshot.counts).toMatchObject({ done: 2, failed: 0 }); expect(s.live).not.toHaveBeenCalled()
  })
  it('the host side: the hook is named and installed apart from the page-making hooks, and uses the server\u2019s own publish gate', () => {
    const host = readFileSync(resolve(__dirname, '../../../src/lib/outreach/personalPagePublish.ts'), 'utf8'); expect(host).toMatch(/updatePage\(pageId, \{ published: true \}\)/)
    expect(readFileSync(resolve(__dirname, '../../../src/lib/outreach/personalPageHost.ts'), 'utf8')).not.toMatch(/updatePage|published\s*:\s*true/)
    expect(readFileSync(resolve(__dirname, '../../../src/apps/video-outreach/VideoOutreachStudio.tsx'), 'utf8')).toMatch(/installPublishHook\(window, \{ updatePage, revokeContactLink, restoreContactLink \}\)/)
  })
})
