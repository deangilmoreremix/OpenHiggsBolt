import { describe, expect, it } from 'vitest'
import { toSrt } from './srt'

describe('toSrt', () => {
  it('orders cues, numbers them and drops empty ones', () => {
    expect(toSrt([
      { start: 3661.5, duration: 2, text: 'Later' },
      { start: 0, duration: 1.25, text: 'First\n\nsecond line' },
      { start: 1, duration: 1, text: '  ' }
    ])).toBe('1\n00:00:00,000 --> 00:00:01,250\nFirst\nsecond line\n\n2\n01:01:01,500 --> 01:01:03,500\nLater\n')
  })

  it('is empty without text', () => {
    expect(toSrt([{ start: 0, duration: 1 }])).toBe('')
  })
})
