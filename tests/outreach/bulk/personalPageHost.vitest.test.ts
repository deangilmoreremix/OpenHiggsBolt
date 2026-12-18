// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPersonalPage, installPersonalPageHooks } from '../../../src/lib/outreach/personalPageHost'

const VARIANT = { headline: 'Joe, a video for Joe Plumbing', services: [{ name: 'Drains', description: '' }] }
const mkApi = (over: any = {}) => ({
  createPage: vi.fn(async (i: any) => ({ id: 'newpage123', published: false, title: i.title })),
  getPage: vi.fn(async (id: string) => ({ id, published: false })),
  addContacts: vi.fn(async () => [{ id: 'ct1234567' }]),
  setContactVariant: vi.fn(async () => ({})),
  removeContact: vi.fn(async () => ({})),
  ...over,
})

describe('host createPersonalPage', () => {
  it('uses the existing master page, adds the contact, sets the approved variant and returns a draft link', async () => {
    const api = mkApi()
    const r = await createPersonalPage(api, { masterPageId: 'abcdefgh12', contact: { firstname: 'Joe', company: 'Joe Plumbing', email: 'x@y.co' }, variant: VARIANT }, 'https://smartvid.app')
    expect(api.createPage).not.toHaveBeenCalled()
    expect(api.addContacts).toHaveBeenCalledWith('abcdefgh12', [{ fields: { firstname: 'Joe', company: 'Joe Plumbing' } }]) // no email goes to the page
    expect(api.setContactVariant).toHaveBeenCalledWith('abcdefgh12', 'ct1234567', VARIANT)
    expect(r).toEqual({ pageId: 'abcdefgh12', masterPageId: 'abcdefgh12', contactId: 'ct1234567', url: 'https://smartvid.app/p/abcdefgh12?c=ct1234567', published: false })
  })
  it('creates one unpublished master page through Video Pages when there is none', async () => {
    const api = mkApi()
    const r = await createPersonalPage(api, { title: 'Spring', videoUrl: 'https://cdn.example/v.mp4', contact: { company: 'A' }, variant: VARIANT }, 'https://h')
    expect(api.createPage).toHaveBeenCalledOnce()
    const input: any = (api.createPage.mock.calls[0] as any[])[0]
    expect(input.videoUrl).toBe('https://cdn.example/v.mp4'); expect(input.source).toMatchObject({ kind: 'outreach' }); expect(input.config).toBeTruthy()
    expect(r.pageId).toBe('newpage123'); expect(r.published).toBe(false)
  })
  it('makes a new master page when the saved one was deleted, and refuses without a permanent video', async () => {
    const api = mkApi({ getPage: vi.fn(async () => { throw Object.assign(new Error('nf'), { status: 404 }) }) })
    await createPersonalPage(api, { masterPageId: 'abcdefgh12', videoUrl: 'https://cdn.example/v.mp4', contact: { company: 'A' }, variant: VARIANT }, 'https://h')
    expect(api.createPage).toHaveBeenCalledOnce()
    await expect(createPersonalPage(mkApi(), { contact: { company: 'A' }, variant: VARIANT }, 'https://h')).rejects.toThrow(/video/)
    await expect(createPersonalPage(mkApi({ getPage: vi.fn(async () => { throw Object.assign(new Error('boom'), { status: 500 }) }) }), { masterPageId: 'abcdefgh12', contact: { company: 'A' }, variant: VARIANT }, 'https://h')).rejects.toThrow('boom')
  })
  it('updates an existing contact without adding a new one, and falls back when it is gone', async () => {
    const api = mkApi()
    const r = await createPersonalPage(api, { masterPageId: 'abcdefgh12', existing: { pageId: 'abcdefgh12', contactId: 'oldcontact1' }, contact: { company: 'A' }, variant: VARIANT }, 'https://h')
    expect(api.addContacts).not.toHaveBeenCalled(); expect(r.contactId).toBe('oldcontact1')
    const api2 = mkApi({ setContactVariant: vi.fn().mockRejectedValueOnce(Object.assign(new Error('nf'), { status: 404 })).mockResolvedValue({}) })
    const r2 = await createPersonalPage(api2, { masterPageId: 'abcdefgh12', existing: { pageId: 'abcdefgh12', contactId: 'oldcontact1' }, contact: { company: 'A' }, variant: VARIANT }, 'https://h')
    expect(api2.addContacts).toHaveBeenCalledOnce(); expect(r2.contactId).toBe('ct1234567')
  })
  it('removes the contact again if the variant cannot be saved', async () => {
    const api = mkApi({ setContactVariant: vi.fn(async () => { throw new Error('That personal page is not in a form that can be saved') }) })
    await expect(createPersonalPage(api, { masterPageId: 'abcdefgh12', contact: { company: 'A' }, variant: VARIANT }, 'https://h')).rejects.toThrow(/cannot|can be saved/)
    expect(api.removeContact).toHaveBeenCalledWith('abcdefgh12', 'ct1234567')
  })
  it('refuses an empty variant', async () => {
    await expect(createPersonalPage(mkApi(), { masterPageId: 'abcdefgh12', contact: { company: 'A' }, variant: {} }, 'https://h')).rejects.toThrow(/nothing approved/)
  })
  it('has no way to publish: the API it is given has no update or publish function, and the source never names one', () => {
    const src = readFileSync(resolve(__dirname, '../../../src/lib/outreach/personalPageHost.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(src).not.toMatch(/updatePage|setPagePublished|published\s*:\s*true|\.publish\(/)
    const host = readFileSync(resolve(__dirname, '../../../src/apps/video-outreach/VideoOutreachStudio.tsx'), 'utf8')
    expect(host).toMatch(/installPersonalPageHooks\(window, \{ getPage, createPage, addContacts, setContactVariant, removeContact \}/)
  })
})

describe('installPersonalPageHooks', () => {
  it('installs and removes both window functions, and checks the page id before reading events', async () => {
    const win: any = { location: { origin: 'https://h' } }
    const interactions = vi.fn(async () => ({ available: true, rows: [{ kind: 'scroll_75' }] }))
    const off = installPersonalPageHooks(win, mkApi(), interactions)
    expect(await win.__ovCreatePersonalPage({ masterPageId: 'abcdefgh12', contact: { company: 'A' }, variant: VARIANT })).toMatchObject({ url: 'https://h/p/abcdefgh12?c=ct1234567' })
    expect(await win.__ovPageInteractions('abcdefgh12', 9999)).toEqual({ available: true, rows: [{ kind: 'scroll_75' }] })
    expect(interactions).toHaveBeenCalledWith('abcdefgh12', { days: 400 })
    expect(await win.__ovPageInteractions('../bad')).toEqual({ available: false, rows: [] })
    off(); expect(win.__ovCreatePersonalPage).toBeUndefined(); expect(win.__ovPageInteractions).toBeUndefined()
  })
})
