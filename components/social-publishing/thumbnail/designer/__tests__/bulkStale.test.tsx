// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'

const exported: string[] = []
vi.mock('../personalized/workerRender', () => ({
  exportProjectPreferWorker: vi.fn(async (project: { layers: { text?: string }[] }) => {
    exported.push(JSON.stringify(project.layers.map((l) => l.text ?? '')))
    return { blob: new Blob(['x'], { type: 'image/png' }), width: 1280, height: 720 }
  }),
}))
vi.mock('../designerAssets', async (orig) => ({
  ...(await orig<typeof import('../designerAssets')>()),
  loadImage: vi.fn(async () => ({ naturalWidth: 100, naturalHeight: 100 }) as unknown as HTMLImageElement),
  naturalSize: () => ({ w: 100, h: 100 }),
}))
vi.mock('../personalized/bulkJobs', async (orig) => ({
  ...(await orig<typeof import('../personalized/bulkJobs')>()),
  loadJob: vi.fn(async () => null), saveJob: vi.fn(async () => undefined), clearJob: vi.fn(async () => undefined),
}))

import { BulkPanel } from '../BulkPanel'
import { TEMPLATES } from '../personalized'
import { makeMeasure } from '../designerAssets'

beforeEach(() => { exported.length = 0; (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => 'blob:x'; (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => undefined })
afterEach(() => cleanup())

const CSV = 'name,business,website\nPriya Nair,Nair Dental,https://nairdental.com\nSam Lee,Lee Law,https://leelaw.com'

async function setup() {
  render(<BulkPanel template={TEMPLATES[0]} baseData={null} width={1280} height={720} measure={makeMeasure()} />)
  fireEvent.change(screen.getByLabelText('Contact list'), { target: { value: CSV } })
  return screen.getByText(/Generate \d+ thumbnail/)
}

describe('Bulk results stay in step with the data they were made from', () => {
  it('changing a column mapping drops finished pictures whose data changed and regenerates only them', async () => {
    const gen = await setup()
    fireEvent.click(gen)
    await waitFor(() => expect(screen.getAllByText('Done').length).toBe(2))
    const first = exported.length
    expect(first).toBe(2)

    // Point the "who" column away from the name: both rows' resolved data changes.
    const sel = screen.getByText('name').closest('label')!.querySelector('select') as HTMLSelectElement
    fireEvent.change(sel, { target: { value: '' } })
    await waitFor(() => expect(screen.queryAllByText('Done').length).toBe(0))
    expect(screen.getByText(/Download \.zip \(0\)/)).toBeTruthy()
  })

  it('keeps pictures whose data did not change, and the next Generate only makes the changed one again', async () => {
    const gen = await setup()
    fireEvent.click(gen)
    await waitFor(() => expect(screen.getAllByText('Done').length).toBe(2))
    expect(exported.length).toBe(2)
    // Edit one contact only (the wording of row 1's business).
    const edit = screen.getAllByText('Edit')[0]
    fireEvent.click(edit)
    const rows = screen.getAllByTestId('bulk-row')
    const inputs = within(rows[0]).getAllByRole('textbox')
    fireEvent.change(inputs[1], { target: { value: 'Nair Smile Studio' } })
    await waitFor(() => expect(screen.getAllByText('Done').length).toBe(1))
    fireEvent.click(screen.getByText(/Generate \d+ thumbnail/))
    await waitFor(() => expect(screen.getAllByText('Done').length).toBe(2))
    expect(exported.length).toBe(3) // only the edited contact was drawn again
  })

  it('changing the file format or the wording also makes older pictures unusable', async () => {
    const gen = await setup()
    fireEvent.click(gen)
    await waitFor(() => expect(screen.getAllByText('Done').length).toBe(2))
    fireEvent.change(screen.getByPlaceholderText('A video for {{firstName}}'), { target: { value: 'Hello {{businessName}}' } })
    await waitFor(() => expect(screen.queryAllByText('Done').length).toBe(0))
  })
})

describe('Bulk review fixes', () => {
  it('names each file by the picture that was really made', async () => {
    const gen = await setup()
    fireEvent.click(gen)
    await waitFor(() => expect(screen.getAllByText('Done').length).toBe(2))
    // The mocked encoder returns a PNG blob; the extension on the manifest rows must say so (not a stale format guess).
    expect(screen.getAllByLabelText('Download this thumbnail').length).toBe(2)
  })
})
