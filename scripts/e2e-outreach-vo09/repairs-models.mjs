// Builds the compositions exported by repairs-export.cjs (VO-09 repairs). The studio modules need vitest's transforms: copy this into a throw-away tests/video-outreach/zz-models.vitest.test.js (it already wraps the work in it()), set OUT to the work dir, run once.
import fs from 'node:fs';
import { it } from 'vitest';
import { defaultDraft, buildCampaignProject, contactProfile, registerVariableSource } from '../../apps/video-outreach/src/lib/outreach/draft.js';
import { withClip } from '../../apps/video-outreach/src/lib/outreach/nameClips.js';
import { timelineToComposition } from '../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
const U = 'https://media.test/';
const OUT = '/tmp/claude-0/s/721313617858/scratchpad/vo09f/';
const ann = { id: 'c1', firstName: 'Ann', lastName: 'Baker', email: 'ann@acme.example', company: 'Acme', website: '' };
const bob = { id: 'c2', firstName: 'Bob', lastName: 'Chen', email: 'bob@beta.example', company: 'Beta', website: '' };
const noname = { id: 'c3', firstName: '', lastName: 'Fox', email: 'fox@x.example', company: '', website: '' };
const jane = { id: 'j1', firstName: 'Jane', lastName: 'Roe', email: 'jane@g.example', company: 'G', website: '' };
const omar = { id: 'o1', firstName: 'Omar', lastName: 'Ali', email: 'omar@g.example', company: 'H', website: '' };
const lena = { id: 'l1', firstName: 'Lena', lastName: 'Ng', email: 'lena@g.example', company: 'I', website: '' };
function base(rec, secs, contacts, over = {}) {
  const d = defaultDraft();
  d.video = { url: U + rec, duration: secs, hasAudio: true, type: 'both', width: 1280, height: 720 };
  d.voice = { ...d.voice, mode: 'local', fallbackUrl: U + 'g-fallback.mp3', fallbackDuration: 1.5 };
  d.greeting = 'Hi {{firstname}}'; d.fallbacks = { firstname: 'there', company: 'your company' };
  d.cta = { enabled: false }; d.header = 'h'; d.message = 'm'; d.contacts = contacts;
  return Object.assign(d, over);
}
const clip = (d, c, file, dur) => { d.nameClips = withClip(d.nameClips, c, { url: U + file, duration: dur }); };
const out = {};
const emit = (key, d, c, variants, { vars = {}, strip = false } = {}) => {
  let project = buildCampaignProject(d, { variants, nameSilenceUrl: U + 'silence.wav', now: 1 });
  if (strip) project = JSON.parse(JSON.stringify(project).replace(/"coversCamera":true,?/g, ''));
  const profile = contactProfile(c); profile.variables = { ...(profile.variables || {}), ...vars };
  const model = timelineToComposition(project, { quality: '720p', aspect: '16:9', profile });
  out[key] = { model, layers: model.layers.map((l) => `${l.kind}:${l.id}@${l.from}+${l.durationInFrames}${l.camera ? ':' + l.camera : ''}`), plannedSeconds: project.timelineSeconds, modelSeconds: model.durationInSeconds };
};
const V1 = { c2: { url: U + 'g-bob.mp3', duration: 1.6, text: 'Hi Bob', name: 'Bob' }, c3: { url: U + 'g-fallback.mp3', duration: 1.5, text: 'Hi there', name: '' } };
it('models', () => {
  registerVariableSource(null);
  // X: 10 s recording, Ann has a recorded clip (2.4 s), Bob the AI greeting; name card + held still
  const still = { url: U + 'still.jpg', src: U + 'rec.mp4', at: 0.6 };
  const X = () => { const d = base('rec.mp4', 10, [ann, bob, noname], { greetingCover: { nameCard: { on: true, company: false }, mode: 'freeze', still, introEnd: 3 } }); clip(d, ann, 'ann-clip.mp4', 2.4); return d; };
  for (const c of [ann, bob, noname]) emit('X-' + c.id, X(), c, V1);
  // W: website-style background, presenter in a bubble, cutaway with their logo; name card off / on; no picture; pre-fix ordering
  const W = (card) => base('rec.mp4', 10, [bob, noname], { background: { mode: 'image', image: 'https://media.test/bg.jpg' }, greetingCover: { nameCard: { on: card }, mode: 'cutaway', cutaway: { asset: 'logo' }, introEnd: 3 } });
  emit('W-fixed', W(false), bob, V1, { vars: { logoUrl: U + 'logo.png' } });
  emit('W-prefix', W(false), bob, V1, { vars: { logoUrl: U + 'logo.png' }, strip: true });
  emit('W-card', W(true), bob, V1, { vars: { logoUrl: U + 'logo.png' } });
  emit('W-nopic', W(false), bob, V1, {});
  // S: 3 s recording; Jane's 3.0 s clip does not fit, Omar's 2.0 s clip does, Lena has none
  const S = () => { const d = base('rec3.mp4', 3, [jane, omar, lena]); clip(d, jane, 'jane-clip.mp4', 3); clip(d, omar, 'omar-clip.mp4', 2); return d; };
  const VS = { j1: { url: U + 'g-jane.mp3', duration: 1.6, text: 'Hi Jane', name: 'Jane' }, l1: { url: U + 'g-bob.mp3', duration: 1.6, text: 'Hi Lena', name: 'Lena' } };
  for (const c of [jane, omar, lena]) emit('S-' + c.id, S(), c, VS);
  // R: Ann's published clip, then removed, then replaced (each is what a link plays after that publication)
  const R = (file) => { const d = base('rec.mp4', 10, [ann, bob]); if (file) clip(d, ann, file, 2.4); return d; };
  const VR = { c1: { url: U + 'g-ann.mp3', duration: 1.6, text: 'Hi Ann', name: 'Ann' }, c2: V1.c2 };
  emit('R-published', R('ann-clip.mp4'), ann, { c2: V1.c2 });
  emit('R-removed', R(null), ann, VR);
  emit('R-replaced', R('ann-clip2.mp4'), ann, { c2: V1.c2 });
  fs.writeFileSync(OUT + 'models.json', JSON.stringify(out).split('https://media.test/').join('http://127.0.0.1:3398/media/'));
  for (const [k, v] of Object.entries(out)) console.log(k, v.plannedSeconds, v.modelSeconds, v.layers.join(' '));
});
