import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { MOTION_TEMPLATES } from '@/data/motionRecipeCatalog'

/**
 * /api/motion-studio/capture and /api/motion-studio/director with every
 * external dependency mocked: Clerk, the entitlement check, the guarded
 * browser, Supabase storage, the user's OpenAI key and OpenAI itself.
 */

class FakeSsrfError extends Error {}

let userId: string | null = 'user_1'
let entitled = true
const upload = vi.fn()
const signUpload = vi.fn()
const capture = vi.fn()
const realFetch = globalThis.fetch

function mockCommon() {
  vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId }) }))
  vi.doMock('@/access/apiRequireEntitlement', () => ({
    requireApiEntitlement: async () => (userId ? (entitled ? { allowed: true } : { allowed: false, status: 403 }) : { allowed: false, status: 401 }),
    entitlementForbiddenResponse: () => new Response(JSON.stringify({ error: 'FORBIDDEN' }), { status: 403 }),
  }))
  vi.doMock('@/access/entitlements', () => ({ ENTITLEMENTS: { SMARTVIDEO_GO: 'smartvideo_go' } }))
}

const post = (path: string, body: unknown, cookie?: string) =>
  new NextRequest(new URL(`http://localhost${path}`), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.resetModules()
  userId = 'user_1'
  entitled = true
  upload.mockReset().mockResolvedValue({ error: null })
  signUpload.mockReset().mockImplementation(async (path: string) => ({ data: { signedUrl: `https://storage.test/sign/${path}?token=t` }, error: null }))
  capture.mockReset().mockResolvedValue({
    url: 'https://acme.test/',
    title: 'Acme',
    page: Buffer.from('page'),
    pageHeight: 1746,
    crops: [Buffer.from('c1'), Buffer.from('c2')],
    images: [Buffer.from('i1')],
    logo: Buffer.from('logo'),
    brand: { background: '#ffffff', text: '#111111', accent: '#ff5500', fontFamily: 'Inter' },
  })
  mockCommon()
  vi.doMock('@/src/server/browserDiscovery', () => ({
    BrowserSsrfError: FakeSsrfError,
    capturePageScreenshots: capture,
    captureHasWords: (c: { title?: string; content?: { headline?: string } }) => Boolean(c.title || c.content?.headline),
    CAPTURE_VIEWPORT: { width: 1920, height: 1080 },
    CAPTURE_DEVICE_SCALE: 2,
  }))
  vi.doMock('@/lib/supabase', () => ({
    createServerClient: () => ({
      storage: {
        from: () => ({
          upload,
          createSignedUploadUrl: signUpload,
          getPublicUrl: (path: string) => ({ data: { publicUrl: `https://storage.test/${path}` } }),
        }),
      },
    }),
  }))
})

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('POST /api/motion-studio/capture', () => {
  it('answers 200 with the site\'s words and no picture when the page could not be photographed in time', async () => {
    capture.mockResolvedValue({
      url: 'https://acme.test/', title: 'Acme', page: null, pageHeight: 1080, crops: [], images: [], logo: null,
      content: { headline: 'Ship faster', description: '', headings: [], ctas: ['Start free'], nav: [] },
      brand: { background: '#ffffff', text: '#111111', accent: null, fontFamily: null },
    })
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', { url: 'acme.test' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ partial: true, page: { url: '' }, pages: [], title: 'Acme', content: { headline: 'Ship faster' } })
    expect(upload).not.toHaveBeenCalledWith(expect.stringContaining('page.jpg'), expect.anything(), expect.anything())
  })

  it('answers 502 when there is neither a picture nor any words', async () => {
    capture.mockResolvedValue({ url: 'https://acme.test/', title: '', page: null, pageHeight: 1080, crops: [], images: [], logo: null, content: { headline: '', description: '', headings: [], ctas: [], nav: [] }, brand: {} })
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', { url: 'acme.test' }))
    expect(res.status).toBe(502)
  })

  it('captures the page and returns stored URLs under the caller prefix', async () => {
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', { url: 'acme.test' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(capture).toHaveBeenCalledWith('https://acme.test')
    expect(body.page.url).toMatch(/^https:\/\/storage\.test\/user_1\/motion-capture\/[^/]+\/page\.jpg$/)
    expect(body.crops).toHaveLength(2)
    expect(body.images).toEqual([expect.stringMatching(/\/image-1\.jpg$/)])
    expect(body.logo).toMatch(/\/logo\.png$/)
    expect(body.page).toMatchObject({ width: 3840, height: 3492 })
    expect(body.brand.accent).toBe('#ff5500')
    expect(body.transient).toBe(false)
    expect(upload).toHaveBeenCalledTimes(5) // page, 2 crops, 1 site image, logo
  })

  it('stores every captured route, the cutouts and the empty plate, and returns the site content', async () => {
    capture.mockResolvedValueOnce({
      url: 'https://acme.test/',
      title: 'Acme',
      page: Buffer.from('page'),
      pageHeight: 1746,
      crops: [Buffer.from('c1')],
      images: [],
      logo: null,
      content: { description: '', headline: 'Ship faster', headings: ['Plan'], ctas: ['Start free'], nav: [] },
      layout: { pageH: 1746, sections: [], cards: [{ x: 1, y: 2, width: 300, height: 200 }] },
      cutouts: { nav: Buffer.from('nav'), search: Buffer.from('s'), button: null },
      emptyPlate: Buffer.from('empty'),
      routes: [{ name: 'pricing', path: '/pricing', url: 'https://acme.test/pricing', page: Buffer.from('p2'), pageHeight: 1200, layout: { pageH: 1200, sections: [], cards: [] }, crops: [] }],
      brand: { background: null, text: null, accent: null, fontFamily: null },
    })
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const body = await (await POST(post('/api/motion-studio/capture', { url: 'acme.test' }))).json()
    expect(body.pages.map((p: { path: string }) => p.path)).toEqual(['/', '/pricing'])
    expect(body.pages[1]).toMatchObject({ url: expect.stringMatching(/\/page-pricing\.jpg$/), width: 3840, height: 2400 })
    expect(body.pages[0].layout.cards).toHaveLength(1)
    expect(body.cutouts).toEqual({ nav: expect.stringMatching(/\/nav\.jpg$/), search: expect.stringMatching(/\/float-search\.png$/), button: null })
    expect(body.emptyPlate).toMatch(/\/page-empty\.jpg$/)
    expect(body.content.headline).toBe('Ship faster')
    expect(body.logo).toBeNull()
    expect(upload).toHaveBeenCalledTimes(6) // page, pricing page, crop, nav, search, empty plate
  })

  it('requires a signed-in user', async () => {
    userId = null
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', { url: 'https://acme.test' }))
    expect(res.status).toBe(401)
    expect(capture).not.toHaveBeenCalled()
  })

  it('requires the SmartVideo GO entitlement', async () => {
    entitled = false
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', { url: 'https://acme.test' }))
    expect(res.status).toBe(403)
    expect(capture).not.toHaveBeenCalled()
  })

  it('refuses addresses the SSRF gate rejects', async () => {
    capture.mockRejectedValueOnce(new FakeSsrfError('private address'))
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', { url: 'http://169.254.169.254/' }))
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('URL_REJECTED')
    expect(upload).not.toHaveBeenCalled()
  })

  it('rejects a missing URL', async () => {
    const { POST } = await import('@/app/api/motion-studio/capture/route')
    const res = await POST(post('/api/motion-studio/capture', {}))
    expect(res.status).toBe(400)
  })
})

describe('POST /api/motion-studio/upload', () => {
  const file = { name: 'Theme song.mp3', type: 'audio/mpeg', size: 4_000_000 }

  it("hands out a one-time upload address under the caller's own prefix", async () => {
    const { POST } = await import('@/app/api/motion-studio/upload/route')
    const res = await POST(post('/api/motion-studio/upload', file))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.uploadUrl).toMatch(/^https:\/\/storage\.test\/sign\/smartvideo\/user_1\/motion-media\/[0-9a-f-]+-Theme-song\.mp3\?token=t$/)
    expect(body.url).toMatch(/^https:\/\/storage\.test\/smartvideo\/user_1\/motion-media\/[0-9a-f-]+-Theme-song\.mp3$/)
  })

  it('refuses other kinds of file, empty or oversized files, and signed-out callers', async () => {
    const { POST } = await import('@/app/api/motion-studio/upload/route')
    expect((await POST(post('/api/motion-studio/upload', { ...file, type: 'text/html' }))).status).toBe(400)
    expect((await POST(post('/api/motion-studio/upload', { ...file, size: 0 }))).status).toBe(400)
    expect((await POST(post('/api/motion-studio/upload', { ...file, size: 101 * 1024 * 1024 }))).status).toBe(400)
    expect(signUpload).not.toHaveBeenCalled()
    userId = null
    expect((await POST(post('/api/motion-studio/upload', file))).status).toBe(401)
  })

  it('answers 503 when storage cannot sign an upload, so the file stays tab-only', async () => {
    signUpload.mockResolvedValue({ data: null, error: { message: 'bucket missing' } })
    const { POST } = await import('@/app/api/motion-studio/upload/route')
    expect((await POST(post('/api/motion-studio/upload', file))).status).toBe(503)
  })
})

describe('POST /api/motion-studio/director', () => {
  const shot = MOTION_TEMPLATES[0]

  function mockOpenAi(output: unknown, status = 200) {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(status === 200 ? { output_text: JSON.stringify(output) } : { error: { message: 'bad key' } }), { status }),
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch
    return fetchMock
  }

  it('returns a validated storyboard using the user key', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    const fetchMock = mockOpenAi({
      title: 'Acme',
      summary: '',
      palette: { background: '#ffffff', text: '#000000', accent: '#ff0000' },
      scenes: [
        { kind: 'title', recipeId: '', durationSec: 3, headline: 'Acme', caption: '', transition: 'cut' },
        { kind: 'shot', recipeId: shot.id, durationSec: 5, headline: 'Fast', caption: '', transition: 'cut' },
        { kind: 'shot', recipeId: 'invented/one/Fake', durationSec: 5, headline: 'x', caption: '', transition: 'cut' },
      ],
    })
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'Launch film', durationSec: 10 }))
    expect(res.status).toBe(200)
    const { plan } = await res.json()
    expect(plan.scenes.map((s: { recipeId: string }) => s.recipeId)).toEqual(['', shot.id])
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-user')
    const sent = JSON.parse(String(init.body))
    expect(sent.text.format).toMatchObject({ type: 'json_schema', strict: true })
    expect(sent.instructions).toContain(shot.id)
  })

  it('a picked card is used whatever its look family (Fracture, dark-only, on a light site came back with no scenes)', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    const fetchMock = mockOpenAi({
      title: 'Acme',
      summary: '',
      palette: { background: '#ffffff', text: '#000000', accent: '#ff0000' },
      scenes: [
        { kind: 'title', recipeId: '', durationSec: 3, headline: 'Acme', caption: '', transition: 'cut' },
        { kind: 'shot', recipeId: shot.id, durationSec: 5, headline: 'Fast', caption: '', transition: 'cut' },
      ],
    })
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'Launch film', durationSec: 10, requiredRecipes: [shot.id], siteGround: 'light' }))
    expect(res.status).toBe(200)
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const sent = JSON.parse(String(init.body))
    expect(sent.instructions).toMatch(/requiredRecipes: a card the person picked is always used, whatever its look family/)
    expect(sent.instructions).toMatch(/Never return an empty plan/)
  })

  it('asks for a key when the user has none', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => null }))
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'x' }))
    expect(res.status).toBe(401)
    expect((await res.json()).error).toBe('OPENAI_KEY_REQUIRED')
  })

  it('validates edit ops against the clips it was sent', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    mockOpenAi({
      reply: 'Renamed it.',
      ops: [
        { op: 'set_text', clipId: 'c1', recipeId: '', seconds: 0, text: 'New headline', background: '', accent: '' },
        { op: 'remove', clipId: 'other', recipeId: '', seconds: 0, text: '', background: '', accent: '' },
      ],
    })
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'edit', instruction: 'rename the opener', clips: [{ id: 'c1', recipe: 'title', seconds: 2 }] }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ reply: 'Renamed it.', ops: [{ op: 'set_text', clipId: 'c1', text: 'New headline' }] })
  })

  it('answers a question about the storyboard and says whether it asks for a change', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    const fetchMock = mockOpenAi({ reply: 'I opened on your headline.', revise: false })
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(
      post('/api/motion-studio/director', {
        mode: 'chat',
        message: 'why this opening?',
        plan: { title: 'Acme film', summary: 's', scenes: [{ kind: 'title', recipeId: '', durationSec: 3, headline: 'Ship faster', caption: '' }] },
        capture: { title: 'Acme', url: 'https://acme.io', content: { headline: 'Ship faster' } },
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ reply: 'I opened on your headline.', revise: false })
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(String(init.body)).input[0].content[0].text).toContain('why this opening?')
    const empty = await POST(post('/api/motion-studio/director', { mode: 'chat', message: '  ' }))
    expect(empty.status).toBe(400)
  })

  it('runs the co-creation steps: brief, directions and a catalog-only shot mapping', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    const { MOTION_TEMPLATES } = await import('@/data/motionRecipeCatalog')
    const shot = MOTION_TEMPLATES[3]
    const ask = (mode: string, raw: unknown, extra: Record<string, unknown> = {}) => {
      mockOpenAi(raw)
      return import('@/app/api/motion-studio/director/route').then(({ POST }) => POST(post('/api/motion-studio/director', { mode, prompt: 'Launch film for Acme', ...extra })))
    }
    const brief = await ask('brief', { rows: [{ item: 'Positioning', judgment: 'Fast', evidence: 'headline' }], questions: ['a', 'b', 'c', 'd'] })
    expect(brief.status).toBe(200)
    expect((await brief.json()).brief.questions).toHaveLength(3)
    const dir = await ask('direction', { directions: [{ name: 'Clean', claim: 'Quiet', keywords: [], look: '', motion: '', why: '', tradeoff: '' }], recommended: 0 })
    expect((await dir.json()).options.directions[0].name).toBe('Clean')
    const map = await ask('mapping', { rows: [{ feature: 'Speed', firstShot: shot.id, altShot: 'fake/none/X', expresses: '', pageState: 'hero' }, { feature: 'Bad', firstShot: 'fake/none/X', altShot: '', expresses: '', pageState: '' }] }, { requiredRecipes: [shot.id] })
    expect((await map.json()).mapping).toEqual([{ feature: 'Speed', firstShot: shot.id, altShot: '', expresses: '', pageState: 'hero' }])
    const none = await ask('brief', {}, { prompt: '  ' })
    expect(none.status).toBe(400)
  })

  it('asks once more when the plan has too few scenes for the length', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    const shot = MOTION_TEMPLATES[3]
    const scene = (headline: string) => ({ kind: 'shot', recipeId: shot.id, durationSec: 4, headline, caption: '', transition: 'cut', feature: '', action: '', asset: '', sfx: '' })
    const plan = (n: number) => ({ title: 't', summary: '', palette: { background: '#111111', text: '#ffffff', accent: '#ec008c' }, scenes: Array.from({ length: n }, (_, i) => scene(`Scene ${i + 1}`)) })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ output_text: JSON.stringify(plan(2)) }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ output_text: JSON.stringify(plan(7)) }), { status: 200 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'Promo', durationSec: 30 }))
    const { plan: got } = await res.json()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(got.scenes.length).toBe(7)
    const first = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))
    expect(JSON.parse(first.input[0].content[0].text).targetScenes).toBe(8)
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)).input[0].content[0].text).toContain('Your plan had 2 scenes')
  })

  it('maps a rejected OpenAI key to 401', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-bad' }))
    mockOpenAi({}, 401)
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'x' }))
    expect(res.status).toBe(401)
    expect((await res.json()).code).toBe('OPENAI_KEY_REJECTED')
  })

  it('does not call a 403 a bad key: tries the fallback models, then reports access denied', async () => {
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-ok' }))
    const fetchMock = mockOpenAi({ error: { message: 'no access to model' } }, 403)
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'x' }))
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('OPENAI_ACCESS_DENIED')
    expect(fetchMock).toHaveBeenCalledTimes(3) // gpt-6-astra, gpt-4o, gpt-4o-mini
  })

  it('requires a signed-in user before calling OpenAI', async () => {
    userId = null
    vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
    const fetchMock = mockOpenAi({})
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(post('/api/motion-studio/director', { mode: 'plan', prompt: 'x' }))
    expect(res.status).toBe(401)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
