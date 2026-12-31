'use client'
/**
 * SmartVideo GO AI — Visual Prompt Feed Browser
 *
 * A continuously-refreshed public feed of AI image and video prompts discovered
 * from public X (Twitter) posts. Every record preserves the original author,
 * source post URL, preview media, and machine-readable metadata — curated by
 * ImgLume and discovered by ByRadar.
 *
 * https://github.com/Hanyuyu/visual-prompt-feed
 *
 * Features:
 *  - Browse the full prompt catalog organized by media type and category
 *  - Search by title, prompt text, or tags
 *  - Preview media assets (images + video posters)
 *  - View full prompt text with one-click copy for use in other studios
 *  - Jump to the original X post for source attribution
 *  - Filter by recommended model (gptimage, nanobanana, seedance, etc.)
 */
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import {
  Search, Copy, ExternalLink, Heart,
  Grid, List, ChevronRight,
  Image as ImageIcon, Video, BookOpen,
  Repeat2, MessageCircle, Flame
} from 'lucide-react'
import { buttons, semantic, tabStyle, optionStyle, appWrapper, iconBadge } from '@/shared/styles/designTokens'
import type { PromptRecord, FeedStats } from '@/types/go-ai-viral/prompt'
import type { SeedancePrompt, SeedanceStats } from '@/types/go-ai-viral/seedance'
import { useDemoPersonalize } from '@/shared/personalization'
import { buildViralPersonalizeSource } from '@/shared/personalization/demoSources'
import { createViralHandoff, emitSendTo, VIDEO_DEMO_CREATE_TARGETS, TARGET_LABEL, VIRAL_TARGETS_BY_MEDIA, type StudioTarget, type ViralSourceMedia } from '@/shared/crossStudio'
import { StudioTargetPicker } from './StudioTargetPicker'
import { fromPrompt, fromSeedance } from '../../components/viewer/viralItems.js'
import { DemoTemplateActions, type DemoActionHandlers } from '@/shared/demo-actions'
import FirstFrame from '../../components/viewer/FirstFrame'
import {
  resolvePromptRecordImage,
  resolvePromptRecordVideo,
  resolveSeedanceVideo,
  isPlaceholderDataUri,
} from '@/libs/viralMediaResolver'

// Loaded when first opened: it brings the video viewer and editing tools with it.
const ViralViewer = dynamic(() => import('../../components/viewer/ViralViewer.jsx'), { ssr: false })

type ViralItem = ReturnType<typeof fromPrompt>

// ── Types ────────────────────────────────────────────────────────────────────

type MediaType = 'all' | 'image' | 'video'
type SortOption = 'newest' | 'oldest'
type StudioMode = 'feed' | 'video-prompts'

interface FeedResponse {
  data: PromptRecord[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
  meta: {
    stats: FeedStats
    availableCategories: string[]
    availableModels: string[]
    availableNiches: { id: string; label: string; count: number }[]
    availableSubNiches: Record<string, { id: string; label: string; count: number }[]>
    fetchedAt: number
  }
}

function classNames(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return '—'
  }
}

function getMediaTypeIcon(type: 'image' | 'video') {
  return type === 'video' ? Video : ImageIcon
}

function getModelDisplay(model: string): string {
  const map: Record<string, string> = {
    gptimage: 'GPT Image',
    nanobanana: 'Nano Banana',
    seedance: 'Seedance',
    grok: 'Grok',
    kling: 'Kling',
    midjourney: 'Midjourney',
    minimax: 'MiniMax',
    veo: 'Veo',
    ideogram: 'Ideogram',
    luma: 'Luma',
    runway: 'Runway',
    stability: 'Stable Diffusion',
    alibaba: 'Alibaba',
  }
   return map[model] || model
}

// The feed labels some videos as pictures: when no address loads as a picture, show the first frame.
function VideoFrame({ urls, fallback }: { urls: string[]; fallback: React.ReactElement }) {
  const [at, setAt] = useState(0)
  const url = [...new Set(urls.filter(Boolean))][at]
  if (!url) return fallback
  return <FirstFrame key={url} url={url} onError={() => setAt((n) => n + 1)} className="h-full w-full object-cover" />
}

// ── PromptCard ────────────────────────────────────────────────────────────────

interface PromptCardProps {
  record: PromptRecord
  isSelected: boolean
  onSelect: (record: PromptRecord) => void
}

export function PromptCard({ record, isSelected, onSelect }: PromptCardProps) {
  const [showPicker, setShowPicker] = useState(false)
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(new Set())
  const MediaIcon = getMediaTypeIcon(record.mediaType)
  const resolvedImage = resolvePromptRecordImage(record)

  const activeImageUrl = useMemo(() => {
    if (!resolvedImage.imageUrl) return null
    if (!failedImageUrls.has(resolvedImage.imageUrl)) return resolvedImage.imageUrl
    // Try next candidate after primary failed
    const next = resolvedImage.candidates.find((url) => !failedImageUrls.has(url)) || null
    return next
  }, [resolvedImage, failedImageUrls])

  const handleOpenInStudio = () => {
    setShowPicker(true)
  }
  const router = useRouter()

  const openDetail = () => {
    router.push(`/demo/${record.slug}`)
  }

  const { openPersonalize } = useDemoPersonalize()

  const actionHandlers: DemoActionHandlers = {
    onViewPrompt: (event) => {
      event.stopPropagation()
      onSelect(record)
    },
    onPersonalize: (event) => {
      event.stopPropagation()
      // Feed record: its own resolved video URL when it has video media,
      // otherwise its own image URL. Never a URL borrowed from another record.
      openPersonalize({ source: buildViralPersonalizeSource(record), trigger: event.currentTarget })
    },
    onCreateStyle: (event) => {
      event.stopPropagation()
      handleOpenInStudio()
    },
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(record)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect(record)
          }
        }}
        className={classNames(
          'group relative flex flex-col rounded-3xl border text-left transition-all duration-300 overflow-hidden',
          isSelected
            ? 'border-cyan-400/50 bg-cyan-400/[0.03]'
            : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
        )}
      >
      {/* Media preview */}
      <div className="relative">
        {activeImageUrl ? (
          <div className="relative aspect-video overflow-hidden">
            <img
              src={activeImageUrl}
              alt={record.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              onError={() => {
                setFailedImageUrls((prev) => {
                  const next = new Set(prev)
                  next.add(activeImageUrl)
                  return next
                })
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        ) : resolvedImage.imageUrl ? (
          <div className="aspect-video w-full overflow-hidden bg-white/5">
            <VideoFrame urls={[resolvedImage.imageUrl, ...resolvedImage.candidates]} fallback={
              <div className="flex h-full w-full items-center justify-center"><MediaIcon size={32} style={{ color: semantic.textMuted }} /></div>
            } />
          </div>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center bg-white/5">
            <MediaIcon size={32} style={{ color: semantic.textMuted }} />
          </div>
        )}

        {/* Category badge - glass panel style */}
        <span className="absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90"
          style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)' }}
        >
          {(record.categories || []).slice(0, 1).join(', ') || record.mediaType}
        </span>

        {/* Detail page link */}
        <button
          type="button"
          onClick={openDetail}
          className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold text-white/90 backdrop-blur transition hover:bg-black/80"
        >
          View details
        </button>

        {/* Play affordance on hover */}
        <div className="pointer-events-none absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-white/15 backdrop-blur">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </div>

        {/* Engagement overlay - bottom left */}
        {record.source?.engagement && (
          <div className="absolute bottom-2 left-2 flex gap-1">
            <div className="flex gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
              <Heart size={10} className="fill-white/30 text-white" />
              <span>{formatNumber(record.source.engagement.likes)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug text-white line-clamp-2">{record.title}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-white/55">
          {record.prompt}
        </p>
        {record.source?.url && (
          <div className="mt-2">
            <a
              href={record.source.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-white/50 transition hover:text-white"
            >
              Open Source
            </a>
          </div>
        )}

        <div className="mt-auto pt-5">
          <DemoTemplateActions {...actionHandlers} />
        </div>
      </div>
      </div>
    {showPicker && (
      <StudioTargetPicker
        mediaType={record.mediaType || 'image'}
        targets={record.mediaType === 'video' ? VIDEO_DEMO_CREATE_TARGETS : undefined}
        onClose={() => setShowPicker(false)}
        record={{
          title: record.title,
          prompt: record.prompt,
          fullPrompt: record.prompt,
          mediaType: record.mediaType,
          media: record.media,
          outputUrl: null,
          detailHref: record.source?.url || null,
        }}
        onSelectTarget={(target, recordData) => {
          const handoff = createViralHandoff({
            target,
            record: recordData,
          })
          try {
            localStorage.setItem('storyboard_to_studio', JSON.stringify(handoff))
          } catch {
            // ignore
          }
          emitSendTo(target)
        }}
      />
    )}
    </>
  )
}

// ── VideoPromptCard ───────────────────────────────────────────────────────────

interface VideoPromptCardProps {
  record: SeedancePrompt
  onSelect: (record: SeedancePrompt) => void
}

export function VideoPromptCard({ record, onSelect }: VideoPromptCardProps) {
  const [showPicker, setShowPicker] = useState(false)
  const resolved = resolveSeedanceVideo(record)

  const handleOpenInStudio = () => {
    setShowPicker(true)
  }
  const router = useRouter()

  const openDetail = () => {
    router.push(`/demo/${record.slug}`)
  }

  const { openPersonalize } = useDemoPersonalize()

  const actionHandlers: DemoActionHandlers = {
    onViewPrompt: (event) => {
      event.stopPropagation()
      onSelect(record)
    },
    onPersonalize: (event) => {
      event.stopPropagation()
      // Seedance video record: the record's own outputUrl as the playable
      // source and its own thumbnail as poster, untouched.
      openPersonalize({ source: buildViralPersonalizeSource(record), trigger: event.currentTarget })
    },
    onCreateStyle: (event) => {
      event.stopPropagation()
      handleOpenInStudio()
    },
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(record)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect(record)
          }
        }}
        className={classNames(
          'group relative flex flex-col rounded-3xl border text-left transition-all duration-300 overflow-hidden',
          'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
        )}
      >
      {/* Video preview */}
      <div className="relative">
        {resolved.videoUrl ? (
          <div className="relative aspect-video overflow-hidden bg-black">
            <video
              src={resolved.videoUrl}
              poster={resolved.posterUrl || undefined}
              className="h-full w-full object-cover"
              preload="metadata"
              playsInline
              muted
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center bg-white/5">
            <Video size={32} style={{ color: semantic.textMuted }} />
          </div>
        )}

        {/* Category badge - glass panel style */}
        <span className="absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90"
          style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)' }}
        >
          {(record.categories || []).slice(0, 1).join(', ') || record.sourceLanguage?.toUpperCase() || 'VIDEO'}
        </span>

        {/* Detail page link */}
        <button
          type="button"
          onClick={openDetail}
          className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold text-white/90 backdrop-blur transition hover:bg-black/80"
        >
          View details
        </button>

        {/* Play affordance on hover */}
        <div className="pointer-events-none absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-white/15 backdrop-blur">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </div>

        {/* Engagement overlay - bottom left */}
        {record.engagement && record.engagement.likes > 0 && (
          <div className="absolute bottom-2 left-2 flex gap-1">
            <div className="flex gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">
              <Heart size={10} className="fill-white/30 text-white" />
              <span>{formatNumber(record.engagement.likes)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug text-white line-clamp-2">{record.prompt}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-white/55">
          {record.fullPrompt}
        </p>
        {record.outputUrl && (
          <div className="mt-2">
            <a
              href={record.outputUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-white/50 transition hover:text-white"
            >
              Play Video
            </a>
          </div>
        )}

        <div className="mt-auto pt-5">
          <DemoTemplateActions {...actionHandlers} />
        </div>
      </div>
      </div>
    {showPicker && (
      <StudioTargetPicker
        mediaType="video"
        targets={VIDEO_DEMO_CREATE_TARGETS}
        onClose={() => setShowPicker(false)}
        record={{
          title: record.prompt,
          prompt: record.prompt,
          fullPrompt: record.fullPrompt,
          mediaType: 'video',
          outputUrl: record.outputUrl,
          detailHref: record.detailHref,
        }}
        onSelectTarget={(target, recordData) => {
          const handoff = createViralHandoff({
            target,
            record: recordData,
          })
          try {
            localStorage.setItem('storyboard_to_studio', JSON.stringify(handoff))
          } catch {
            // ignore
          }
          emitSendTo(target)
        }}
      />
    )}
    </>
  )
}

// ── Main Studio ─────────────────────────────────────────────────────────────────

export function ListRowThumbnail({ record }: { record: PromptRecord }) {
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(new Set())
  const resolvedImage = resolvePromptRecordImage(record)

  const activeImageUrl = useMemo(() => {
    if (!resolvedImage.imageUrl) return null
    if (!failedImageUrls.has(resolvedImage.imageUrl)) return resolvedImage.imageUrl
    const next = resolvedImage.candidates.find((url) => !failedImageUrls.has(url)) || null
    return next
  }, [resolvedImage, failedImageUrls])

  if (activeImageUrl) {
    return (
      <img
        src={activeImageUrl}
        alt={record.title}
        loading="lazy"
        className="h-full w-full object-cover"
        onError={() => {
          setFailedImageUrls((prev) => {
            const next = new Set(prev)
            next.add(activeImageUrl)
            return next
          })
        }}
      />
    )
  }

  const icon = (
    <div className="flex h-full w-full items-center justify-center">
      <Video size={16} style={{ color: semantic.textMuted }} />
    </div>
  )
  return resolvedImage.imageUrl ? <VideoFrame urls={[resolvedImage.imageUrl ?? '', ...resolvedImage.candidates]} fallback={icon} /> : icon
}

export default function GoAiViralStudio({ apiKey }: { apiKey?: string }) {
  const router = useRouter()
  void apiKey // Reserved for future generation features; feed browsing needs no key.
  // Data
  const [records, setRecords] = useState<PromptRecord[]>([])
  const [stats, setStats] = useState<FeedStats | null>(null)
  const [availableCategories, setAvailableCategories] = useState<string[]>([])
  const [availableModels, setAvailableModels] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [mediaType, setMediaType] = useState<MediaType>('all')
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [selectedModel, setSelectedModel] = useState<string>('')
  const [search, setSearch] = useState<string>('')

  // Pagination
  const [page, setPage] = useState(1)
  const pageSize = 30
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const infiniteObserverRef = useRef<IntersectionObserver | null>(null)

  // View / selection
  const [selectedRecord, setSelectedRecord] = useState<PromptRecord | null>(null)
  const [styleItem, setStyleItem] = useState<ViralItem | null>(null)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  // On a phone the filters would leave the feed no room, so they open on demand.
  const [filtersOpen, setFiltersOpen] = useState(false)

  // Sort
  const [sort, setSort] = useState<SortOption>('newest')

  // Studio mode: 'feed' or 'video-prompts'
  const [studioMode, setStudioMode] = useState<StudioMode>('feed')

  // Video prompts state
  const [videoRecords, setVideoRecords] = useState<SeedancePrompt[]>([])
  const [videoStats, setVideoStats] = useState<SeedanceStats | null>(null)
  const [availableLanguages, setAvailableLanguages] = useState<string[]>([])
  const [videoPage, setVideoPage] = useState(1)
  const videoPageSize = 30
  const [videoHasMore, setVideoHasMore] = useState(false)
  const [isVideoLoadingMore, setIsVideoLoadingMore] = useState(false)
  const [videoError, setVideoError] = useState<string | null>(null)
  const [selectedVideoRecord, setSelectedVideoRecord] = useState<SeedancePrompt | null>(null)
  const [videoLanguage, setVideoLanguage] = useState('')
  const [videoOnly, setVideoOnly] = useState<'video-only' | 'video-and-prompt' | 'all'>('video-and-prompt')
  const videoSentinelRef = useRef<HTMLDivElement | null>(null)
  const videoInfiniteObserverRef = useRef<IntersectionObserver | null>(null)

  // Abort/race-protection refs for fetchFeed
  const fetchIdRef = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)

  // Abort/race-protection refs for video feed
  const videoFetchIdRef = useRef(0)
  const videoControllerRef = useRef<AbortController | null>(null)

  // Debounced search
  const [searchInput, setSearchInput] = useState('')
  const [videoSearchInput, setVideoSearchInput] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      if (studioMode === 'video-prompts') {
        // videoSearchInput is used directly by fetchVideoFeed
      } else {
        setSearch(searchInput)
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [searchInput, videoSearchInput, studioMode])

  const fetchFeed = useCallback(async (pageNum = 1) => {
    const isInitial = pageNum === 1
    if (isInitial) setIsLoading(true)
    else setIsLoadingMore(true)
    setError(null)

    // Abort any in-flight request before starting a new one
    if (controllerRef.current) {
      controllerRef.current.abort()
    }
    const controller = new AbortController()
    controllerRef.current = controller
    const currentId = ++fetchIdRef.current

    try {
      const params = new URLSearchParams({
        page: String(pageNum),
        pageSize: String(pageSize),
        mediaType,
        ...(selectedCategory && { category: selectedCategory }),
        ...(selectedModel && { model: selectedModel }),
        ...(search && { search }),
        sort,
      })
      const res = await fetch(`/api/go-ai-viral/prompts?${params}`, {
        signal: controller.signal,
      })
      if (!res.ok) throw new Error(`Failed to fetch feed: ${res.status}`)
      // Guard: only apply results from the latest request
      if (controllerRef.current !== controller) return
      if (currentId !== fetchIdRef.current) return
      const json: FeedResponse = await res.json()
      if (isInitial) {
        setRecords(json.data)
      } else {
        setRecords((prev) => {
          const seen = new Set(prev.map((r) => r.id))
          const deduped = json.data.filter((r) => !seen.has(r.id))
          return [...prev, ...deduped]
        })
      }
      setStats(json.meta?.stats || null)
      setAvailableCategories(json.meta?.availableCategories || [])
      setAvailableModels(json.meta?.availableModels || [])
      setHasMore(pageNum < (json.pagination?.totalPages || 1))
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError') return
      const errMsg = err instanceof Error ? err.message : 'Failed to load the prompt feed'
      setError(errMsg)
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
      }
      if (currentId === fetchIdRef.current) {
        if (isInitial) setIsLoading(false)
        else setIsLoadingMore(false)
      }
    }
  }, [mediaType, selectedCategory, selectedModel, search, sort])

  // Fetch when filters change
  useEffect(() => {
    setPage(1)
    fetchFeed(1)
  }, [mediaType, selectedCategory, selectedModel, search, sort, fetchFeed])

  const fetchVideoFeed = useCallback(async (pageNum = 1) => {
    const isInitial = pageNum === 1
    if (isInitial) setIsLoading(true)
    else setIsVideoLoadingMore(true)
    setVideoError(null)

    if (videoControllerRef.current) {
      videoControllerRef.current.abort()
    }
    const controller = new AbortController()
    videoControllerRef.current = controller
    const currentId = ++videoFetchIdRef.current

    try {
      const params = new URLSearchParams({
        page: String(pageNum),
        pageSize: String(videoPageSize),
        ...(videoSearchInput && { search: videoSearchInput }),
        ...(videoLanguage && { language: videoLanguage }),
        ...(videoOnly === 'video-only' || videoOnly === 'video-and-prompt' ? { hasVideo: 'true' } : {}),
        ...(videoOnly === 'video-and-prompt' ? { hasPrompt: 'true' } : {}),
      })
      const res = await fetch(`/api/go-ai-viral/seedance?${params}`, {
        signal: controller.signal,
      })
      if (!res.ok) throw new Error(`Failed to fetch video prompts: ${res.status}`)
      if (videoControllerRef.current !== controller) return
      if (currentId !== videoFetchIdRef.current) return
      const json: {
        data: SeedancePrompt[]
        pagination: { page: number; pageSize: number; total: number; totalPages: number }
        meta: { stats: SeedanceStats; availableLanguages: string[]; fetchedAt: number }
      } = await res.json()
      if (isInitial) {
        setVideoRecords(json.data)
      } else {
        setVideoRecords((prev) => {
          const seen = new Set(prev.map((r) => r.slug))
          const deduped = json.data.filter((r) => !seen.has(r.slug))
          return [...prev, ...deduped]
        })
      }
      setVideoStats(json.meta?.stats || null)
      setAvailableLanguages(json.meta?.availableLanguages || [])
      setVideoHasMore(pageNum < (json.pagination?.totalPages || 1))
    } catch (err: unknown) {
      if ((err as Error)?.name === 'AbortError') return
      const errMsg = err instanceof Error ? err.message : 'Failed to load video prompts'
      setVideoError(errMsg)
    } finally {
      if (videoControllerRef.current === controller) {
        videoControllerRef.current = null
      }
      if (currentId === videoFetchIdRef.current) {
        if (isInitial) setIsLoading(false)
        else setIsVideoLoadingMore(false)
      }
    }
  }, [videoSearchInput, videoLanguage, videoOnly])

  useEffect(() => {
    if (studioMode !== 'video-prompts') return
    setVideoPage(1)
    fetchVideoFeed(1)
  }, [studioMode, videoSearchInput, videoLanguage, videoOnly, fetchVideoFeed])

  const loadMore = useCallback(() => {
    if (studioMode === 'feed') {
      if (isLoadingMore || !hasMore) return
      const nextPage = page + 1
      setPage(nextPage)
      fetchFeed(nextPage)
    } else if (studioMode === 'video-prompts') {
      if (isVideoLoadingMore || !videoHasMore) return
      const nextPage = videoPage + 1
      setVideoPage(nextPage)
      fetchVideoFeed(nextPage)
    }
  }, [studioMode, isLoadingMore, hasMore, page, fetchFeed, isVideoLoadingMore, videoHasMore, videoPage, fetchVideoFeed])

  // Setup infinite scroll observer
  useEffect(() => {
    if (!sentinelRef.current && !videoSentinelRef.current) return

    // Clean up existing observers
    if (infiniteObserverRef.current) {
      infiniteObserverRef.current.disconnect()
      infiniteObserverRef.current = null
    }
    if (videoInfiniteObserverRef.current) {
      videoInfiniteObserverRef.current.disconnect()
      videoInfiniteObserverRef.current = null
    }

    const createObserver = (sentinel: HTMLDivElement | null, enabled: boolean) => {
      if (!sentinel || !enabled) return null
      return new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && !isLoadingMore && !isVideoLoadingMore) {
            loadMore()
          }
        },
        { rootMargin: '400px' }
      )
    }

    const feedObserver = createObserver(sentinelRef.current, studioMode === 'feed')
    const videoObserver = createObserver(videoSentinelRef.current, studioMode === 'video-prompts')

    if (feedObserver && sentinelRef.current) {
      feedObserver.observe(sentinelRef.current)
      infiniteObserverRef.current = feedObserver
    }
    if (videoObserver && videoSentinelRef.current) {
      videoObserver.observe(videoSentinelRef.current)
      videoInfiniteObserverRef.current = videoObserver
    }

    return () => {
      if (infiniteObserverRef.current) {
        infiniteObserverRef.current.disconnect()
        infiniteObserverRef.current = null
      }
      if (videoInfiniteObserverRef.current) {
        videoInfiniteObserverRef.current.disconnect()
        videoInfiniteObserverRef.current = null
      }
    }
  }, [studioMode, loadMore, isLoadingMore, isVideoLoadingMore])

  // Reset pagination when mode changes
  useEffect(() => {
    setHasMore(false)
    setIsLoadingMore(false)
    setVideoHasMore(false)
    setIsVideoLoadingMore(false)
  }, [studioMode])

  // ── Sidebar category data ────────────────────────────────────────────────────
  const categoryCounts = useMemo(() => {
    if (!stats?.categories) return {}
    return stats.categories
  }, [stats?.categories])

  const modelCounts = useMemo(() => {
    if (!stats?.recommendedModels) return {}
    return stats.recommendedModels
  }, [stats?.recommendedModels])

  // ── Render ──────────────────────────────────────────────────────────────────
  const viewingItems: ViralItem[] = selectedRecord ? records.map(fromPrompt) : selectedVideoRecord ? videoRecords.map(fromSeedance) : []
  const viewing: ViralItem | null = selectedRecord ? fromPrompt(selectedRecord) : selectedVideoRecord ? fromSeedance(selectedVideoRecord) : null

  return (
    <div className="flex h-full flex-col" style={appWrapper}>
      {/* Sub-header */}
      <div
        className="flex-shrink-0 h-12 flex items-center justify-between gap-3 px-3 sm:px-6 z-10"
        style={{
          borderBottom: '1px solid var(--border-color)',
          background: 'rgba(0,0,0,0.2)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div className="flex items-center gap-2">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center"
            style={{ ...iconBadge }}
          >
            <Video size={13} className="text-black" />
          </div>
          <span className="hidden text-sm font-semibold tracking-tight sm:inline">SmartVideo GO AI</span>
          <span
            className="hidden text-xs px-2 py-0.5 rounded-full sm:inline"
            style={{ background: 'rgba(34,211,238,0.1)', color: 'var(--color-primary)' }}
          >
            {stats?.total || '—'} prompts
          </span>
        </div>

        {/* Media type tabs */}
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto p-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)' }}>
          <button
            onClick={() => setStudioMode('feed')}
            className="relative px-3 py-1 rounded-md text-xs font-medium transition-all flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap"
            style={tabStyle(studioMode === 'feed')}
            aria-pressed={studioMode === 'feed'}
          >
            <Grid size={10} />
            Feed
          </button>
          <button
            onClick={() => setStudioMode('video-prompts')}
            className="relative px-3 py-1 rounded-md text-xs font-medium transition-all flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap"
            style={tabStyle(studioMode === 'video-prompts')}
            aria-pressed={studioMode === 'video-prompts'}
          >
            <Video size={10} />
            Video Prompts
          </button>
          <button
            onClick={() => router.push('/academy')}
            style={tabStyle(false)}
            className="relative px-3 py-1 rounded-md text-xs font-medium transition-all flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap"
          >
            <BookOpen size={10} />
            Academy
          </button>
        </div>
      </div>

      {/* Content area */}
      <button
        type="button"
        onClick={() => setFiltersOpen((open) => !open)}
        aria-expanded={filtersOpen}
        aria-controls="go-viral-filters"
        className="md:hidden flex-shrink-0 px-4 py-2 text-left text-xs font-medium text-white/70 border-b border-white/5"
      >
        Filters
      </button>
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* ── Sidebar (Side Menu) ── */}
        <aside id="go-viral-filters" className={`${filtersOpen ? 'block max-h-[50vh]' : 'hidden md:block'} flex-shrink-0 w-full md:w-64 md:max-h-none border-r border-white/5 overflow-y-auto custom-scrollbar`}>
          <div className="p-4 space-y-5">
             {/* Search */}
             <div>
               <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                 Search
               </p>
               <div className="relative">
                 <Search
                   size={14}
                   className="absolute left-3 top-2.5"
                   style={{ color: semantic.textMuted }}
                 />
                 <input
                   type="text"
                   value={studioMode === 'video-prompts' ? videoSearchInput : searchInput}
                   onChange={(e) => {
                     if (studioMode === 'video-prompts') {
                       setVideoSearchInput(e.target.value)
                     } else {
                       setSearchInput(e.target.value)
                     }
                   }}
                   placeholder={studioMode === 'video-prompts' ? 'Search video prompts...' : 'Search prompts, tags...'}
                   aria-label="Search prompts"
                   className="w-full rounded-xl bg-white/5 border border-white/10 px-9 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-cyan-400/50 transition-colors"
                 />
               </div>
             </div>

              {studioMode === 'video-prompts' && (
                <div>
                  <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                    Availability
                  </p>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => { setVideoOnly('video-and-prompt'); setVideoPage(1) }}
                      className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                      style={optionStyle(videoOnly === 'video-and-prompt')}
                    >
                      With video + prompt
                    </button>
                    <button
                      onClick={() => { setVideoOnly('video-only'); setVideoPage(1) }}
                      className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                      style={optionStyle(videoOnly === 'video-only')}
                    >
                      With video only
                    </button>
                    <button
                      onClick={() => { setVideoOnly('all'); setVideoPage(1) }}
                      className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                      style={optionStyle(videoOnly === 'all')}
                    >
                      All prompts
                    </button>
                  </div>
                </div>
              )}

            {/* Sort */}
            <div>
              <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                Sort By
              </p>
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => setSort('newest')}
                  className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                  style={optionStyle(sort === 'newest')}
                >
                  Newest first
                </button>
                <button
                  onClick={() => setSort('oldest')}
                  className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                  style={optionStyle(sort === 'oldest')}
                >
                  Oldest first
                </button>
              </div>
            </div>

            {/* Categories */}
            <div>
              <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                Categories
              </p>
              <div className="flex flex-col gap-1 max-h-80 overflow-y-auto custom-scrollbar">
                <button
                  onClick={() => { setSelectedCategory(''); setPage(1) }}
                  className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                  style={optionStyle(selectedCategory === '')}
                >
                  All categories
                </button>
                {availableCategories.map((cat) => {
                  const count = categoryCounts[cat]?.total || 0
                  return (
                    <button
                      key={cat}
                      onClick={() => { setSelectedCategory(cat); setPage(1) }}
                      className="flex items-center justify-between text-left px-3 py-2 rounded-lg text-sm transition-all"
                      style={optionStyle(selectedCategory === cat)}
                    >
                      <span className="capitalize">{cat.replace(/-/g, ' ')}</span>
                      <span
                        className="text-xs px-1.5 py-0.25 rounded-full"
                        style={{
                          background: selectedCategory === cat
                            ? 'rgba(34,211,238,0.2)'
                            : 'rgba(255,255,255,0.05)',
                          color: selectedCategory === cat ? 'var(--color-primary)' : semantic.textMuted,
                        }}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Recommended models */}
            <div>
              <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                Recommended Model
              </p>
              <div className="flex flex-col gap-1 max-h-64 overflow-y-auto custom-scrollbar">
                <button
                  onClick={() => { setSelectedModel(''); setPage(1) }}
                  className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                  style={optionStyle(selectedModel === '')}
                >
                  All models
                </button>
                {availableModels.map((model) => {
                  const count = modelCounts[model] || 0
                  return (
                    <button
                      key={model}
                      onClick={() => { setSelectedModel(model); setPage(1) }}
                      className="flex items-center justify-between text-left px-3 py-2 rounded-lg text-sm transition-all"
                      style={optionStyle(selectedModel === model)}
                    >
                      <span>{getModelDisplay(model)}</span>
                      <span
                        className="text-xs px-1.5 py-0.25 rounded-full"
                        style={{
                          background: selectedModel === model
                            ? 'rgba(34,211,238,0.2)'
                            : 'rgba(255,255,255,0.05)',
                          color: selectedModel === model ? 'var(--color-primary)' : semantic.textMuted,
                        }}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

             {/* View mode */}
             <div>
               <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                 View
               </p>
               <div className="flex gap-1 p-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)' }}>
                 <button
                   onClick={() => setViewMode('grid')}
                   className="rounded-md p-1.5 text-xs transition-all"
                   style={optionStyle(viewMode === 'grid')}
                   aria-label="Grid view"
                   title="Grid view"
                 >
                   <Grid size={14} />
                 </button>
                 <button
                   onClick={() => setViewMode('list')}
                   className="rounded-md p-1.5 text-xs transition-all"
                   style={optionStyle(viewMode === 'list')}
                   aria-label="List view"
                   title="List view"
                 >
                   <List size={14} />
                 </button>
               </div>
             </div>

             {studioMode === 'video-prompts' && (
               <div>
                 <p className="text-xs font-medium mb-2" style={{ color: semantic.textLabel }}>
                   Source Language
                 </p>
                 <div className="flex flex-col gap-1 max-h-64 overflow-y-auto custom-scrollbar">
                   <button
                     onClick={() => { setVideoLanguage(''); setVideoPage(1) }}
                     className="text-left px-3 py-2 rounded-lg text-sm transition-all"
                     style={optionStyle(videoLanguage === '')}
                   >
                     All languages
                   </button>
                   {availableLanguages.map((lang) => (
                     <button
                       key={lang}
                       onClick={() => { setVideoLanguage(lang); setVideoPage(1) }}
                       className="text-left px-3 py-2 rounded-lg text-sm transition-all capitalize"
                       style={optionStyle(videoLanguage === lang)}
                     >
                       {lang}
                     </button>
                   ))}
                 </div>
               </div>
             )}
           </div>
         </aside>

        {/* ── Main Feed ── */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar relative">
          {(studioMode === 'feed' ? isLoadingMore : isVideoLoadingMore) && (studioMode === 'feed' ? page : videoPage) > 1 && (
            <div className="absolute inset-0 z-10 flex items-start justify-center pt-4 pointer-events-none">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
            </div>
          )}
          {isLoading && (studioMode === 'feed' ? page : videoPage) === 1 ? (
            <div className="p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: pageSize }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-video rounded-xl border border-white/10 bg-white/[0.02] animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : studioMode === 'feed' && error && records.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-red-400">{error}</p>
              <button
                onClick={() => fetchFeed(1)}
                className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold"
                style={buttons.primary}
              >
                Retry
              </button>
            </div>
          ) : studioMode === 'feed' && records.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-white/50 text-sm">No prompts match your current filters.</p>
              <button
                onClick={() => {
                  setSearch('')
                  setSearchInput('')
                  setSelectedCategory('')
                  setSelectedModel('')
                  setMediaType('all')
                  setSort('newest')
                }}
                className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold"
                style={buttons.primary}
              >
                Clear all filters
              </button>
            </div>
          ) : studioMode === 'video-prompts' && videoError && videoRecords.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-red-400">{videoError}</p>
              <button
                onClick={() => fetchVideoFeed(1)}
                className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold"
                style={buttons.primary}
              >
                Retry
              </button>
            </div>
          ) : studioMode === 'video-prompts' && videoRecords.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-white/50 text-sm">No video prompts match your current filters.</p>
               <button
                  onClick={() => {
                    setVideoSearchInput('')
                    setVideoLanguage('')
                    setVideoOnly('video-and-prompt')
                  }}
                 className="mt-4 rounded-xl px-4 py-2 text-sm font-semibold"
                 style={buttons.primary}
               >
                 Clear all filters
               </button>
            </div>
          ) : (
            <div className="p-6">
              {studioMode === 'feed' ? (
                viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {records.map((record) => (
                      <PromptCard
                        key={record.id}
                        record={record}
                        isSelected={selectedRecord?.id === record.id}
                        onSelect={setSelectedRecord}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {records.map((record) => (
                      <button
                        key={record.id}
                        onClick={() => setSelectedRecord(record)}
                        className={classNames(
                          'w-full text-left flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-all',
                          selectedRecord?.id === record.id
                            ? 'border-cyan-400/50 bg-cyan-400/[0.03]'
                            : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                        )}
                      >
                         <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg">
                           <ListRowThumbnail record={record} />
                         </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-white line-clamp-1">{record.title}</h3>
                          <p className="text-xs text-white/40 line-clamp-1">
                            Prompt: {record.prompt.slice(0, 80)}
                            {record.prompt.length > 80 && '...'}
                          </p>
                           <div className="mt-1 flex items-center gap-3 text-xs" style={{ color: semantic.textMuted }}>
                              <span>@{record.source?.author?.handle}</span>
                              <span>•</span>
                              <span>{formatDate(record.source?.publishedAt)}</span>
                            </div>
                            {record.source?.engagement && (
                              <div className="mt-1 flex items-center gap-3 text-[10px]" style={{ color: semantic.textMuted }}>
                                <span className="flex items-center gap-1">
                                  <Heart size={10} className="fill-white/30 text-white" />
                                  {formatNumber(record.source.engagement.likes)}
                                </span>
                                {record.source.engagement.reposts ? (
                                  <span className="flex items-center gap-1">
                                    <Repeat2 size={10} />
                                    {formatNumber(record.source.engagement.reposts)}
                                  </span>
                                ) : null}
                                {record.source.engagement.replies ? (
                                  <span className="flex items-center gap-1">
                                    <MessageCircle size={10} />
                                    {formatNumber(record.source.engagement.replies)}
                                  </span>
                                ) : null}
                                {record.source.engagement.likes != null && record.source.engagement.likes >= 50 && (
                                  <span className="flex items-center gap-1 text-red-400">
                                    <Flame size={10} />
                                    Viral
                                  </span>
                                )}
                              </div>
                            )}
                        </div>
                        <ChevronRight size={14} style={{ color: semantic.textMuted }} />
                      </button>
                    ))}
                  </div>
                )
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {videoRecords.map((record) => (
                    <VideoPromptCard
                      key={record.slug}
                      record={record}
                      onSelect={setSelectedVideoRecord}
                    />
                  ))}
                </div>
              )}

              {/* Infinite scroll sentinel */}
              {studioMode === 'feed' && hasMore && (
                <div ref={sentinelRef} className="h-8 w-full" aria-hidden="true" />
              )}
              {studioMode === 'video-prompts' && videoHasMore && (
                <div ref={videoSentinelRef} className="h-8 w-full" aria-hidden="true" />
              )}

              {/* Loading indicator */}
              {(studioMode === 'feed' ? isLoadingMore : isVideoLoadingMore) && (
                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-white/50">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
                  <span>Loading more...</span>
                </div>
              )}

              {/* End of results */}
              {studioMode === 'feed' && !hasMore && records.length > 0 && (
                <div className="mt-6 text-center text-xs text-white/30">
                  — End of feed —
                </div>
              )}
              {studioMode === 'video-prompts' && !videoHasMore && videoRecords.length > 0 && (
                <div className="mt-6 text-center text-xs text-white/30">
                  — End of video prompts —
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* One viewer for feed pictures, feed videos and video prompts */}
      {viewing && (
        <ViralViewer
          item={viewing}
          items={viewingItems}
          covered={!!styleItem}
          onSelect={(next) => (selectedRecord ? setSelectedRecord(next.record as PromptRecord) : setSelectedVideoRecord(next.record as SeedancePrompt))}
          onClose={() => { setSelectedRecord(null); setSelectedVideoRecord(null) }}
          onCreateStyle={setStyleItem}
        />
      )}

      {styleItem && (
        <StudioTargetPicker
          mediaType={styleItem.sourceType as 'image' | 'video'}
          targets={styleItem.sourceType === 'video' ? VIDEO_DEMO_CREATE_TARGETS : undefined}
          onClose={() => setStyleItem(null)}
          record={{
            title: styleItem.title,
            prompt: styleItem.prompt,
            fullPrompt: styleItem.prompt,
            mediaType: styleItem.sourceType as 'image' | 'video',
            media: (styleItem.record as PromptRecord).media,
            outputUrl: (styleItem.record as SeedancePrompt).outputUrl || null,
            detailHref: styleItem.sourceUrl || null,
          }}
          onSelectTarget={(target, recordData) => {
            const handoff = createViralHandoff({ target, record: recordData })
            try {
              localStorage.setItem('storyboard_to_studio', JSON.stringify(handoff))
            } catch {
              // ignore
            }
            setStyleItem(null)
            emitSendTo(target)
          }}
        />
      )}
    </div>
  )
}
