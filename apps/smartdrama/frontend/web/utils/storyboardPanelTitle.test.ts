import { describe, expect, it } from 'vitest'
import {
  extractStoryboardTitleSuffix,
  formatStoryboardScriptTitle,
  formatStoryboardVideoTitle
} from './storyboardPanelTitle'

describe('storyboard panel titles', () => {
  it('renumbering is stable, so syncing panels cannot loop', () => {
    const once = formatStoryboardScriptTitle(0, extractStoryboardTitleSuffix('Shot 1'))
    expect(formatStoryboardScriptTitle(0, extractStoryboardTitleSuffix(once))).toBe(once)
    expect(extractStoryboardTitleSuffix(formatStoryboardVideoTitle(2))).toBe('')
  })

  it('still reads titles saved with the Chinese prefixes', () => {
    expect(extractStoryboardTitleSuffix('分镜脚本01：harbour')).toBe('harbour')
  })
})
