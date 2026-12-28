import { describe, it, expect } from 'vitest'
import { templateForContact } from '../customTemplates'
import { makeMeasure } from '../../designerAssets'
import type { DesignProject, ImageLayer } from '../../model'

const img = (name: string, src: string): ImageLayer => ({ id: name, kind: 'image', name, role: 'logo', src, x: 0, y: 0, w: 100, h: 100, rotation: 0, opacity: 1, fit: 'contain' } as unknown as ImageLayer)

describe('templateForContact keeps the sender logo', () => {
  it('fills the contact logo slot but leaves the Sender logo as the template has it', () => {
    const project = { name: 't', width: 1280, height: 720, background: { color: '#000' }, layers: [img('Sender logo', 'https://sender.example/logo.png'), img('Business logo', 'https://old.example/x.png')] } as unknown as DesignProject
    const out = templateForContact(project, { logoUrl: 'https://contact.example/logo.png', screenshotUrl: '' } as never, makeMeasure())
    const byName = Object.fromEntries(out.project.layers.map((l) => [l.name, l as ImageLayer]))
    expect(byName['Sender logo'].src).toBe('https://sender.example/logo.png')
    expect(byName['Sender logo'].hidden).toBeFalsy()
    expect(byName['Business logo'].src).toBe('https://contact.example/logo.png')
  })
  it('keeps the sender logo even when the contact has no logo', () => {
    const project = { name: 't', width: 1280, height: 720, background: { color: '#000' }, layers: [img('Sender logo', 'https://sender.example/logo.png'), img('Business logo', 'https://old.example/x.png')] } as unknown as DesignProject
    const out = templateForContact(project, { logoUrl: '', screenshotUrl: '' } as never, makeMeasure())
    const byName = Object.fromEntries(out.project.layers.map((l) => [l.name, l as ImageLayer]))
    expect(byName['Sender logo'].hidden).toBeFalsy()
    expect(byName['Business logo'].hidden).toBe(true)
  })
})
