import type { StudioMediaKind, StudioNodeKind } from '@/types/studio'

export function resolveStudioNodeMediaKind(
  kind: StudioNodeKind,
  mediaKind: StudioMediaKind | undefined
): StudioMediaKind | undefined {
  return kind === 'video' ? 'video' : mediaKind
}

export function studioNodeMediaDownloadType(
  kind: StudioNodeKind,
  mediaKind: StudioMediaKind | undefined
): 'Image' | 'Video' | 'Audio' {
  const resolved = resolveStudioNodeMediaKind(kind, mediaKind)
  if (resolved === 'video') return 'Video'
  if (resolved === 'audio') return 'Audio'
  return 'Image'
}
