// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ listPageLeads: vi.fn(), fetchPageStats: vi.fn(), getFormSettings: vi.fn(), saveFormSettings: vi.fn(), testFormWebhooks: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import LeadsTab, { leadsCsv } from '../LeadsTab'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const lead = (id: string, who: string, answers: Record<string, string>) => ({ id, contactId: null, who, kind: 'lead-form', createdAt: '2026-01-01T00:00:00Z', answers })

describe('owner lead export (Download CSV)', () => {
  it('quotes every cell and prefixes = + - @ with a quote, in values and in headers', () => {
    const csv = leadsCsv([lead('1', '@evil', { '=cmd': '-1+1', note: '+SUM(A1)', ok: 'fine, "q"' })])
    const [head, row] = csv.split('\r\n')
    expect(head).toContain('"\'=cmd"')
    expect(row).toContain('"\'@evil"')
    expect(row).toContain('"\'-1+1"')
    expect(row).toContain('"\'+SUM(A1)"')
    expect(row).toContain('"fine, ""q"""')
  })

  it('exports exactly the rows the owner\'s page endpoint returned, and is disabled with no leads', async () => {
    api.fetchPageStats.mockResolvedValue({ views: 5 }); api.getFormSettings.mockResolvedValue(null)
    api.listPageLeads.mockResolvedValue([lead('1', 'Dana', { email: 'd@x.co' })])
    let blob: Blob | null = null
    ;(URL as any).createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x' }); (URL as any).revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<LeadsTab pageId="page-9" published />)
    fireEvent.click(await screen.findByLabelText('Download CSV'))
    expect(api.listPageLeads).toHaveBeenCalledWith('page-9')
    expect(click).toHaveBeenCalledTimes(1)
    const text = await new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsText(blob!) })
    expect(text.split('\r\n')).toHaveLength(2)
    expect(text).toContain('"Dana"')
    cleanup()
    api.listPageLeads.mockResolvedValue([])
    render(<LeadsTab pageId="page-9" published />)
    expect((await screen.findByLabelText('Download CSV') as HTMLButtonElement).disabled).toBe(true)
  })
})
