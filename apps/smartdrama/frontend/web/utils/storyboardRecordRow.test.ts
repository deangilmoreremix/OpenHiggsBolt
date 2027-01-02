import { describe, expect, it } from 'vitest'
import { resolveStoryboardRecordDisplayName } from './storyboardRecordRow'

describe('resolveStoryboardRecordDisplayName', () => {
  it('shows server record names in English', () => {
    expect(resolveStoryboardRecordDisplayName({ displayName: '分镜001-视频1' })).toBe('Shot 001 - Video 1')
    expect(resolveStoryboardRecordDisplayName({ displayName: '图片2' })).toBe('Image 2')
  })

  it('leaves other names as they are', () => {
    expect(resolveStoryboardRecordDisplayName({ displayName: 'My take' })).toBe('My take')
    expect(resolveStoryboardRecordDisplayName({}, 'Shot video')).toBe('Shot video')
  })
})
