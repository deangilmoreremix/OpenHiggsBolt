// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import React, { useState } from 'react'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
import ExperimentsPanel, { experimentIssues, type Experiment } from '../ExperimentsPanel'
import { sanitizeExtras } from '@/src/lib/landingPages/enhance/configExtras.js'
import { runningExperiment } from '@/src/lib/landingPages/enhance/experiments.js'

afterEach(cleanup)

function Harness({ onSave }: { onSave: (v: Experiment[]) => void }) {
  const [v, setV] = useState<Experiment[]>([])
  return <ExperimentsPanel value={v} onChange={(n) => { setV(n); onSave(n) }} />
}

describe('A/B test editor', () => {
  it('sets up a test whose saved shape the live page accepts, and says what is missing before it can run', () => {
    let last: Experiment[] = []
    const { container } = render(<Harness onSave={(v) => { last = v }} />)
    ;(container.querySelector('details') as HTMLDetailsElement).open = true
    fireEvent.click(screen.getByRole('button', { name: /Add a test/ }))
    fireEvent.change(screen.getByLabelText('Name of version A'), { target: { value: 'Original page' } })
    expect(last).toHaveLength(1)
    expect(experimentIssues(last[0]).join(' ')).toMatch(/Change at least one thing/)
    fireEvent.change(screen.getByLabelText('Headline for version B'), { target: { value: 'Book in 2 minutes' } })
    const status = screen.getAllByRole('combobox').find((s) => (s as HTMLSelectElement).value === 'draft') as HTMLSelectElement
    fireEvent.change(status, { target: { value: 'running' } })
    expect(experimentIssues(last[0])).toEqual([])
    expect(runningExperiment(sanitizeExtras({ experiments: last }).experiments)?.arms[1].changes).toEqual({ headline: 'Book in 2 minutes' })
  })
  it('warns when a running test has no difference between versions, and limits tests and versions', () => {
    const t: Experiment = { id: 't1', name: 'T', goal: 'lead', status: 'running', arms: [{ id: 'a', label: 'A', weight: 50 }, { id: 'b', label: 'B', weight: 50, changes: {} }] }
    const { container } = render(<ExperimentsPanel value={[t]} onChange={() => {}} />)
    ;(container.querySelector('details') as HTMLDetailsElement).open = true
    expect(screen.getByRole('alert').textContent).toMatch(/shows the original to everyone/)
    cleanup()
    const three = [1, 2, 3].map((n) => ({ ...t, id: `t${n}` }))
    render(<ExperimentsPanel value={three} onChange={() => {}} />)
    expect(screen.queryByRole('button', { name: /Add a test/ })).toBeNull()
  })
})
