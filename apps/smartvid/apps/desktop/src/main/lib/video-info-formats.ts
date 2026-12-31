/**
 * [host patch] Direct-link / archive.org metadata normalization.
 *
 * yt-dlp's generic extractor (bare media links) and the archive.org extractor
 * return formats whose `vcodec` / `acodec` are `null` ("unknown"). The renderer
 * treats a format as downloadable only when a codec is set, so Fetch ended with
 * "Failed to fetch video information" even though yt-dlp had listed formats.
 */
import type { VideoFormat, VideoInfo } from '../../shared/types'

/** Subset of `ffprobe -of json` output used to fill in unknown stream facts. */
export interface RemoteProbe {
  format?: { duration?: string; size?: string }
  streams?: Array<{
    codec_type?: string
    codec_name?: string
    width?: number
    height?: number
  }>
}

const AUDIO_EXTS = new Set(['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav', 'wma', 'aiff'])

const isUnknown = (codec: string | null | undefined): boolean => !codec

/** True when yt-dlp left both codecs unknown, so the format cannot be classified. */
export const hasUnknownCodecs = (format: VideoFormat): boolean =>
  isUnknown(format.vcodec) && isUnknown(format.acodec)

/** True when any format has unknown codecs (a candidate for the ffprobe fallback). */
export const needsProbe = (info: VideoInfo): boolean =>
  Array.isArray(info.formats) && info.formats.some(hasUnknownCodecs)

/** Fill unknown codecs from a probe result, or from the container extension. */
export const normalizeUnknownCodecs = (info: VideoInfo, probe?: RemoteProbe): VideoInfo => {
  if (!Array.isArray(info.formats)) {
    return info
  }
  const video = probe?.streams?.find((s) => s.codec_type === 'video')
  const audio = probe?.streams?.find((s) => s.codec_type === 'audio')
  const probedDuration = Number(probe?.format?.duration)
  const probedSize = Number(probe?.format?.size)

  if (!info.duration && Number.isFinite(probedDuration) && probedDuration > 0) {
    info.duration = probedDuration
  }
  for (const format of info.formats) {
    if (!hasUnknownCodecs(format)) {
      continue
    }
    if (probe) {
      format.vcodec = video?.codec_name ?? 'none'
      format.acodec = audio?.codec_name ?? 'none'
      if (video?.width && !format.width) format.width = video.width
      if (video?.height && !format.height) format.height = video.height
    } else if (AUDIO_EXTS.has((format.ext ?? '').toLowerCase())) {
      format.vcodec = 'none'
      format.acodec = 'unknown'
    } else {
      // Unknown container content: assume a muxed video so the picker offers it.
      format.vcodec = 'unknown'
      format.acodec = 'unknown'
    }
    format.video_ext = format.vcodec === 'none' ? 'none' : format.video_ext || format.ext
    if (!(format.filesize || format.filesize_approx) && Number.isFinite(probedSize) && probedSize > 0) {
      format.filesize_approx = probedSize
    }
  }
  return info
}
