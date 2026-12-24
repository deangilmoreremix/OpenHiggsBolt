// @vitest-environment jsdom
// Task 07, host side: the SmartReports tab listens for a handoff from its frame. It believes a message only from THAT frame, at THAT origin, and only a well-formed
// one; it answers a hello with the actions it offers; and each action only opens a studio with the business filled in (SmartSales keeps its own purchase check).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { ENTITLEMENTS } from '@/access/entitlements';
import { HANDOFF_SLOT } from '../../src/lib/smartreports/handoff';
import { BRIEFING_KEY } from '../../src/lib/smartsales/briefing';

let access: Record<string, unknown>;
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }));
import SmartReports from '../../src/apps/smartreports/SmartReports';

const ORIGIN = 'https://smartreports.example.com';
const requireEntitlement = vi.fn((_e: unknown, run: () => void) => run());
const buyer = () => ({ isLoading: false, isPaid: true, isSuperUser: false, isSignedIn: true, userId: 'user_a', openUpgradeModal: () => {}, requireEntitlement });
const answer = () => new Response(JSON.stringify({ url: `${ORIGIN}/_gate/exchange?token=T` }), { status: 200, headers: { 'content-type': 'application/json' } });
const body = (over: Record<string, unknown> = {}) => ({
  business: { name: 'Acme Plumbing', website: 'https://acme.example/', industry: 'Plumber', place: 'Austin, TX', category: 'Plumber' },
  facts: [{ text: 'Describes itself as: Plumber', provenance: 'discovered', from: 'website', source: 'https://acme.example/', collectedAt: '2026-06-01T12:00:00.000Z' }],
  brand: { colors: ['#0057b8'], logoUrl: '' }, services: [], offers: [], ctas: [], findings: [], proposal: { saved: false, packages: [] }, reportId: 'a'.repeat(32), createdAt: '2026-06-01T12:00:00.000Z', ...over,
});
const handoff = (action: string, payload: unknown = body()) => ({ type: 'smartreports:handoff', v: 1, action, payload });

async function mount() {
  vi.stubGlobal('fetch', vi.fn(async () => answer()));
  const r = render(<SmartReports />);
  await waitFor(() => expect(r.container.querySelector('iframe')).not.toBeNull());
  const frame = r.container.querySelector('iframe') as HTMLIFrameElement;
  const post = vi.spyOn(frame.contentWindow as Window, 'postMessage');
  const send = (data: unknown, { origin = ORIGIN, source = frame.contentWindow }: { origin?: string; source?: Window | null } = {}) =>
    act(() => { window.dispatchEvent(new MessageEvent('message', { data, origin, source })); });
  return { ...r, frame, post, send };
}

describe('SmartReports tab: messages from its frame', () => {
  beforeEach(() => { access = buyer(); localStorage.clear(); sessionStorage.clear(); requireEntitlement.mockClear(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('answers a hello with the offered actions, to the frame origin only', async () => {
    const { send, post } = await mount();
    send({ type: 'smartreports:hello', v: 1 });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0]).toEqual([{ type: 'smartreports:host', v: 1, actions: ['practice', 'thumbnail', 'video-page'] }, ORIGIN]);
  });

  it('ignores a message from another origin, another window, or of another shape', async () => {
    const { send, post } = await mount();
    const events: string[] = []; const track = (e: Event) => events.push(e.type);
    window.addEventListener('storyboard:send-to', track); window.addEventListener('video-pages:open', track);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    send({ type: 'smartreports:hello', v: 1 }, { origin: 'https://evil.example' });
    send(handoff('thumbnail'), { origin: 'https://evil.example' });
    send(handoff('thumbnail'), { source: window });
    send(handoff('thumbnail'), { source: null });
    send({ ...handoff('thumbnail'), v: 9 }); send(handoff('delete-everything')); send(handoff('thumbnail', { business: { name: '' } })); send('thumbnail'); send(null);
    expect(post).not.toHaveBeenCalled(); expect(events).toEqual([]); expect(open).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(HANDOFF_SLOT)).toBeNull(); expect(localStorage.getItem(BRIEFING_KEY)).toBeNull();
    window.removeEventListener('storyboard:send-to', track); window.removeEventListener('video-pages:open', track);
  });

  it('practice: saves a SmartSales briefing (discovered vs assumed) and opens SmartSales, behind SmartSales AI\'s own check', async () => {
    const { send } = await mount();
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    send(handoff('practice', body({ findings: [{ id: 'seo-1', title: 'Shared titles', action: 'Write a unique title for each page.', impact: 'high', effort: 'low', priority: 'high', service: 'Local SEO tune-up', evidence: [] }] })));
    expect(requireEntitlement).toHaveBeenCalledWith(ENTITLEMENTS.SMART_SALES_AI, expect.any(Function));
    const b = JSON.parse(localStorage.getItem(BRIEFING_KEY) as string);
    expect(b).toMatchObject({ v: 1, source: 'smartreports', businessName: 'Acme Plumbing', website: 'https://acme.example/' });
    expect(b.facts.map((f: { provenance: string }) => f.provenance)).toEqual(['discovered', 'assumed']);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toBe('/studio/smartsales?intent=practice&source=smartreports&businessName=Acme+Plumbing');
  });

  it('practice: without SmartSales AI access nothing is saved and nothing opens', async () => {
    requireEntitlement.mockImplementationOnce(() => undefined);   // the upgrade prompt appears; the callback never runs
    const { send } = await mount();
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    send(handoff('practice'));
    expect(requireEntitlement).toHaveBeenCalledTimes(1); expect(localStorage.getItem(BRIEFING_KEY)).toBeNull(); expect(open).not.toHaveBeenCalled();
  });

  it('thumbnail: leaves the business in the one-use slot and asks the shell to open the thumbnail studio', async () => {
    const { send } = await mount();
    const seen: unknown[] = []; const on = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('storyboard:send-to', on);
    send(handoff('thumbnail'));
    expect(seen).toEqual([{ target: 'thumbnail-studio' }]);
    expect(JSON.parse(sessionStorage.getItem(HANDOFF_SLOT) as string)).toMatchObject({ action: 'thumbnail', payload: { business: { name: 'Acme Plumbing' } } });
    window.removeEventListener('storyboard:send-to', on);
  });

  it('video page: opens Video Pages with the https website in the box, and says so when there is none', async () => {
    const { send, container } = await mount();
    const seen: unknown[] = []; const on = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('video-pages:open', on);
    send(handoff('video-page'));
    expect(seen).toEqual([{ website: 'https://acme.example/' }]);
    send(handoff('video-page', body({ business: { name: 'No Site Co', website: '' } })));
    expect(seen).toHaveLength(1);
    expect(container.querySelector('[role="status"]')?.textContent).toMatch(/no https website/);
    send(handoff('thumbnail')); expect(container.querySelector('[role="status"]')).toBeNull();   // the notice clears on the next success
    window.removeEventListener('video-pages:open', on);
  });

  it('accepts at most ten handoffs a minute', async () => {
    const { send } = await mount();
    let n = 0; const on = () => { n++; }; window.addEventListener('storyboard:send-to', on);
    for (let i = 0; i < 15; i++) send(handoff('thumbnail'));
    expect(n).toBe(10);
    window.removeEventListener('storyboard:send-to', on);
  });

  it('starts the frame on the free audit with a business from Lead Finder in the address', async () => {
    window.history.pushState(null, '', '/studio/smartreports?website=https%3A%2F%2Facme.example%2F&name=Acme%20Co&place=Austin');
    vi.stubGlobal('fetch', vi.fn(async () => answer()));
    const { container } = render(<SmartReports />);
    await waitFor(() => expect(container.querySelector('iframe')).not.toBeNull());
    const u = new URL((container.querySelector('iframe') as HTMLIFrameElement).src);
    expect([u.searchParams.get('token'), u.searchParams.get('audit'), u.searchParams.get('name'), u.searchParams.get('place')]).toEqual(['T', 'https://acme.example/', 'Acme Co', 'Austin']);
    window.history.pushState(null, '', '/');
  });
});
