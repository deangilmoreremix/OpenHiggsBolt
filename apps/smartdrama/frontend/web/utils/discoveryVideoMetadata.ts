export interface DiscoveryVideoDimensions {
  mediaWidth: number
  mediaHeight: number
}

/** 从本地视频读取像素尺寸；对象 URL 在成功、失败和超时路径都会释放。 */
export function readDiscoveryVideoDimensions(
  file: File,
  timeoutMs = 15_000
): Promise<DiscoveryVideoDimensions> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      reject(new Error('Can\'t read video info here'))
      return
    }

    const video = document.createElement('video')
    const objectUrl = URL.createObjectURL(file)
    let settled = false
    const finish = (
      result: { ok: true; dimensions: DiscoveryVideoDimensions } | { ok: false; error: Error }
    ) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(objectUrl)
      if (result.ok) resolve(result.dimensions)
      else reject(result.error)
    }
    const timer = window.setTimeout(
      () => finish({ ok: false, error: new Error('Reading video timed out, choose again') }),
      timeoutMs
    )

    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => {
      const mediaWidth = Math.round(video.videoWidth)
      const mediaHeight = Math.round(video.videoHeight)
      if (mediaWidth <= 0 || mediaHeight <= 0) {
        finish({ ok: false, error: new Error('Unknown video size, use another file') })
        return
      }
      finish({ ok: true, dimensions: { mediaWidth, mediaHeight } })
    }
    video.onerror = () =>
      finish({ ok: false, error: new Error('Can\'t read video, use another file') })
    video.src = objectUrl
  })
}
