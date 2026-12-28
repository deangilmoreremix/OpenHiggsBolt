// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BulkPanel } from '../BulkPanel'
import { createProject, makeTextLayer, addLayer } from '../model'
import { makeMeasure } from '../designerAssets'

afterEach(() => cleanup())
const measure = makeMeasure()

describe('Bulk with your own template', () => {
  it('without a layout or template it asks you to pick one', () => {
    render(<BulkPanel template={null} baseData={null} width={1280} height={720} measure={measure} />)
    expect(screen.getByText(/Pick a layout in Personalize first/)).toBeTruthy()
    expect(screen.queryByTestId('bulk-custom')).toBeNull()
  })
  it('a template of your own is usable without a built-in layout and names itself with its size', () => {
    const project = addLayer(createProject(1000, 500), makeTextLayer({ text: 'Hi {{firstName}}' } as never))
    render(<BulkPanel custom={{ name: 'My promo', project }} template={null} baseData={null} width={1280} height={720} measure={measure} />)
    expect(screen.queryByText(/Pick a layout in Personalize first/)).toBeNull()
    expect(screen.getByTestId('bulk-custom').textContent).toMatch(/My promo.*1000 × 500/)
  })
})
