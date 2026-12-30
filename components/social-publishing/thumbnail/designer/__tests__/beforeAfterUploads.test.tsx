// @vitest-environment jsdom
// The before/after layouts (4 and 22) need two pictures; Contact details has to offer an upload for each.
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('../designerAssets', async (orig) => ({
  ...(await orig<typeof import('../designerAssets')>()),
  fileToDataUrl: vi.fn(async (f: File) => `data:image/png;base64,${btoa(f.name)}`),
  loadImage: vi.fn(async () => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; return c as unknown as HTMLImageElement }),
}))
import PersonalizePanel from '../PersonalizePanel'

const measure = (t: string, f: string) => t.length * Number(/(\d+)px/.exec(f)?.[1] ?? 16) * 0.55

describe('Before and after uploads', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => cleanup())

  it.each(['Before and after', 'Personalized case study'])('puts both uploaded pictures on "%s"', async (name) => {
    const onApply = vi.fn()
    render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={onApply} />)
    fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
    fireEvent.change(screen.getByLabelText('Upload before picture'), { target: { files: [new File(['a'], 'before.png', { type: 'image/png' })] } })
    fireEvent.change(screen.getByLabelText('Upload after picture'), { target: { files: [new File(['b'], 'after.png', { type: 'image/png' })] } })
    await waitFor(() => expect(screen.getByText('Before picture ✓') && screen.getByText('After picture ✓')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Choose a layout/ }))
    fireEvent.click(screen.getAllByLabelText(`Use ${name}`)[0])
    await waitFor(() => expect(onApply).toHaveBeenCalled())
    const [project, info] = onApply.mock.calls[0]
    const srcs = project.layers.filter((l: { kind: string }) => l.kind === 'image').map((l: { src: string }) => l.src)
    expect(srcs).toContain(`data:image/png;base64,${btoa('before.png')}`)
    expect(srcs).toContain(`data:image/png;base64,${btoa('after.png')}`)
    expect(info.missing).not.toContain('before')
    expect(info.missing).not.toContain('after')
  })
})
