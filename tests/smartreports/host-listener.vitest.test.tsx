// @vitest-environment jsdom
// Host side: the SmartReports tab draws the native studio (no iframe) for a buyer, offers it the direct actions, and checks what an audit says before any studio opens. Each
// action only opens a studio with the business filled in (SmartSales keeps its own purchase check).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { ENTITLEMENTS } from '@/access/entitlements';
import { HANDOFF_SLOT } from '../../src/lib/smartreports/handoff';
import { BRIEFING_KEY } from '../../src/lib/smartsales/briefing';

let access: Record<string, unknown>;
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }));
const openPersonalize = vi.fn();
vi.mock('@/src/shared/personalization/DemoPersonalizeProvider', () => ({ useDemoPersonalize: () => ({ openPersonalize }) }));
const studio = vi.hoisted(() => ({ cfg: null as null | Record<string, any>, mounts: 0, destroyed: 0 }));
vi.mock('../../apps/smartreports-brand/studio/index.js', () => ({
  mountSmartReports: (_root: unknown, cfg: Record<string, unknown>) => { studio.cfg = cfg; studio.mounts += 1; return { destroy: () => { studio.destroyed += 1; } }; },
}));
vi.mock('../../apps/smartreports-brand/studio/studio.css', () => ({}));
import SmartReports, { SMARTREPORTS_API, leadParams } from '../../src/apps/smartreports/SmartReports';

const requireEntitlement = vi.fn((_e: unknown, run: () => void) => run());
const buyer = () => ({ isLoading: false, isPaid: true, isSuperUser: false, isSignedIn: true, userId: 'user_a', openUpgradeModal: () => {}, requireEntitlement });
const body = (over: Record<string, unknown> = {}) => ({
  business: { name: 'Acme Plumbing', website: 'https://acme.example/', industry: 'Plumber', place: 'Austin, TX', category: 'Plumber' },
  facts: [{ text: 'Describes itself as: Plumber', provenance: 'discovered', from: 'website', source: 'https://acme.example/', collectedAt: '2026-06-01T12:00:00.000Z' }],
  brand: { colors: ['#0057b8'], logoUrl: '' }, services: [], offers: [], ctas: [], findings: [], proposal: { saved: false, packages: [] }, reportId: 'a'.repeat(32), createdAt: '2026-06-01T12:00:00.000Z', ...over,
});
const handoff = (action: string, payload: unknown = body()) => ({ type: 'smartreports:handoff', v: 1, action, payload });

async function mount() {
  studio.cfg = null; studio.mounts = 0; studio.destroyed = 0;
  vi.stubGlobal('fetch', vi.fn(async () => new Response('ok', { status: 200 })));
  const r = render(<SmartReports />);
  await waitFor(() => expect(studio.cfg).not.toBeNull());
  // What the studio does when a person presses a direct action: it calls cfg.onAction and shows what comes back.
  const send = (data: unknown): string => {
    const d = data as { action?: string; payload?: unknown } | null;
    let said = '';
    act(() => { said = studio.cfg?.onAction({ action: d?.action, payload: d?.payload }); });
    return said;
  };
  return { ...r, send };
}

describe('SmartReports tab: the native studio and its direct actions', () => {
  beforeEach(() => { access = buyer(); localStorage.clear(); sessionStorage.clear(); requireEntitlement.mockClear(); openPersonalize.mockClear(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('draws the studio for a buyer: this site\'s own API, the offered actions, no iframe, and no key in the page', async () => {
    const { container } = await mount();
    expect(container.querySelector('iframe')).toBeNull();
    expect(studio.mounts).toBe(1);
    expect(studio.cfg).toMatchObject({ api: SMARTREPORTS_API, view: 'audit', actions: ['practice', 'thumbnail', 'video-page', 'personalize', 'outreach'], ai: false });
    expect(studio.cfg?.openaiKey()).toBe('');   // the route reads the saved key on the server
    expect(container.querySelector('a[href*="github.com/deangilmoreremix/openhiggsbolt"]')).not.toBeNull();   // the AGPL source link stays
    expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0]))).toEqual([`${SMARTREPORTS_API}/health`]);   // wakes the on-demand service, nothing else
  });

  it('ignores an action this site does not offer, a business without a name, or a payload of another shape', async () => {
    const { send } = await mount();
    const events: string[] = []; const track = (e: Event) => events.push(e.type);
    window.addEventListener('storyboard:send-to', track); window.addEventListener('video-pages:open', track);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    for (const bad of [handoff('delete-everything'), handoff('thumbnail', { business: { name: '' } }), handoff('thumbnail', 'not an object'), null, 'thumbnail']) {
      expect(send(bad)).toMatch(/could not be opened/);
    }
    expect(events).toEqual([]); expect(open).not.toHaveBeenCalled();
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

  it('video page: opens Video Pages with the audit\'s text copy ready (a draft seed, nothing saved), and says so when there is no business name', async () => {
    const { send, container } = await mount();
    const seen: Array<{ auditSeed?: { headline: string; sections: unknown[] }; website?: string }> = []; const on = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('video-pages:open', on);
    send(handoff('video-page'));
    expect(seen).toHaveLength(1);
    expect(seen[0].auditSeed?.headline).toMatch(/Acme Plumbing/);
    expect(seen[0]).not.toHaveProperty('website');   // the website is never read here: the person still picks a design and a video
    send(handoff('thumbnail')); expect(container.querySelector('[role="status"]')).toBeNull();
    window.removeEventListener('video-pages:open', on);
  });

  it('personalize: opens the Personalization modal on its first step with the client form from the audit, behind the studios\' own purchase check', async () => {
    const { send } = await mount();
    send(handoff('personalize', body({ services: ['Drain cleaning', 'Water heaters'], offers: ['10% off first visit'], ctas: [{ text: 'Book online', url: 'https://acme.example/book', intent: 'booking' }], brand: { colors: ['#0057b8', '#ffcc00'], logoUrl: '' } })));
    expect(requireEntitlement).toHaveBeenCalledWith(ENTITLEMENTS.SMARTVIDEO_GO, expect.any(Function));
    expect(openPersonalize).toHaveBeenCalledTimes(1);
    const o = openPersonalize.mock.calls[0][0];
    expect(o).toMatchObject({ access: 'authenticated', originStudio: 'smartreports', initialGuidedStep: 1, initialBrandColors: { primary: '#0057b8' } });
    expect(o.source).toMatchObject({ mediaType: 'prompt-only', sourceMedia: null, id: 'smartreports:acme.example' });
    expect(o.initialClient).toMatchObject({ businessName: 'Acme Plumbing', website: 'https://acme.example/', industry: 'Plumber', location: 'Austin, TX', productService: 'Drain cleaning, Water heaters', offer: '10% off first visit', callToAction: 'Book online', brandColors: { primary: '#0057b8', accent: '#ffcc00' } });
    expect(JSON.stringify(o)).not.toMatch(/phone|email|@/);   // nothing the audit did not read is added
  });

  it('personalize: without the plan the modal is not opened', async () => {
    requireEntitlement.mockImplementationOnce(() => undefined);
    const { send } = await mount();
    send(handoff('personalize'));
    expect(openPersonalize).not.toHaveBeenCalled();
  });

  it('outreach: adds the business to the Video Outreach DRAFT as a prospect, opens Video Outreach, and sends nothing', async () => {
    const { send, container } = await mount();
    const seen: unknown[] = []; const on = (e: Event) => seen.push((e as CustomEvent).detail);
    window.addEventListener('storyboard:send-to', on);
    const fetchSpy = vi.mocked(fetch); const before = fetchSpy.mock.calls.length;
    send(handoff('outreach', body({ business: { name: 'Acme Plumbing', website: 'https://acme.example/', industry: 'Plumber', place: 'Austin, TX', category: 'Plumber', email: 'office@acme.example' } })));
    await waitFor(() => expect(seen).toEqual([{ target: 'video-outreach' }]));
    expect(fetchSpy.mock.calls.length).toBe(before);   // nothing leaves the browser
    const d = JSON.parse(localStorage.getItem('outreach-draft-v1') as string);
    expect(d.contacts).toHaveLength(1); expect(d.contacts[0]).toMatchObject({ email: 'office@acme.example', company: 'Acme Plumbing', website: 'https://acme.example/' });
    expect(d.campaign).toBeUndefined();
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/draft as a prospect\. Nothing has been sent/));
    send(handoff('outreach', body({ business: { name: 'Acme Plumbing', website: 'https://acme.example/', email: 'OFFICE@acme.example' } })));   // again: not duplicated
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/already a contact/));
    expect(JSON.parse(localStorage.getItem('outreach-draft-v1') as string).contacts).toHaveLength(1);
    window.removeEventListener('storyboard:send-to', on);
  });

  it('outreach: no published email, or a campaign already generated: nothing changes and Video Outreach does not open', async () => {
    const { send, container } = await mount();
    let n = 0; const on = () => { n++; }; window.addEventListener('storyboard:send-to', on);
    send(handoff('outreach'));   // the audit found no email
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/published no business email/));
    expect(n).toBe(0); expect(localStorage.getItem('outreach-draft-v1')).toBeNull();
    localStorage.setItem('outreach-draft-v1', JSON.stringify({ version: 1, campaign: { id: 'c1' } })); const was = localStorage.getItem('outreach-draft-v1');
    send(handoff('outreach', body({ business: { name: 'Acme Plumbing', website: 'https://acme.example/', email: 'office@acme.example' } })));
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/already generated/));
    expect(n).toBe(0); expect(localStorage.getItem('outreach-draft-v1')).toBe(was);
    window.removeEventListener('storyboard:send-to', on);
  });

  // Review findings (host side): the draft is written the way Video Outreach's own tab guard expects, and a failed briefing save no longer opens SmartSales with stale facts.
  it('outreach: while another tab holds the draft lock nothing is written, the person is told why, and Video Outreach does not open', async () => {
    const request = vi.fn(async (_name: string, _o: unknown, cb: (l: unknown) => unknown) => cb(null));   // ifAvailable: not granted, another tab is editing
    vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator), { locks: { request } }));
    const { send, container } = await mount();
    let n = 0; const on = () => { n++; }; window.addEventListener('storyboard:send-to', on);
    localStorage.setItem('outreach-draft-v1', JSON.stringify({ version: 1, contacts: [] })); const was = localStorage.getItem('outreach-draft-v1');
    send(handoff('outreach', body({ business: { name: 'Acme Plumbing', website: 'https://acme.example/', email: 'office@acme.example' } })));
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/open for editing in another tab/));
    expect(request).toHaveBeenCalledWith('smartvideo-outreach-draft', { ifAvailable: true }, expect.any(Function));
    expect(n).toBe(0); expect(localStorage.getItem('outreach-draft-v1')).toBe(was);
    window.removeEventListener('storyboard:send-to', on); vi.unstubAllGlobals();
  });

  it('outreach: with the lock free the write happens inside it and a waiting Video Outreach tab is told to reload', async () => {
    const order: string[] = [];
    const request = vi.fn(async (_n: string, _o: unknown, cb: (l: unknown) => unknown) => { order.push('lock'); const r = cb({}); order.push('unlock'); return r; });
    class Chan { static sent: unknown[] = []; name: string; constructor(n: string) { this.name = n; } postMessage(m: unknown) { order.push('notify'); Chan.sent.push([this.name, m]); } close() {} }
    vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator), { locks: { request } })); vi.stubGlobal('BroadcastChannel', Chan);
    const { send, container } = await mount();
    send(handoff('outreach', body({ business: { name: 'Acme Plumbing', website: 'https://acme.example/', email: "o'brien@acme.example" } })));
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/Added to your Video Outreach draft/));
    expect(JSON.parse(localStorage.getItem('outreach-draft-v1') as string).contacts[0].email).toBe("o'brien@acme.example");   // an apostrophe in the local part is a valid address
    expect(order).toEqual(['lock', 'unlock', 'notify']);
    expect(Chan.sent).toEqual([['smartvideo-outreach-draft', { type: 'saved', from: 'smartreports' }]]);
    vi.unstubAllGlobals();
  });

  it('practice: when the browser will not keep the briefing, SmartSales is not opened and the person is told (also after the plan check)', async () => {
    const { send, container } = await mount();
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    localStorage.setItem(BRIEFING_KEY, JSON.stringify({ v: 1, source: 'lead', businessName: 'Acme Plumbing', facts: [] }));   // an older briefing for a business with the same name
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    send(handoff('practice'));
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toMatch(/would not keep the business for SmartSales AI/));
    expect(open).not.toHaveBeenCalled();
    set.mockRestore();
  });

  it('reads a business from Lead Finder as the free audit\'s prefill, only when it is a web address', async () => {
    window.history.pushState(null, '', '/studio/smartreports?website=https%3A%2F%2Facme.example%2F&name=Acme%20Co&place=Austin');
    const { container } = await mount();
    expect(container.querySelector('iframe')).toBeNull();
    const p = studio.cfg?.params as URLSearchParams;
    expect([p.get('audit'), p.get('name'), p.get('place')]).toEqual(['https://acme.example/', 'Acme Co', 'Austin']);
    expect(leadParams(`?website=${encodeURIComponent('javascript:alert(1)')}`).get('audit')).toBeNull();
    window.history.pushState(null, '', '/');
  });

  it('shows Unlock and draws nothing for someone without paid access', async () => {
    access = { ...buyer(), isPaid: false };
    studio.cfg = null; studio.mounts = 0;
    vi.stubGlobal('fetch', vi.fn(async () => new Response('ok')));
    const { container } = render(<SmartReports />);
    expect(container.textContent).toMatch(/Unlock SmartReports/);
    expect(container.querySelector('button')?.textContent).toBe('Unlock');
    await Promise.resolve();
    expect(studio.mounts).toBe(0); expect(fetch).not.toHaveBeenCalled();
  });

  it('goes back to Unlock when the service says the person is signed out, and takes the studio away', async () => {
    const { container } = await mount();
    act(() => { studio.cfg?.signIn(); });
    await waitFor(() => expect(container.textContent).toMatch(/Unlock SmartReports/));
    expect(studio.destroyed).toBe(1);
  });
});
