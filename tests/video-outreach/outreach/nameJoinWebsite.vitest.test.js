// VO-10 gap fix: "Short fade" between a recorded name clip and the shared recording must also work on website-background layouts
// (it was a hard cut there: the transition paired only main-track clips and the camera is the second camera). SYNTHETIC project, no render.
import { describe, expect, it } from 'vitest';
import { defaultDraft, buildCampaignProject } from '../../../apps/video-outreach/src/lib/outreach/draft.js';
import { preparePublishProject } from '../../../apps/video-outreach/src/lib/editor/publish/publishClient.js';
import { timelineToComposition } from '../../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
import { withClip } from '../../../apps/video-outreach/src/lib/outreach/nameClips.js';

const ann = { id: 'c1', firstName: 'Ann', company: 'Acme', email: 'a@x.example', website: 'https://acme.example' };
const bo = { id: 'c2', firstName: 'Bo', company: 'Beta', email: 'b@x.example', website: 'https://beta.example' };
const V = { c2: { url: 'https://store/b.mp3', duration: 2.4 } };

function campaign(join, bg) {
  const d = defaultDraft();
  d.video = { url: 'https://store/rec.webm', duration: 20, hasAudio: true, type: 'both' };
  d.voice = { ...d.voice, mode: 'clone', cloneVoiceId: 'voice_abc123', consent: { at: '2026-11-15T00:00:00Z', userId: 'u1' }, fallbackUrl: 'https://store/g.mp3', fallbackDuration: 1.8 };
  d.cta = { enabled: true, label: 'Book', url: 'https://cal.com/me' };
  d.contacts = [ann, bo];
  d.nameClips = withClip({}, ann, { url: 'https://store/name-c1.webm', duration: 2.2 });
  d.nameJoin = join;
  if (bg) d.background = { ...d.background, mode: 'image', image: 'https://store/bg.jpg', ...bg };
  return d;
}
const build = (d) => buildCampaignProject(d, { variants: V, nameSilenceUrl: 'https://store/silence.wav', now: 1000 });
const prof = (c) => ({ id: c.id, variables: { firstName: c.firstName, company: c.company } });
const model = (p, c = ann) => timelineToComposition(p, { profile: prof(c) });

describe('Short fade on website-background layouts', () => {
  for (const layout of ['bubble', 'side-by-side']) {
    it(`pairs the name clip with the recording body in the ${layout} layout, so the fade really crosses them (preview model and published project)`, () => {
      const d = campaign('fade', { bubble: { layout } });
      const p = build(d);
      expect(p.multiCam).toBeTruthy(); // a website/picture background: the recording is the second camera
      const check = (m) => {
        const tr = m.transitions.find((t) => /^name-join-/.test(t.id));
        expect(tr).toBeTruthy();
        expect(tr.outgoingId).toMatch(/^outreach-name-/);
        expect(tr.incomingId).toMatch(/^outreach-video-/);
        const ids = m.layers.map((l) => l.id);
        expect(ids).toContain(tr.outgoingId); expect(ids).toContain(tr.incomingId);
      };
      check(model(p)); check(model(preparePublishProject(p, { title: p.title }))); // the export reads the same model
    });
  }
  it('a straight cut adds no transition on a website layout, and the main-track layout keeps pairing as before', () => {
    expect(model(build(campaign('cut', { bubble: { layout: 'bubble' } }))).transitions).toEqual([]);
    const plain = model(build(campaign('fade', null)));
    const tr = plain.transitions.find((t) => /^name-join-/.test(t.id));
    expect(tr.outgoingId).toMatch(/^outreach-name-/); expect(tr.incomingId).toMatch(/^outreach-video-/);
  });
  it('does not pair the background picture with anything (the background keeps playing under the fade)', () => {
    const m = model(build(campaign('fade', { bubble: { layout: 'bubble' } })));
    const tr = m.transitions.find((t) => /^name-join-/.test(t.id));
    const bg = m.layers.find((l) => /^outreach-site-/.test(l.id));
    expect([tr.outgoingId, tr.incomingId]).not.toContain(bg.id);
  });
});
