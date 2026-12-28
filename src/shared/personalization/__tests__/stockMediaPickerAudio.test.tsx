// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StockMediaPicker } from '../StockMediaPicker'
import openverseCommercial from './fixtures/openverse-images-commercial.real.json'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('StockMediaPicker provenance and audio', () => {
  it('passes typed provenance to onCredit for an Openverse image', async () => {
    vi.stubGlobal('DataTransfer', class { files: File[] = []; items = { add: (f: File) => { this.files.push(f) } } })
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('/api/openverse')
      ? new Response(JSON.stringify(openverseCommercial), { status: 200 })
      : new Response(new Blob(['x'], { type: 'image/jpeg' }), { status: 200 }))))
    const onCredit = vi.fn()
    render(<StockMediaPicker videos={false} onUrl={vi.fn()} onFiles={vi.fn()} onCredit={onCredit} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-source-openverse'))
    fireEvent.change(screen.getByTestId('pz-stock-search'), { target: { value: 'sunset' } })
    fireEvent.submit(screen.getByTestId('pz-stock-search').closest('form')!)
    await waitFor(() => expect(screen.getAllByTestId('pz-stock-item').length).toBe(2))
    fireEvent.click(screen.getAllByTestId('pz-stock-item')[0])
    await waitFor(() => expect(onCredit).toHaveBeenCalled())
    const [, item, prov] = onCredit.mock.calls[0]
    expect(prov).toMatchObject({ assetId: item.id, creator: item.credit })
    expect(prov.provider).toMatch(/^openverse:/)
    expect(Date.parse(prov.importedAt)).not.toBeNaN()
  })

  it('shows the audio entry only when the host handles audio imports', () => {
    const { rerender } = render(<StockMediaPicker videos={false} onUrl={vi.fn()} onFiles={vi.fn()} />)
    expect(screen.queryByTestId('pz-audio-open')).toBeNull()
    rerender(<StockMediaPicker videos={false} onUrl={vi.fn()} onFiles={vi.fn()} audio onAudio={vi.fn()} />)
    fireEvent.click(screen.getByTestId('pz-audio-open'))
    expect(screen.getByTestId('oa-picker')).toBeTruthy()
  })
})
