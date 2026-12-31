// Run: node --experimental-strip-types --test apps/desktop/src/main/lib/video-info-formats.test.mjs
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { needsProbe, normalizeUnknownCodecs } from './video-info-formats.ts'

const mk = (formats) => ({ id: 'x', title: 'x', formats })

test('unknown codecs get a video placeholder without a probe', () => {
  const info = normalizeUnknownCodecs(mk([{ format_id: '0', ext: 'mp4', vcodec: null, acodec: null }]))
  assert.equal(info.formats[0].vcodec, 'unknown')
  assert.equal(info.formats[0].video_ext, 'mp4')
})

test('audio containers become audio-only', () => {
  const info = normalizeUnknownCodecs(mk([{ format_id: '0', ext: 'mp3' }]))
  assert.equal(info.formats[0].vcodec, 'none')
  assert.equal(info.formats[0].acodec, 'unknown')
})

test('probe fills codecs, size, duration', () => {
  const info = normalizeUnknownCodecs(mk([{ format_id: '0', ext: 'mov' }]), {
    format: { duration: '12.5', size: '1000' },
    streams: [{ codec_type: 'video', codec_name: 'h264', width: 1280, height: 720 }]
  })
  assert.equal(info.formats[0].vcodec, 'h264')
  assert.equal(info.formats[0].acodec, 'none')
  assert.equal(info.formats[0].height, 720)
  assert.equal(info.duration, 12.5)
  assert.equal(info.formats[0].filesize_approx, 1000)
})

test('known codecs untouched', () => {
  const f = { format_id: '1', ext: 'mp4', vcodec: 'avc1', acodec: 'none' }
  const info = mk([f])
  assert.equal(needsProbe(info), false)
  normalizeUnknownCodecs(info)
  assert.equal(f.vcodec, 'avc1')
})
