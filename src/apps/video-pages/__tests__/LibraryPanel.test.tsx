// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } })
vi.mock('../DesignPreview', () => ({ default: ({ label }: any) => <div data-preview>{label}</div> }))
import LibraryPanel from '../LibraryPanel'
import MyTemplates from '../MyTemplates'
import { TEMPLATES } from '@/src/lib/landingPages/templates.js'
import { createLibraryStore } from '@/src/lib/landingPages/enhance/library.js'

const page = () => JSON.parse(JSON.stringify((TEMPLATES as any[])[0].puckData))
beforeEach(() => localStorage.clear())
afterEach(cleanup)

const setup = (ownerId = 'user_1') => {
  let data = page()
  const applyData = vi.fn((d: any) => { data = d })
  render(<LibraryPanel ownerId={ownerId} getData={() => data} getConfig={() => ({ template: 'clean', puck: data, publish: { slug: 'private-slug' }, video_url: 'https://v.test/a.mp4' })} applyData={applyData} />)
  return { applyData, get data() { return data } }
}

describe('LibraryPanel', () => {
  it('asks signed-out visitors to sign in and keeps nothing', () => {
    render(<LibraryPanel ownerId="" getData={() => page()} getConfig={() => ({})} applyData={() => {}} />)
    expect(screen.getByText(/Sign in to keep your own sections/)).toBeTruthy()
    expect(screen.queryByText('Save section')).toBeNull()
  })

  it('saves a section, lists it with its version, and adds it to the page with a position at the end', () => {
    const s = setup()
    const before = s.data.content.length
    fireEvent.change(screen.getByLabelText('Section name'), { target: { value: 'Pricing band' } })
    fireEvent.click(screen.getByText('Save section'))
    expect(screen.getByText(/Saved “Pricing band”/)).toBeTruthy()
    expect(screen.getByText(/version 1/)).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Add Pricing band to this page'))
    expect(s.applyData).toHaveBeenCalledTimes(1)
    expect(s.data.content).toHaveLength(before + 1)
  })

  it('saving the same name again updates it to version 2', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Section name'), { target: { value: 'Band' } })
    fireEvent.click(screen.getByText('Save section'))
    fireEvent.change(screen.getByLabelText('Section name'), { target: { value: 'band' } })
    fireEvent.click(screen.getByText('Save section'))
    expect(screen.getByText(/Updated “band”/)).toBeTruthy()
    expect(screen.getByText(/version 2/)).toBeTruthy()
  })

  it('deletes a saved section', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Section name'), { target: { value: 'Gone' } })
    fireEvent.click(screen.getByText('Save section'))
    fireEvent.click(screen.getByLabelText('Delete Gone'))
    expect(screen.getByText('Nothing saved yet.')).toBeTruthy()
  })

  it('saves a template without publish settings or the video, privately for this owner', () => {
    setup('user_1')
    fireEvent.change(screen.getByLabelText('Template name'), { target: { value: 'Spring offer' } })
    fireEvent.click(screen.getByText('Save as template'))
    expect(screen.getByText(/Saved template “Spring offer”/)).toBeTruthy()
    const stored = createLibraryStore(window.localStorage, 'user_1').read().templates
    expect(stored).toHaveLength(1)
    expect(JSON.stringify(stored[0])).not.toMatch(/private-slug|v\.test/)
    expect(createLibraryStore(window.localStorage, 'user_2').read().templates).toHaveLength(0)
  })

  it('shows a saved section from another version as unavailable instead of adding it', () => {
    const store = createLibraryStore(window.localStorage, 'user_1')
    store.saveSection({ id: 's1', kind: 'section', name: 'Future', type: 'FutureBlock', version: 1, savedAt: new Date().toISOString(), item: { type: 'FutureBlock', props: {} } } as any)
    render(<LibraryPanel ownerId="user_1" getData={() => page()} getConfig={() => ({})} applyData={() => {}} />)
    expect(screen.getByText('Not available in this editor')).toBeTruthy()
    expect((screen.getByLabelText('Add Future to this page') as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('MyTemplates', () => {
  it('lists templates and hands the chosen one back', () => {
    const onChoose = vi.fn()
    const t = { id: 't1', name: 'Spring offer', version: 2, config: { puck: page() } }
    render(<MyTemplates templates={[t]} onChoose={onChoose} />)
    fireEvent.click(screen.getByText('Your template · version 2').closest('button')!)
    expect(onChoose).toHaveBeenCalledWith(t)
  })
  it('explains how to make one when there are none', () => {
    render(<MyTemplates templates={[]} onChoose={() => {}} />)
    expect(screen.getByText(/Save as template/)).toBeTruthy()
  })

  it('saves the page brand kit and applies it to another page (VP-031)', () => {
    const kit = { colors: ['#b91c1c'], fonts: ['Inter'], logoUrl: 'https://c/logo.png', tone: 'friendly' }
    let data = page(); const onBrandKit = vi.fn()
    const view = render(<LibraryPanel ownerId="user_1" getData={() => data} getConfig={() => ({})} applyData={(d: any) => { data = d }} brandKit={kit} onBrandKit={onBrandKit} />)
    fireEvent.change(screen.getByLabelText('Brand kit name'), { target: { value: 'Joe brand' } })
    fireEvent.click(screen.getByText('Save brand kit'))
    expect(screen.getByText(/Saved brand kit “Joe brand”/)).toBeTruthy()
    view.unmount()
    // a different page of the same owner: the kit is there and applies
    data = page(); const again = vi.fn()
    render(<LibraryPanel ownerId="user_1" getData={() => data} getConfig={() => ({})} applyData={(d: any) => { data = d }} brandKit={null} onBrandKit={again} />)
    fireEvent.click(screen.getByLabelText('Use Joe brand on this page'))
    expect(data.root.props.accent).toBe('#b91c1c')
    expect(again).toHaveBeenCalledWith(expect.objectContaining({ name: 'Joe brand', sourceProfileRevision: 0 }))
    cleanup()
    // another owner sees nothing
    render(<LibraryPanel ownerId="user_2" getData={() => page()} getConfig={() => ({})} applyData={() => {}} />)
    expect(screen.queryByLabelText('Use Joe brand on this page')).toBeNull()
  })
})
