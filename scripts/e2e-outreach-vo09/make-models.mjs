import fs from 'node:fs';
import { defaultDraft, buildCampaignProject, contactProfile, registerVariableSource } from '../../apps/video-outreach/src/lib/outreach/draft.js';
import { timelineToComposition } from '../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
const U = 'http://127.0.0.1:3399/media/';
registerVariableSource(null);
const mk = (cover) => {
  const d = defaultDraft();
  d.video = { url: U + 'rec.mp4', duration: 8, hasAudio: true, type: 'both', width: 1280, height: 720 };
  d.voice = { ...d.voice, mode: 'clone', cloneVoiceId: 'voice_abc123', consent: { at: '2026-11-15T00:00:00Z', userId: 'u1' }, fallbackUrl: U + 'greeting.wav', fallbackDuration: 2.4 };
  d.cta = { enabled: true, label: 'Book', url: 'https://cal.com/me' };
  d.contacts = [{ id: 'c1', firstName: 'Ann', lastName: '', email: 'ann@acme.example', company: 'Acme', website: '' }, { id: 'c2', firstName: '', lastName: '', email: 'x@stay.example', company: '', website: '' }];
  d.greetingCover = cover;
  return d;
};
const covers = {
  'ann-freeze': { id: 'c1', cover: { nameCard: { on: true, company: true }, mode: 'freeze', still: { url: U + 'still.jpg', src: U + 'rec.mp4', at: 0.1 }, introEnd: 3 }, vars: {} },
  'ann-cutaway': { id: 'c1', cover: { nameCard: { on: true, company: true }, mode: 'cutaway', cutaway: { asset: 'logo' } }, vars: { logoUrl: U + 'logo.png' } },
  'bo-noname-freeze': { id: 'c2', cover: { nameCard: { on: true }, mode: 'freeze', still: { url: U + 'still.jpg', src: U + 'rec.mp4', at: 0.1 } }, vars: {} },
  'ann-plain': { id: 'c1', cover: undefined, vars: {} },
};
const out = {};
for (const [k, { id, cover, vars }] of Object.entries(covers)) {
  const d = mk(cover);
  const project = buildCampaignProject(d, { variants: { c1: { url: U + 'greeting.wav', duration: 2.4 } } , now: 1 });
  const c = d.contacts.find((x) => x.id === id);
  const profile = contactProfile(c); profile.variables = { ...(profile.variables || {}), ...vars };
  const model = timelineToComposition(project, { quality: '720p', aspect: '16:9', profile });
  out[k] = { project, model, profileVars: profile.variables };
}
fs.writeFileSync((process.env.VO09_WORK || '.') + '/vo09a-models.json', JSON.stringify(out));
for (const [k, v] of Object.entries(out)) console.log(k, v.project.timelineSeconds, v.project.tracks.map((t) => t.id).join(','), '| layers:', v.model.layers.map((l) => `${l.kind}:${l.type || ''}:${l.id}:${l.from}+${l.durationInFrames}`).join(' '));
