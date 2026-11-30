import fs from 'fs';
import path from 'path';
import type { Page, Route } from '@playwright/test';
import type { DemoStudio } from '../studios';
import { rewriteDisplayedOrigin } from '../../helpers/displayOrigin';

const VIDEO = 'public/media/promptfeed/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4';
const VIDEO_HOST = 'https://cdn.smartvid.app';
const VIDEO_URL = `${VIDEO_HOST}/demo/diamond-ring-launch.mp4`;

type Row = Record<string, unknown> & { id: string; published: boolean };

async function setup(page: Page) {
  // The published-page link is built from the browser origin: show the production domain in the recording.
  await rewriteDisplayedOrigin(page, process.env.DEMO_BASE_URL || 'http://localhost:3111', 'https://go.smartvid.app');
  // The page needs an https video link; serve the sample file from a fake https host.
  await page.route(`${VIDEO_HOST}/**`, (route: Route) =>
    route.fulfill({ status: 200, contentType: 'video/mp4', body: fs.readFileSync(path.resolve(process.cwd(), VIDEO)) }),
  );

  const pages: Row[] = [];
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  // Customers the picker lists (none saved for the demo user).
  await page.route('**/api/personalization/leads**', (r) => json(r, { leads: [] }));
  await page.route('**/api/personalization/project**', (r) => json(r, { projects: [] }));

  // Owner API: an in-memory landing_pages table.
  await page.route('**/api/landing-pages**', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const parts = u.pathname.replace(/^\/api\/landing-pages\/?/, '').split('/').filter(Boolean);
    const method = req.method();
    if (!parts.length) {
      if (method === 'GET') return json(route, { pages });
      if (method === 'POST') {
        const b = req.postDataJSON() as Record<string, any>;
        const now = new Date().toISOString();
        const row: Row = {
          id: 'Rf4kTq7Xm2', title: b.title, video_url: b.videoUrl, poster_url: b.posterUrl ?? null, duration: null,
          source: b.source ?? {}, config: b.config ?? {}, published: false, view_count: 0, created_at: now, updated_at: now,
        };
        pages.unshift(row);
        return json(route, { page: row }, 201);
      }
    }
    const row = pages.find((p) => p.id === parts[0]);
    if (parts.length === 1 && row) {
      if (method === 'GET') return json(route, { page: row });
      if (method === 'PATCH') {
        const patch = req.postDataJSON() as Record<string, any>;
        if ('published' in patch) row.published = !!patch.published;
        if (patch.title) row.title = patch.title;
        if (patch.config) row.config = patch.config;
        row.updated_at = new Date().toISOString();
        return json(route, { page: row });
      }
    }
    if (parts[1] === 'contacts') return json(route, parts[2] === 'stats' ? { stats: { total: 0 } } : { contacts: [] });
    if (parts[1] === 'leads') return json(route, { leads: [] });
    if (parts[1] === 'stats') return json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0 } });
    return json(route, {});
  });
}

const def: DemoStudio = {
  id: 'video-pages',
  route: '/studio/image',
  label: 'Video Pages',
  result: 'video',
  gated: true,
  setup,
  steps: [
    { do: 'dialogs' },
    { do: 'click', target: { selector: '[data-video-pages-button]' }, pause: 1500 },
    { do: 'type', target: { selector: 'input[placeholder="https://…/video.mp4"]' }, text: VIDEO_URL },
    { do: 'click', target: { role: 'button', name: /^use link$/i }, pause: 1500 },
    { do: 'type', target: { selector: 'input[aria-label="Search designs"]' }, text: 'luxury' },
    { do: 'click', target: { text: /Luxury concierge/ }, pause: 3500 },
    { do: 'shot', name: '05-editor' },
    { do: 'click', target: { role: 'button', name: /save as my page/i }, pause: 2500 },
    { do: 'click', target: { role: 'button', name: /publish and copy link/i }, pause: 2500 },
    { do: 'shot', name: '07-published' },
    { do: 'click', target: { role: 'button', name: /open in video pages/i }, pause: 2500 },
  ],
  done: null,
  expectVisible: [/My Video Pages/i, /Published/],
  holdMs: 3000,
};
export default def;
