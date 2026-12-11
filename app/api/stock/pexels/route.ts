import { NextRequest, NextResponse } from 'next/server'

/**
 * Free stock photos and videos (Pexels) for the personalization upload zones.
 * The API key stays on the server (PEXELS_API_KEY). Without it the picker reports "not available" instead of failing.
 * Read-only search: it stores nothing and sends only the search words to Pexels.
 */
export const runtime = 'nodejs'

type PexelsPhoto = { id: number; url: string; photographer?: string; src?: { medium?: string; large2x?: string; original?: string } }
type PexelsVideo = { id: number; url: string; image: string; user?: { name?: string }; video_files?: Array<{ link: string; width: number; file_type: string }> }
type StockItem = { id: string; name: string; thumb: string; src: string; kind: 'images' | 'videos'; credit: string; link: string }

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 80)
  const kind = req.nextUrl.searchParams.get('kind') === 'videos' ? 'videos' : 'images'
  const page = Math.min(20, Math.max(1, Number(req.nextUrl.searchParams.get('page')) || 1))
  const headers: Record<string, string> = {}
  if (process.env.PEXELS_API_KEY) headers.Authorization = process.env.PEXELS_API_KEY
  const base = kind === 'videos' ? 'https://api.pexels.com/videos' : 'https://api.pexels.com/v1'
  const url = q
    ? `${base}/search?query=${encodeURIComponent(q)}&per_page=18&page=${page}`
    : `${base}/${kind === 'videos' ? 'popular' : 'curated'}?per_page=18&page=${page}`
  let res: Response
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
  } catch {
    return NextResponse.json({ error: 'unreachable' }, { status: 502 })
  }
  if (res.status === 401 || res.status === 403) return NextResponse.json({ error: 'not_configured' }, { status: 503 })
  if (!res.ok) return NextResponse.json({ error: `upstream_${res.status}` }, { status: 502 })
  const data = (await res.json()) as { photos?: PexelsPhoto[]; videos?: PexelsVideo[] }
  const items: StockItem[] = kind === 'videos'
    ? (data.videos ?? []).flatMap((v) => {
        const files = (v.video_files ?? []).filter((f) => f.file_type === 'video/mp4' && f.width <= 1920)
        const best = files.sort((a, b) => b.width - a.width)[0]
        return best ? [{ id: String(v.id), name: `pexels-video-${v.id}`, thumb: String(v.image), src: best.link, kind: 'videos' as const, credit: String(v.user?.name ?? ''), link: String(v.url) }] : []
      })
    : (data.photos ?? []).map((p) => ({ id: String(p.id), name: `pexels-${p.id}`, thumb: String(p.src?.medium), src: String(p.src?.large2x || p.src?.original), kind: 'images' as const, credit: String(p.photographer ?? ''), link: String(p.url) }))
  // private: Netlify's CDN keys its cache on the path, not on q/kind/page, so a shared cache
  // would hand every search the first answer. The browser still caches each URL for 5 minutes.
  return NextResponse.json({ items }, { headers: { 'Cache-Control': 'private, max-age=300' } })
}
