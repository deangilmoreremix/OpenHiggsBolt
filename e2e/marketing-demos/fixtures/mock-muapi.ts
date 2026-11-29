import type { BrowserContext, Page, Route } from '@playwright/test';
import fs from 'fs';
import path from 'path';

export const DEMO_ORIGIN = process.env.DEMO_BASE_URL || 'http://localhost:3111';
const FAKE_MUAPI_KEY = 'demo-fake-muapi-key';
const FAKE_OPENAI_KEY = 'demo-fake-openai-key';
const SAMPLE = {
  image: 'public/media/promptfeed',
  video: 'public/media/seedance-25',
};

export type MockStats = { muapiRequests: number; unmockedExternal: string[] };

function firstFile(dir: string, exts: string[]): string | undefined {
  const abs = path.resolve(process.cwd(), dir);
  if (!fs.existsSync(abs)) return undefined;
  const hit = fs.readdirSync(abs).find((f) => exts.includes(path.extname(f).toLowerCase()));
  return hit ? path.join(abs, hit) : undefined;
}

/** Bypass cookie, fake keys, and MuAPI mocks that return real sample media. */
export async function installDemoMocks(
  context: BrowserContext,
  page: Page,
  opts: { resultKind?: 'image' | 'video' } = {},
): Promise<MockStats> {
  const stats: MockStats = { muapiRequests: 0, unmockedExternal: [] };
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

  const kind = opts.resultKind ?? 'image';
  const sample =
    kind === 'image'
      ? firstFile(SAMPLE.image, ['.png', '.jpg', '.jpeg', '.webp'])
      : firstFile(SAMPLE.video, ['.mp4', '.webm']);
  const resultUrl = `${DEMO_ORIGIN}/__demo_result__/${kind}`;

  await page.route(`${DEMO_ORIGIN}/__demo_result__/**`, async (route: Route) => {
    if (!sample) return route.fulfill({ status: 404 });
    await route.fulfill({ status: 200, body: fs.readFileSync(sample) });
  });

  await page.route('**/api.muapi.ai/**', async (route: Route) => {
    stats.muapiRequests += 1;
    const req = route.request();
    const url = req.url();
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (/predictions\/.+\/result|predictions\//.test(url) && req.method() === 'GET') {
      // brief "processing" feel is handled by the studio's own poll interval
      return json({ status: 'completed', url: resultUrl, outputs: [resultUrl] });
    }
    if (req.method() === 'POST') return json({ request_id: `demo-${Date.now()}`, status: 'processing' });
    return json({ balance: 1000, ok: true });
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
