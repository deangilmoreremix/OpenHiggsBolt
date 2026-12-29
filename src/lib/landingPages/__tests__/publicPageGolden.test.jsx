// @vitest-environment jsdom
// A page WITHOUT an A/B config must render exactly as it did before live arm assignment existed: the server HTML of the public page
// component (no A/B props) is compared with hashes written once, with WRITE_GOLDEN=1, against the previous PublicPage. A running
// test only adds the hidden/`data-ab` wrapper attributes, checked separately.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { render, cleanup, act, waitFor } from '@testing-library/react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
const api = vi.hoisted(() => ({
  fetchExperimentArm: vi.fn(), recordPageEvent: vi.fn(), recordPageHeat: vi.fn(), recordPageInteractions: vi.fn(), submitPageLead: vi.fn(),
}));
vi.mock('@/src/lib/landingPages/api.js', () => api);
import PublicPage from '../../../../app/p/[slug]/PublicPage';
import { PUCK_TEMPLATES } from '../puck/designs.js';
import { assignVariant } from '../enhance/analyticsModel.js';

const GOLDEN = path.join(__dirname, 'fixtures', 'publicPageRender.json');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);
const page = { id: 'Page12345A', title: 'Golden', video_url: 'https://cdn.test/v.mp4', poster_url: null, duration: null };

async function snapshot(Component) {
  const out = {};
  PUCK_TEMPLATES.slice(0, 40).forEach((t) => {
    out[`plain: ${t.id}`] = renderToString(<Component page={page} data={t.puckData} contactId={null} tokens={{}} />);
  });
  const t0 = PUCK_TEMPLATES[0];
  out['personal link'] = renderToString(<Component page={page} data={t0.puckData} contactId="contact_1" tokens={{ firstname: 'Ann' }} />);
  out['explicit ab=null'] = renderToString(<Component page={page} data={t0.puckData} contactId={null} tokens={{}} ab={null} />);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, sha(v)]));
}

describe('a page with no A/B config renders byte-identically', () => {
  it('matches the saved golden hashes (written from the previous PublicPage)', async () => {
    if (process.env.WRITE_GOLDEN === 'now') { fs.writeFileSync(GOLDEN, JSON.stringify(await snapshot(PublicPage), null, 1)); return; }   // re-bless after an intended markup change
    if (process.env.WRITE_GOLDEN) {
      throw new Error('WRITE_GOLDEN needs the previous PublicPage copied next to this test as zzPublicPageHead.tsx');
    }
    const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
    const now = await snapshot(PublicPage);
    expect(Object.keys(now)).toEqual(Object.keys(golden));
    const changed = Object.keys(golden).filter((k) => golden[k] !== now[k]);
    expect(changed).toEqual([]);
  });
  it('adds no A/B attribute and no hiding style to the main element', () => {
    const html = renderToString(<PublicPage page={page} data={PUCK_TEMPLATES[0].puckData} contactId={null} tokens={{}} />);
    expect(html).not.toMatch(/data-ab|visibility:hidden/);
    expect(html).toContain('<main id="pk-main" tabindex="-1" data-pk-main="true">');
  });
  it('a personal link never joins a test, even when one is running', () => {
    const ab = { id: 'exp1', arms: [{ id: 'a', weight: 50 }, { id: 'b', weight: 50 }] };
    const html = renderToString(<PublicPage page={page} data={PUCK_TEMPLATES[0].puckData} contactId="contact_1" tokens={{}} ab={ab} />);
    expect(html).not.toMatch(/data-ab|visibility:hidden/);
  });
});

describe('the public page under a running test (client side)', () => {
  const ab = { id: 'exp1', arms: [{ id: 'orig', weight: 50 }, { id: 'new1', weight: 50 }] };
  const base = () => {
    const d = JSON.parse(JSON.stringify(PUCK_TEMPLATES[0].puckData));
    return d;
  };
  const mainEl = () => document.querySelector('main[data-pk-main]');
  const batches = () => api.recordPageInteractions.mock.calls.map((c) => c[1]);
  const events = () => batches().flatMap((b) => b.events);
  const flush = () => act(async () => { window.dispatchEvent(new Event('pagehide')); });
  const vidFor = (arm) => { for (let i = 0; i < 500; i += 1) { const v = `visitor${String(i).padStart(4, '0')}abcdefgh`; if (assignVariant(v, ab.id, ab.arms) === arm) return v; } throw new Error('none'); };
  let domAtView; let domAtCoarseView;

  beforeEach(() => {
    vi.clearAllMocks(); sessionStorage.clear(); localStorage.clear(); domAtView = undefined; domAtCoarseView = undefined;
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
    window.history.replaceState({}, '', '/p/Page12345A');
    api.recordPageEvent.mockImplementation((id, e) => { if (e.kind === 'view') domAtCoarseView = mainEl()?.getAttribute('data-ab-arm') ?? null; return Promise.resolve(); });
    api.recordPageInteractions.mockImplementation((id, body) => { if (body.events.some((e) => e.kind === 'view')) domAtView = mainEl()?.getAttribute('data-ab-arm') ?? null; });
    api.fetchExperimentArm.mockResolvedValue({ headline: 'Brand new headline' });
  });
  afterEach(cleanup);

  it('shows the arm in the page BEFORE the first view is sent, names it on the first view and on the exposure', async () => {
    localStorage.setItem('vp-vid', vidFor('new1'));
    render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} ab={ab} />);
    expect(mainEl().getAttribute('data-ab')).toBe('pending');
    await waitFor(() => expect(mainEl().getAttribute('data-ab')).toBe('ready'));
    await waitFor(() => expect(api.recordPageEvent).toHaveBeenCalledWith('Page12345A', expect.objectContaining({ kind: 'view' })));
    expect(domAtCoarseView).toBe('new1');
    expect(api.fetchExperimentArm).toHaveBeenCalledWith('Page12345A', 'exp1', 'new1');
    expect(mainEl().textContent).toContain('Brand new headline');
    await flush();
    expect(domAtView).toBe('new1');
    const views = events().filter((e) => e.kind === 'view');
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ variant: 'new1' });
    expect(events().find((e) => e.kind === 'ab_exposure')).toMatchObject({ variant: 'new1', experimentId: 'exp1' });
    const coarse = api.recordPageEvent.mock.calls.filter((c) => c[1].kind === 'view');
    expect(coarse).toHaveLength(1);
  });
  it('the control arm needs no fetch, is still named on the page and on the first view', async () => {
    localStorage.setItem('vp-vid', vidFor('orig'));
    render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} ab={ab} />);
    await waitFor(() => expect(mainEl().getAttribute('data-ab-arm')).toBe('orig'));
    await waitFor(() => expect(api.recordPageEvent).toHaveBeenCalled());
    expect(api.fetchExperimentArm).not.toHaveBeenCalled();
    await flush();
    expect(events().find((e) => e.kind === 'view')).toMatchObject({ variant: 'orig' });
  });
  it('a returning browser (new visit, same localStorage id) gets the same arm', async () => {
    localStorage.setItem('vp-vid', vidFor('new1'));
    const first = render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} ab={ab} />);
    await waitFor(() => expect(mainEl().getAttribute('data-ab-arm')).toBe('new1'));
    first.unmount();
    sessionStorage.clear(); api.recordPageInteractions.mockClear();
    render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} ab={ab} />);
    await waitFor(() => expect(mainEl().getAttribute('data-ab-arm')).toBe('new1'));
    await flush();
    expect(events().find((e) => e.kind === 'ab_exposure')).toMatchObject({ variant: 'new1' });
  });
  it('when the arm cannot be fetched the original is shown and the view carries no arm and no exposure is recorded', async () => {
    localStorage.setItem('vp-vid', vidFor('new1'));
    api.fetchExperimentArm.mockResolvedValue(null);
    render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} ab={ab} />);
    await waitFor(() => expect(mainEl().getAttribute('data-ab')).toBe('ready'));
    await waitFor(() => expect(api.recordPageEvent).toHaveBeenCalled());
    expect(mainEl().hasAttribute('data-ab-arm')).toBe(false);
    await flush();
    const v = events().find((e) => e.kind === 'view');
    expect(v).toBeTruthy(); expect(v.variant).toBeUndefined();
    expect(events().some((e) => e.kind === 'ab_exposure')).toBe(false);
  });
  it('Do Not Track: the original at once, no id stored, no request, no beacon', async () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} ab={ab} />);
    await waitFor(() => expect(mainEl().getAttribute('data-ab')).toBe('ready'));
    await flush();
    expect(mainEl().hasAttribute('data-ab-arm')).toBe(false);
    expect(localStorage.getItem('vp-vid')).toBeNull();
    expect(api.fetchExperimentArm).not.toHaveBeenCalled(); expect(api.recordPageEvent).not.toHaveBeenCalled(); expect(api.recordPageInteractions).not.toHaveBeenCalled();
  });
  it('a page with no test sends its view at once, with no arm and no A/B attribute', async () => {
    render(<PublicPage page={page} data={base()} contactId={null} tokens={{}} />);
    await waitFor(() => expect(api.recordPageEvent).toHaveBeenCalledWith('Page12345A', expect.objectContaining({ kind: 'view' })));
    await flush();
    expect(mainEl().outerHTML).not.toMatch(/data-ab|visibility/);
    expect(events().find((e) => e.kind === 'view').variant).toBeUndefined();
    expect(localStorage.getItem('vp-vid')).toBeNull();
    expect(api.fetchExperimentArm).not.toHaveBeenCalled();
  });
});
