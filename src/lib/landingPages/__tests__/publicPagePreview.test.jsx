// @vitest-environment jsdom
// An owner's preview of a prospect's link (`previewing`, decided by the route, never by the address alone) records nothing and submits nothing; a normal visit is recorded as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, waitFor, fireEvent } from '@testing-library/react';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
const api = vi.hoisted(() => ({
  fetchExperimentArm: vi.fn(), recordPageEvent: vi.fn(async () => ({})), recordPageHeat: vi.fn(async () => ({})), recordPageInteractions: vi.fn(() => {}), submitPageLead: vi.fn(async () => ({})), submitVideoReply: vi.fn(async () => ({})),
}));
vi.mock('@/src/lib/landingPages/api.js', () => api);
import PublicPage from '../../../../app/p/[slug]/PublicPage';
import { PUCK_TEMPLATES } from '../puck/designs.js';

const page = { id: 'Page12345A', title: 'T', video_url: 'https://cdn.test/v.mp4', poster_url: null, duration: null };
const data = PUCK_TEMPLATES[0].puckData;
beforeEach(() => { Object.values(api).forEach((f) => f.mockClear()); });
afterEach(() => cleanup());

describe('previewing a personal link', () => {
  it('a normal visit to a personal link records the view (the baseline)', async () => {
    render(<PublicPage page={page} data={data} contactId="contact_ann1" tokens={{}} />);
    await waitFor(() => expect(api.recordPageEvent).toHaveBeenCalledWith('Page12345A', { kind: 'view', contactId: 'contact_ann1' }));
  });
  it('the owner\u2019s preview records no view, click, scroll, heat or tracker event, even after clicks and scrolling', async () => {
    const { container } = render(<PublicPage page={page} data={data} contactId="contact_ann1" tokens={{}} previewing />);
    await new Promise((r) => setTimeout(r, 50));
    container.querySelectorAll('a,button,video').forEach((n) => fireEvent.click(n));
    fireEvent.scroll(window, { target: { scrollY: 900 } });
    await new Promise((r) => setTimeout(r, 4500));   // past the tracker's and heat collector's flush interval
    for (const k of ['recordPageEvent', 'recordPageHeat', 'recordPageInteractions', 'submitPageLead', 'submitVideoReply']) expect(api[k], k).not.toHaveBeenCalled();
  }, 15000);
  it('the page itself is the same: the preview flag changes only recording', () => {
    const a = render(<PublicPage page={page} data={data} contactId="contact_ann1" tokens={{ firstname: 'Ann' }} />).container.innerHTML;
    cleanup();
    const b = render(<PublicPage page={page} data={data} contactId="contact_ann1" tokens={{ firstname: 'Ann' }} previewing />).container.innerHTML;
    expect(b).toBe(a);
  });
});
