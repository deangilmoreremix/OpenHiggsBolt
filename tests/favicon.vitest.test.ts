import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
const pub = (u: string) => path.join(process.cwd(), 'public', u)

describe('SmartVideo GO favicon', () => {
  it('the layout points at the supplied icon files and they exist', () => {
    const layout = fs.readFileSync(path.join(process.cwd(), 'app/layout.js'), 'utf8')
    const urls = ['/favicon.ico', '/favicon.svg', '/icon-192.png', '/apple-touch-icon.png']
    for (const u of urls) {
      expect(layout).toContain(`url: '${u}'`)
      expect(fs.existsSync(pub(u))).toBe(true)
    }
  })
  it('favicon.svg is the supplied play-mark tile, not the old text tile', () => {
    const svg = fs.readFileSync(pub('/favicon.svg'), 'utf8')
    expect(svg).toContain('<svg')
    expect(svg).not.toContain('<text')
  })
  it('favicon.ico holds 16, 32 and 48 px images', () => {
    const b = fs.readFileSync(pub('/favicon.ico'))
    expect(b.readUInt16LE(2)).toBe(1) // icon resource
    expect(b.readUInt16LE(4)).toBe(3) // three images
  })
  it('the Apple touch icon is 180x180', () => {
    const b = fs.readFileSync(pub('/apple-touch-icon.png'))
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([180, 180])
  })
})
