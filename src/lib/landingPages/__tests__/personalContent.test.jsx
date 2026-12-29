// @vitest-environment jsdom
// Task 05: a prospect's video (error state, reset between prospects), thumbnail and unapproved-video rules.
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { PageContext } from '../puck/context.js';
import { VideoPlayer } from '../puck/components.jsx';
import { applyVariantToPuck, posterForVariant, previewVariantFor, unapprovedAssetUrls, stripUnapprovedAssets } from '../enhance/variants.js';

const A = 'https://cdn.test/a.mp4'; const B = 'https://cdn.test/b.mp4';
const ctx = (page) => ({ page, tokens: {}, handlers: {}, preview: false });
async function mount(props, page) {
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  const render = async (p) => act(async () => { root.render(<PageContext.Provider value={ctx(page)}><VideoPlayer {...p} /></PageContext.Provider>); });
  await render(props); return { el, render, root };
}

describe('a video file that cannot be played', () => {
  it('shows a clear message with a link to open the video, and clears it when the next video loads', async () => {
    const m = await mount({ slotVideo: A }, { video_url: 'https://cdn.test/page.mp4' });
    const v = m.el.querySelector('video');
    await act(async () => { v.dispatchEvent(new Event('error')); });
    const box = m.el.querySelector('[data-video-error]'); expect(box).toBeTruthy(); expect(box.textContent).toMatch(/can.t be played/);
    expect(box.querySelector('a').getAttribute('href')).toBe(A);
    await m.render({ slotVideo: B });
    expect(m.el.querySelector('[data-video-error]')).toBeNull();
    expect(m.el.querySelector('video').getAttribute('src')).toBe(B);
  });
  it('another video starts from the beginning: the play button of the new video is back', async () => {
    const m = await mount({ slotVideo: A }, { video_url: '' });
    const v = m.el.querySelector('video');
    await act(async () => { v.dispatchEvent(new Event('play')); });
    expect(m.el.querySelector('.pk-video-play')).toBeNull();
    await m.render({ slotVideo: B });
    expect(m.el.querySelector('.pk-video-play')).toBeTruthy();
  });
});

describe('thumbnail and video rules for a prospect', () => {
  it("the page's own picture is not worn over a prospect's own video unless they have a thumbnail or picture", () => {
    expect(posterForVariant('https://img.test/page.jpg', { video: A })).toBeNull();
    expect(posterForVariant('https://img.test/page.jpg', { video: A, poster: 'https://img.test/t.png' })).toBe('https://img.test/page.jpg');
    expect(posterForVariant('https://img.test/page.jpg', {})).toBe('https://img.test/page.jpg');
  });
  it('a video the profile lists as not approved (any address form) never reaches the page', () => {
    const config = { businessProfile: { videos: [{ url: 'https://youtu.be/dQw4w9WgXcQ', approved: false, rights: 'owned' }, { url: B, approved: true, rights: 'unknown' }, { url: A, approved: true, rights: 'owned' }] } };
    const bad = unapprovedAssetUrls(config);
    expect(stripUnapprovedAssets({ video: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', headline: 'H' }, bad)).toEqual({ headline: 'H' });
    expect(stripUnapprovedAssets({ video: B }, bad)).toEqual({});
    expect(stripUnapprovedAssets({ video: A }, bad)).toEqual({ video: A });
  });
  it("previewVariantFor gives what the contact's own link shows, and the generic page for a revoked, stale or empty one", () => {
    const cfg = { profileRevision: 2 };
    expect(previewVariantFor({ variant: { headline: 'Hi', video: A, approvedProfileRevision: 2 } }, cfg)).toMatchObject({ headline: 'Hi', video: A });
    expect(previewVariantFor({ variant: { headline: 'Hi', approvedProfileRevision: 1 } }, cfg)).toBeNull();
    expect(previewVariantFor({ linkRevoked: true, variant: { headline: 'Hi' } }, cfg)).toBeNull();
    expect(previewVariantFor({}, cfg)).toBeNull();
  });
  it('two prospects applied to the same page never share video, thumbnail, cards or offer', () => {
    const base = { root: { props: {} }, content: [{ type: 'Hero', props: { id: 'h', headline: 'x', slotVideo: '' } }, { type: 'FeaturesCard', props: { id: 'f', items: [{ icon: 'check', title: 'owner' }] } }] };
    const one = applyVariantToPuck(base, { headline: 'One', video: A, poster: 'https://img.test/1.png', products: [{ name: 'P1', price: '$1' }], offer: { name: 'O1', by: 'One Co' } }).data;
    const two = applyVariantToPuck(base, { headline: 'Two', video: B, poster: 'https://img.test/2.png', products: [{ name: 'P2' }] }).data;
    const s1 = JSON.stringify(one); const s2 = JSON.stringify(two);
    for (const w of ['Two', B, '2.png', 'P2']) expect(s1).not.toContain(w);
    for (const w of ['One', A, '1.png', 'P1', 'O1']) expect(s2).not.toContain(w);
    expect(JSON.stringify(base)).not.toContain('One');   // the saved page is never changed
  });
});
