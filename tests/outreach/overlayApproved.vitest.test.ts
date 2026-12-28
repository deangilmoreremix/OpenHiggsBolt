// VO-06 task 7: business information reaches the overlays only after the user approved or typed it, and a video drawn from approved information
// agrees between the preview and the export. Uses the studio's real token sources (the ones the Research card registers) and the real timeline model.
import { describe, it, expect, afterEach } from 'vitest';
import { registerTokenSource, registerVariableSource, contactProfile } from '../../apps/video-outreach/src/lib/outreach/draft.js';
import { researchValues } from '../../apps/video-outreach/src/lib/outreach/research/personalize.js';
import { sceneValues } from '../../apps/video-outreach/src/lib/outreach/research/scenes.js';
import { sceneTracks } from '../../apps/video-outreach/src/lib/outreach/scenes.js';
import { newOverlay, normalizeEdit, personalTracks } from '../../apps/video-outreach/src/lib/outreach/editTools.js';
import { timelineToComposition } from '../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';

const T = 20;
const contact = { id: 'c1', firstName: 'Ann', lastName: 'Lee', company: 'Acme Plumbing', website: 'https://acme.example', email: 'ann@acme.example' };
const PRODUCT_IMG = 'https://acme.example/img/heater.jpg';
const LOGO = 'https://acme.example/img/logo.png';
// What the scan FOUND (not approved): a product, an offer, a quote, pictures. None of it has been approved or chosen.
const scanned = { approved: {}, overrides: {}, candidates: { product: 'Tankless heater', offer: '50% off', testimonial: 'Best plumber ever', picture: PRODUCT_IMG, logo: LOGO } };
const approved = { approved: { product: 'Tankless heater', businessName: 'Acme Plumbing Ltd' }, overrides: { slot_product: PRODUCT_IMG, color: '#0a5cff' } };

function install(rec: object, logo = '') {
  registerTokenSource(() => researchValues(rec as never).values);
  registerVariableSource(() => sceneValues(rec as never, { logo }));
}
afterEach(() => { registerTokenSource(null as never); registerVariableSource(null as never); });

const edit = () => normalizeEdit({
  overlays: [
    { ...newOverlay('text', { start: 0, end: 5 }), id: 'ov-b', text: '{{businessname}}: {{product}}' },
    { ...newOverlay('text', { start: 0, end: 5 }), id: 'ov-c', text: 'For {{company}}, {{firstName}}' },
  ],
});
const model = (rec: object, { scenes = true, logo = '' } = {}) => {
  install(rec, logo);
  const e = edit();
  const tracks = [...personalTracks(e, T), ...(scenes ? sceneTracks({ product: { on: true, start: 2, seconds: 4, mode: 'pip' }, overlay: { on: true, position: 'bl', size: 14 } }, T) : [])];
  return timelineToComposition({ title: 't', timelineSeconds: T, tracks }, { quality: '720p', profile: contactProfile(contact, {}) });
};
const texts = (m: any) => m.layers.filter((l: any) => l.type === 'overlay-text').map((l: any) => l.options.text);

describe('unapproved business information never enters a generated video', () => {
  it('with nothing approved, researched facts and pictures are not drawn; only the contact’s own fields are', () => {
    const m = model(scanned, { logo: '' });
    const t = texts(m).join(' | ');
    expect(t).toContain('For Acme Plumbing, Ann');
    expect(t).not.toMatch(/Tankless|50% off|Best plumber/);
    const imgs = m.layers.filter((l: any) => l.kind === 'image' || l.type === 'overlay-personalized-image');
    for (const l of imgs) expect(JSON.stringify(l)).not.toContain('acme.example/img'); // no scanned picture or logo
  });
  it('a logo that was found but not approved is not drawn either', () => {
    const m = model(scanned, { logo: '' });
    expect(JSON.stringify(m)).not.toContain(LOGO);
  });
  it('after approval the same overlays fill in from the approved facts, the chosen product picture and the approved logo, and only those', () => {
    const m = model(approved, { logo: LOGO });
    expect(texts(m).join(' | ')).toContain('Tankless heater');
    const json = JSON.stringify(m);
    expect(json).toContain(PRODUCT_IMG); expect(json).toContain(LOGO);
    expect(json).not.toMatch(/50% off|Best plumber/);
  });
  it('an approved offer that has ended is not drawn', () => {
    install({ approved: { offer: '50% off', offerExpiresAt: '2000-01-01T00:00:00Z' }, overrides: {} });
    const m = timelineToComposition({ title: 't', timelineSeconds: T, tracks: personalTracks(normalizeEdit({ overlays: [{ ...newOverlay('text', { start: 0, end: 5 }), id: 'o', text: 'Now: {{offer}}' }] }), T) }, { quality: '720p', profile: contactProfile(contact, {}) });
    expect(JSON.stringify(m)).not.toContain('50% off');
  });
});

describe('approved overlays: preview and export draw them at the same place and time', () => {
  it('the burned-in scene overlays are identical in geometry and seconds at every export size', () => {
    install(approved, LOGO);
    const tracks = sceneTracks({ product: { on: true, start: 2, seconds: 4, mode: 'pip' }, overlay: { on: true, position: 'br', size: 14 } }, T);
    const at = (quality: string, fps: number) => timelineToComposition({ title: 't', timelineSeconds: T, tracks }, { quality, fps, profile: contactProfile(contact, {}) }).layers;
    const a = at('720p', 30); const b = at('1080p', 24);
    expect(a.length).toBeGreaterThan(0);
    expect(b.map((l: any) => [l.id, l.options?.geometry, l.clipTransform])).toEqual(a.map((l: any) => [l.id, l.options?.geometry, l.clipTransform]));
    b.forEach((l: any, i: number) => { expect(l.from / 24).toBeCloseTo(a[i].from / 30, 1); expect(l.durationInFrames / 24).toBeCloseTo(a[i].durationInFrames / 30, 1); });
  });
});
