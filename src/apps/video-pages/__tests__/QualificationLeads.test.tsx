// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React, { useState } from 'react'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ listPageLeads: vi.fn(), fetchPageStats: vi.fn(), getFormSettings: vi.fn(), saveFormSettings: vi.fn(), testFormWebhooks: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import LeadsTab, { leadsCsv, leadScore, leadSource } from '../LeadsTab'
import QualificationPanel, { fieldIssues, fixReferences } from '../QualificationPanel'

afterEach(cleanup)

const rules = [
  { id: 'r1', key: 'budget', op: 'equals', value: 'over-20k', points: 40, reason: 'Budget over $20,000' },
  { id: 'r2', key: 'timeframe', op: 'equals', value: 'asap', points: 30, reason: 'Wants to start now' },
]
const lead = (id: string, who: string, answers: Record<string, string>) => ({ id, contactId: null, who, kind: 'lead-form', createdAt: '2026-01-01T00:00:00Z', answers })

describe('lead scoring column', () => {
  beforeEach(() => {
    api.fetchPageStats.mockResolvedValue({ views: 10 })
    api.getFormSettings.mockResolvedValue(null)
    api.listPageLeads.mockResolvedValue([
      lead('1', 'Dana', { budget: 'over-20k', timeframe: 'asap', utm_source: 'newsletter', utm_medium: 'email' }),
      lead('2', 'Eli', { budget: 'under-1k', referrer: 'https://www.example.org/some/path?name=eli' }),
    ])
  })

  it('shows score, band and reasons from the owner\'s rules, with the not-a-prediction note', async () => {
    render(<LeadsTab pageId="p1" published config={{ qualification: { rules } }} />)
    const score = await screen.findByTitle(/Budget over \$20,000; \+30 Wants to start now|\+40 Budget over \$20,000; \+30 Wants to start now/)
    expect(score.textContent).toBe('70 · High match')
    expect(score.getAttribute('title')).toContain('does not predict whether they will buy')
    expect(screen.getByText('0 · Low match')).toBeTruthy()
    expect(screen.getAllByText(/does not predict whether they will buy/).length).toBeGreaterThan(0)
  })

  it('filters by band and by source, and derives source without leaking the referrer path', async () => {
    render(<LeadsTab pageId="p1" published config={{ qualification: { rules } }} />)
    await screen.findByText('Dana')
    expect(screen.getAllByText('newsletter / email').length).toBeGreaterThan(1) // table cell and filter option
    expect(screen.getAllByText('example.org').length).toBeGreaterThan(1)
    expect(document.body.textContent).not.toContain('some/path')
    fireEvent.change(screen.getByLabelText('Filter by match'), { target: { value: 'low' } })
    expect(screen.queryByText('Dana')).toBeNull()
    expect(screen.getByText('Eli')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Filter by match'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Filter by source'), { target: { value: 'newsletter / email' } })
    expect(screen.queryByText('Eli')).toBeNull()
  })

  it('has no score column and no band filter when the owner wrote no rules, and mounts the editor only with onConfigChange', async () => {
    const { rerender } = render(<LeadsTab pageId="p1" published />)
    await screen.findByText('Dana')
    expect(screen.queryByText('Match score')).toBeNull()
    expect(screen.queryByLabelText('Filter by match')).toBeNull()
    expect(screen.queryByLabelText('Form and scoring')).toBeNull()
    rerender(<LeadsTab pageId="p1" published config={{}} onConfigChange={() => {}} />)
    expect(await screen.findByLabelText('Form and scoring')).toBeTruthy()
  })

  it('adds score, reasons and source to the CSV and neutralises formulas', () => {
    const csv = leadsCsv([lead('1', '=HYPERLINK("x")', { budget: 'over-20k', note: '+1+1' })], { rules, source: true })
    const [head, row] = csv.split('\r\n')
    expect(head).toBe('"When","Who","Type","Personal link","Score","Band","Reasons","Source","budget","note"')
    expect(row).toContain('"\'=HYPERLINK(""x"")"')
    expect(row).toContain('"\'+1+1"')
    expect(row).toContain('"40","High match"'.replace('High match', 'Medium match'))
    expect(row).toContain('Budget over $20,000')
    expect(leadScore(undefined, {})).toBeNull()
    expect(leadSource({})).toBe('Direct or unknown')
  })
})

describe('QualificationPanel conditional fields', () => {
  const Harness = ({ initial }: { initial: any }) => { const [f, setF] = useState(initial); return <><QualificationPanel form={f} onChange={setF} /><pre data-testid="out">{JSON.stringify(f)}</pre></> }
  const out = () => JSON.parse(screen.getByTestId('out').textContent || '{}')

  it('only offers earlier fields as a condition, so an invalid reference cannot be chosen', () => {
    render(<Harness initial={{ fields: [{ key: 'a', label: 'A', type: 'text' }, { key: 'b', label: 'B', type: 'text' }, { key: 'c', label: 'C', type: 'text' }] }} />)
    const opts = (n: number) => within(screen.getByLabelText(`Show field ${n} when`)).getAllByRole('option').map((o) => o.textContent)
    expect(opts(1)).toEqual(['Always'])
    expect(opts(2)).toEqual(['Always', 'A'])
    expect(opts(3)).toEqual(['Always', 'A', 'B'])
  })

  it('clears a condition when its target is removed or moved after it', () => {
    const fields = [{ key: 'a', label: 'A', type: 'text' }, { key: 'b', label: 'B', type: 'text', showIf: { key: 'a', op: 'equals', value: 'x' } }]
    expect(fixReferences([fields[1] as any, fields[0] as any])[0]).not.toHaveProperty('showIf')
    render(<Harness initial={{ fields }} />)
    fireEvent.click(screen.getByLabelText('Move field 1 down'))
    expect(out().fields.map((f: any) => f.key)).toEqual(['b', 'a'])
    expect(out().fields[0].showIf).toBeUndefined()
  })

  it('reports unfinished fields and caps steps at four', () => {
    expect(fieldIssues([{ key: 'a', label: '', type: 'select', options: [] }, { key: 'b', label: 'B', type: 'text', showIf: { key: 'zzz', op: 'equals', value: 'x' } }] as any)).toEqual([
      'Field 1 needs a label', 'Field 1 needs at least one option', 'B depends on a field that does not come before it'])
    render(<Harness initial={{ fields: [{ key: 'a', label: 'A', type: 'text', step: 1 }] }} />)
    expect(within(screen.getByLabelText('Step of field 1')).getAllByRole('option')).toHaveLength(4)
  })

  it('adds presets once, and previews the score from the owner\'s rules only', () => {
    render(<Harness initial={{ fields: [] }} />)
    const btn = screen.getByRole('button', { name: /Budget/ })
    fireEvent.click(btn)
    expect(out().fields.map((f: any) => f.key)).toEqual(['budget'])
    expect((screen.getByRole('button', { name: /Budget/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Add a scoring rule/ }))
    fireEvent.change(screen.getByLabelText('Rule 1 value'), { target: { value: 'over-20k' } })
    fireEvent.change(screen.getByLabelText('Rule 1 reason'), { target: { value: 'Big budget' } })
    expect(screen.getByLabelText('Score preview').textContent).toContain('Score 0 of 10, band low. No rule matched.')
    fireEvent.change(screen.getByLabelText('Sample answer: Budget'), { target: { value: 'over-20k' } })
    expect(screen.getByLabelText('Score preview').textContent).toContain('Score 10 of 10')
    expect(screen.getByLabelText('Score preview').textContent).toContain('+10 Big budget')
    expect(screen.getByLabelText('Score preview').textContent).toContain('not how likely the person is to buy')
  })
})

describe('scoring rules see the answers the public form really stores (label tokens)', () => {
  it('a rule on the key matches the answer saved under the box label', () => {
    const rules = [{ id: 'a', key: 'timeframe', op: 'equals', value: 'asap', points: 40 }, { id: 'b', key: 'name', op: 'exists', value: '', points: 10 }, { id: 'c', key: 'size', op: 'equals', value: 'big', points: 5 }]
    // preset label "When do you want to start?" is saved as WHEN DO YOU WANT TO START?; "name" as NAME
    const sc = leadScore(rules as never, { 'WHEN DO YOU WANT TO START?': 'asap', NAME: 'Maya', 'TEAM SIZE': 'Small' }, [{ key: 'size', label: 'Team size' }])
    expect(sc?.score).toBe(50)
    const withField = leadScore(rules as never, { 'WHEN DO YOU WANT TO START?': 'asap', NAME: 'Maya', 'TEAM SIZE': 'big' }, [{ key: 'size', label: 'Team size' }])
    expect(withField?.score).toBe(55)
    expect(leadScore(rules as never, { NAME: 'x' })?.score).toBe(10)
  })
  it('and the answer as the lead route really stores it: the question mark of the label is dropped (it would be rejected otherwise)', () => {
    const rules = [{ id: 'a', key: 'timeframe', op: 'equals', value: 'asap', points: 40 }]
    expect(leadScore(rules as never, { 'WHEN DO YOU WANT TO START': 'asap' })?.score).toBe(40)
    expect(leadScore(rules as never, { 'WHEN DO YOU WANT TO START': 'month' })?.score).toBe(0)
  })

  it('scores hero-form leads stored under upper-cased labels ("YOUR NAME") against lower-case rule keys', () => {
    const r = [
      { id: 'a', key: 'email', op: 'exists', points: 30, reason: 'Gave an email' },
      { id: 'b', key: 'name', op: 'exists', points: 20, reason: 'Gave a name' },
      { id: 'c', key: 'budget', op: 'equals', value: 'over-20k', points: 20, reason: 'Budget' },
    ]
    const stored = { 'YOUR NAME': 'Maya', 'YOUR EMAIL': 'm@x.com', BUDGET: 'over-20k' }
    const sc = leadScore(r as never, stored)
    expect(sc?.score).toBe(70)
    expect(sc?.band).toBe('high')
    expect(leadScore(r as never, { 'YOUR NAME': 'Maya' })?.score).toBe(20)
    expect(leadScore(r as never, { OTHER: 'x' })?.score).toBe(0)
  })
})
