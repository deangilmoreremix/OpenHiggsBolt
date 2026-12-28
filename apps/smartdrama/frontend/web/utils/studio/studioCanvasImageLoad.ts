'use client'

import { fetchMediaBlob } from '@/utils/mediaFetch'

export interface StudioCanvasImageSource {
  drawable: CanvasImageSource
  width: number
  height: number
  dispose: () => void
}

/** 拉取 OSS/CDN 图片并解码，供 Canvas 裁剪 / 蒙版 / 抠图使用。 */
export async function loadStudioCanvasImage(url: string, signal?: AbortSignal): Promise<StudioCanvasImageSource> {
  const remote = String(url || '').trim()
  if (!remote) throw new Error('Image URL empty')
  const blob = await fetchMediaBlob(remote, signal)
  if (!blob) throw new Error('Image read failed; check network or media proxy')
  return decodeStudioCanvasImageBlob(blob)
}

export async function decodeStudioCanvasImageBlob(blob: Blob): Promise<StudioCanvasImageSource> {
  if (typeof window !== 'undefined' && typeof window.createImageBitmap === 'function') {
    try {
      const bitmap = await window.createImageBitmap(blob)
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close()
      }
    } catch {
      // 部分浏览器对 createImageBitmap 支持不完整，回退到 img + objectUrl
    }
  }
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Browser image decoding unsupported')
  }
  const objectUrl = URL.createObjectURL(blob)
  const image = document.createElement('img')
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Can\'t decode image format'))
      image.src = objectUrl
    })
    if (image.naturalWidth < 1 || image.naturalHeight < 1) {
      throw new Error('Invalid image size')
    }
    return {
      drawable: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      dispose: () => URL.revokeObjectURL(objectUrl)
    }
  } catch (error) {
    URL.revokeObjectURL(objectUrl)
    throw error
  }
}
