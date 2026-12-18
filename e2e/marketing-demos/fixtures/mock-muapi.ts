import type { BrowserContext, Page, Route } from '@playwright/test';
import fs from 'fs';
import path from 'path';

export const DEMO_ORIGIN = process.env.DEMO_BASE_URL || 'http://localhost:3111';
const FAKE_MUAPI_KEY = 'demo-fake-muapi-key';
const FAKE_OPENAI_KEY = 'demo-fake-openai-key';
// Real sample media served as the "generated" result. Never calls a paid provider.
export const SAMPLE_MEDIA = {
  image: 'public/media/promptfeed/previews/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg',
  video: 'public/media/promptfeed/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4',
  audio: 'public/motion-studio/sfxlib/crowd/applause-rhythmic-loop.mp3',
};
const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg',
};
export type MediaKind = 'image' | 'video' | 'audio';
/** Per-studio overrides so the "generated" result matches the prompt on screen. */
export type MediaFiles = Partial<Record<MediaKind, string[]>>;

export type MockStats = { muapiRequests: number; unmockedExternal: string[]; apiErrors: string[] };

/** Bypass cookie, fake keys, and MuAPI mocks that return real sample media. */
export async function installDemoMocks(
  context: BrowserContext,
  page: Page,
  opts: { resultKind?: MediaKind; files?: MediaFiles; mediaOrigin?: string; mediaExtensions?: boolean; videoPoster?: string } = {},
): Promise<MockStats> {
  const stats: MockStats = { muapiRequests: 0, unmockedExternal: [], apiErrors: [] };
  await context.addCookies([{ name: '__e2e_auth_bypass', value: '1', url: DEMO_ORIGIN }]);
  await page.addInitScript(
    ([m, o]) => {
      try {
        localStorage.setItem('muapi_key', m);
        localStorage.setItem('openai_key', o);
      } catch {
        /* storage blocked */
      }
    },
    [FAKE_MUAPI_KEY, FAKE_OPENAI_KEY],
  );

  // Where result media appears to live (shown on screen in a few studios); defaults to the dev server.
  const MEDIA_ORIGIN = opts.mediaOrigin ?? DEMO_ORIGIN;
  const kind = opts.resultKind ?? 'image';
  const fileFor = (k: MediaKind, i: number): string => {
    const list = opts.files?.[k];
    return path.resolve(process.cwd(), list?.length ? list[i % list.length] : SAMPLE_MEDIA[k]);
  };
  await page.route(`${MEDIA_ORIGIN}/__demo_media__/**`, async (route: Route) => {
    const m = new URL(route.request().url()).pathname.match(/__demo_media__\/(image|video|audio|sink)(?:\/(\d+))?(?:\.\w+)?$/);
    if (!m || m[1] === 'sink') return route.fulfill({ status: 200, body: '' });
    // Like a real CDN: a plain <img> request for a video URL gets its poster frame, video requests get the video.
    const accept = route.request().headers()['accept'] ?? '';
    if (m[1] === 'video' && opts.videoPoster && accept.includes('image/') && !accept.includes('video/')) {
      const poster = path.resolve(process.cwd(), opts.videoPoster);
      return route.fulfill({ status: 200, contentType: CONTENT_TYPES[path.extname(poster)] ?? 'image/jpeg', body: fs.readFileSync(poster) });
    }
    const file = fileFor(m[1] as MediaKind, Number(m[2] ?? 0));
    await route.fulfill({
      status: 200,
      contentType: CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
      body: fs.readFileSync(file),
    });
  });
  // Some studios decide image-vs-video from the URL extension, so a studio can ask for realistic file extensions.
  const EXT: Record<MediaKind, string> = { image: '.jpg', video: '.mp4', audio: '.mp3' };
  const mediaUrl = (k: MediaKind, i = 0) => `${MEDIA_ORIGIN}/__demo_media__/${k}/${i}${opts.mediaExtensions ? EXT[k] : ''}`;
  const resultUrl = mediaUrl(kind);
  const resultUrls = Array.from({ length: Math.max(1, opts.files?.[kind]?.length ?? 1) }, (_, i) => mediaUrl(kind, i));

  // Studios call the same-origin proxy /api/api/v1/*, not api.muapi.ai directly.
  // Mock both so nothing reaches the paid provider.
  const handler = async (route: Route) => {
    stats.muapiRequests += 1;
    const req = route.request();
    const url = req.url();
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (/\/upload_file/.test(url)) return json({ url: mediaUrl('image', 0) });
    if (/predictions\/[^/]+\/result/.test(url)) {
      return json({ status: 'completed', url: resultUrl, outputs: resultUrls, images: resultUrls });
    }
    if (/account\/balance/.test(url)) return json({ balance: 1000 });
    if (req.method() === 'POST') return json({ request_id: `demo-${Date.now()}`, status: 'processing' });
    return json({ ok: true });
  };
  await page.route('**/api/api/v1/**', handler);
  await page.route('**/api.muapi.ai/**', handler);
  // Upload helpers use /api/v1/upload_file (no double /api) plus binary-upload routes.
  await page.route('**/api/v1/upload_file', handler);
  await page.route('**/api/v1/get_upload_url', handler);
  await page.route('**/api/upload-binary', handler);
  await page.route('**/api/v1/upload-binary', handler);
  // Saved-assets library: pretend the upload was stored (no Supabase needed).
  await page.route('**/api/assets/library/upload', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        uploadUrl: `${MEDIA_ORIGIN}/__demo_media__/sink`,
        url: mediaUrl('image', 0),
        storagePath: 'demo/sample',
      }),
    }),
  );
  // Regex so a query string (?kind=video) also matches, without catching /library/upload.
  await page.route(/\/api\/assets\/library(\?.*)?$/, (route) => {
    const m = route.request().method();
    const body = m === 'GET' ? { assets: [] } : { asset: { id: '00000000-0000-4000-8000-000000000000' } };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.route('**/api/help/chat', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );
  // Any same-origin /api call answering 4xx/5xx means the recording would show an error.
  page.on('response', (r) => {
    const u = r.url();
    if (u.startsWith(DEMO_ORIGIN) && /\/api\//.test(u) && r.status() >= 400) {
      stats.apiErrors.push(`${r.status()} ${new URL(u).pathname}`);
    }
  });

  await page.route('**/api/auth/muapi-key', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ key: FAKE_MUAPI_KEY, openaiKey: FAKE_OPENAI_KEY }),
    }),
  );

  // Safety net: record any other third-party generation host we did not mock.
  page.on('request', (r) => {
    const u = r.url();
    if (/fal\.run|replicate\.com|api\.openai\.com|elevenlabs\.io/.test(u)) stats.unmockedExternal.push(u);
  });
  return stats;
}
