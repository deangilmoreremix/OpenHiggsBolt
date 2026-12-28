// VO-09 final repairs (OHB PR 528 review): ONE eligibility rule for recorded name clips, mixed eligible + ineligible clips, published snapshot,
// and the greeting cutaway drawn above the presenter's bubble. Synthetic data only (unit level): no camera, no real face.
import { describe, it, expect } from 'vitest';
import {
  clipFits, eligibleClips, ineligibleClips, hasUsableClip, voicedContacts, slotSeconds, spliceNameClips, withClip, queueRows, queueSummary,
  pendingClipChanges, publishedSnapshot, recordingSeconds, usableClips, NAME_CLIP_MAX_SECONDS,
} from '../../../apps/video-outreach/src/lib/outreach/nameClips.js';
import { draftGreetings } from '../../../apps/video-outreach/src/lib/outreach/mouthGreetings.js';
import { defaultDraft, buildCampaignProject } from '../../../apps/video-outreach/src/lib/outreach/draft.js';
import { timelineToComposition } from '../../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
import { preparePublishProject } from '../../../apps/video-outreach/src/lib/editor/publish/publishClient.js';

const SILENCE = 'https://store/silence.wav';
const jane = { id: 'c1', firstName: 'Jane', email: 'j@a.test', company: 'Acme' };
const omar = { id: 'c2', firstName: 'Omar', email: 'o@b.test', company: 'Beta' };
const lena = { id: 'c3', firstName: 'Lena', email: 'l@c.test', company: 'Gamma' };
const nobody = { id: 'c4', firstName: '', email: 'n@d.test' };
const U = (c) => `https://store/name-${c}.webm`;

// 3 s recording; Jane's clip is 3.0 s (no room for the 0.5 s guard), Omar 2.0 s (fits), Lena 2.4 s (fits: 2.4 + 0.5 <= 3)
function mixed(videoSeconds = 3, over = {}) {
  const d = defaultDraft();
  d.video = { url: 'https://store/rec.webm', duration: videoSeconds };
  d.voice = { ...d.voice, mode: 'local', fallbackUrl: 'https://store/g.wav', fallbackDuration: 1.5 };
  d.greeting = 'Hi {{firstname}}';
  d.cta = { enabled: false }; d.header = 'Hello'; d.message = 'm';
  d.contacts = [jane, omar, lena, nobody];
  d.nameClips = withClip({}, jane, { url: U('c1'), duration: 3 });
  d.nameClips = withClip(d.nameClips, omar, { url: U('c2'), duration: 2 });
  d.nameClips = withClip(d.nameClips, lena, { url: U('c3'), duration: 2.4 });
  return Object.assign(d, over);
}
const V = Object.fromEntries(['c1', 'c2', 'c3', 'c4'].map((id) => [id, { url: `https://store/g-${id}.mp3`, duration: 1.4, text: 'Hi', name: id }]));
const build = (d, o = {}) => buildCampaignProject(d, { variants: V, nameSilenceUrl: SILENCE, now: 1000, ...o });
const cam = (p) => p.tracks.find((t) => t.name === 'Main Video' || t.name === 'Camera').items;

describe('ONE eligibility rule', () => {
  it('a clip fits when it is at most 8 s and the recording keeps 0.5 s after it', () => {
    expect(clipFits(2.4, 3)).toBe(true);
    expect(clipFits(2.5, 3)).toBe(true);
    expect(clipFits(2.51, 3)).toBe(false); // rounds up to 2.6 + 0.5 > 3
    expect(clipFits(3, 3)).toBe(false);
    expect(clipFits(NAME_CLIP_MAX_SECONDS + 0.1, 60)).toBe(false);
    expect(clipFits(0, 30)).toBe(false);
    expect(clipFits(2, 0)).toBe(false);
  });

  it('the recording length is the timeline length (whole seconds, 30 when unknown)', () => {
    expect(recordingSeconds({ video: { duration: 2.6 } })).toBe(3);
    expect(recordingSeconds({ video: {} })).toBe(30);
    expect(recordingSeconds({})).toBe(30);
  });

  it('splits mixed clips: Omar and Lena fit, Jane does not (recording shorter than her clip)', () => {
    const d = mixed();
    expect(Object.keys(usableClips(d))).toEqual(['c1', 'c2', 'c3']);
    expect(Object.keys(eligibleClips(d))).toEqual(['c2', 'c3']);
    const bad = ineligibleClips(d);
    expect(bad.map((b) => b.contactId)).toEqual(['c1']);
    expect(bad[0].reason).toMatch(/3\.0 s but the shared recording is 3 s/);
    expect(slotSeconds(eligibleClips(d), 3)).toBe(2.4); // the slot follows the longest ELIGIBLE clip, not Jane's
  });

  it('voice generation keeps the prospect whose clip does not fit; it drops only those whose clip will play', () => {
    const d = mixed();
    expect(voicedContacts(d).map((c) => c.id)).toEqual(['c1', 'c4']); // Jane (ineligible) and the prospect without a name are voiced
    expect(hasUsableClip(d, jane)).toBe(false);
    expect(hasUsableClip(d, omar)).toBe(true);
    d.voice.lipsync = true;
    expect(voicedContacts(d).map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  it('a clip that is too long for a short recording is eligible again once the recording is longer', () => {
    expect(Object.keys(eligibleClips(mixed(5))).sort()).toEqual(['c1', 'c2', 'c3']);
    expect(voicedContacts(mixed(5)).map((c) => c.id)).toEqual(['c4']);
  });

  it('every consumer agrees: splice, voicing, mouth check and the published snapshot use the same set', () => {
    const d = mixed();
    const p = build(d);
    const intro = cam(p).find((i) => i.aiPerContact?.kind === 'name-clip');
    expect(Object.keys(intro.aiPerContact.variants)).toEqual(['c2', 'c3']);
    const silent = p.tracks.find((t) => t.id.startsWith('track-voiceover')).items.find((i) => i.tts).tts.variants;
    expect(Object.keys(silent).filter((k) => silent[k].nameClip).sort()).toEqual(['c2', 'c3']); // the AI greeting is silenced only where a clip plays
    const eligibleIds = Object.keys(eligibleClips(d));
    expect(voicedContacts(d).map((c) => c.id).filter((id) => eligibleIds.includes(id))).toEqual([]);
    expect(Object.keys(publishedSnapshot(d))).toEqual(eligibleIds);
    const g = draftGreetings(d, { contactProfile: (c) => c, resolve: (t, c) => t.replace('{{firstname}}', c.firstName), lookup: () => null });
    expect(g.skipped).toBe(2); // Omar and Lena hear their own voice; Jane does not, so she is checked like anyone else
  });

  it('splice with only ineligible clips changes nothing and reports who was left out', () => {
    const d = mixed();
    d.nameClips = { c1: d.nameClips.c1 };
    const tracks = build(mixed(3, { nameClips: {} })).tracks;
    const r = spliceNameClips(tracks, d, { id: 'x', videoSeconds: 3, T: 3, silenceUrl: SILENCE });
    expect(r.applied).toEqual([]); expect(r.notFitting).toEqual(['c1']); expect(r.tracks).toBe(tracks);
    expect(r.skipped).toMatch(/does not fit the recording; that prospect keeps the campaign/);
  });

  it('the queue flags the ineligible clip, counts it, and does not call it "in the video"', () => {
    const d = mixed();
    d.nameClipsPublished = { c1: U('c1'), c2: U('c2') };
    const rows = queueRows(d);
    const j = rows.find((r) => r.contactId === 'c1');
    expect(j).toMatchObject({ state: 'recorded', fits: false, inVideo: false });
    expect(j.outcome).toMatch(/does not fit the 3 s shared recording.*personalized greeting instead.*Shorten or replace/);
    expect(j.outcome).toMatch(/published link still plays your previous clip/); // honest: the old published video is unchanged
    expect(rows.find((r) => r.contactId === 'c2')).toMatchObject({ fits: true, inVideo: true });
    expect(queueSummary(rows).notFitting).toBe(1);
  });

  it('the greeting cover follows the same rule: Jane (clip does not fit) is covered like a normal prospect, Omar (clip plays) is not', () => {
    const d = mixed(8, { nameClips: {} });
    d.nameClips = withClip({}, jane, { url: U('c1'), duration: 8 }); // 8 + 0.5 > 8: does not fit
    d.nameClips = withClip(d.nameClips, omar, { url: U('c2'), duration: 2 });
    d.greetingCover = { nameCard: { on: true }, mode: 'freeze', still: { url: 'https://store/still.jpg', src: 'https://store/rec.webm', at: 0.5 } };
    const p = build(d);
    const comp = (c) => timelineToComposition(p, { profile: { id: c.id, variables: { firstName: c.firstName } } }).layers.find((l) => l.id === 'greeting-freeze');
    expect(comp(jane)?.durationInFrames).toBeGreaterThan(15);
    expect(comp(omar)?.durationInFrames ?? 0).toBeLessThan(2);
  });
});

describe('pending publication changes (snapshot kept until republication)', () => {
  const d0 = () => { const d = mixed(30); d.nameClipsPublished = publishedSnapshot(d); return d; };
  it('nothing pending right after a publication', () => {
    expect(pendingClipChanges(d0())).toEqual({});
  });
  it('removal, replacement, a rename and a new clip are all pending; the snapshot itself is never edited by them', () => {
    const d = d0();
    const snapshot = JSON.stringify(d.nameClipsPublished);
    delete d.nameClips.c1;                                                       // removed
    d.nameClips = withClip(d.nameClips, omar, { url: 'https://store/name-c2-v2.webm', duration: 2 }); // replaced
    d.contacts = d.contacts.map((c) => (c.id === 'c3' ? { ...c, firstName: 'Lenka' } : c)); // renamed -> stale -> not played any more
    d.contacts.push({ id: 'c5', firstName: 'Ed', email: 'e@e.test' });
    d.nameClips = withClip(d.nameClips, d.contacts[4], { url: U('c5'), duration: 1.5 });     // added
    expect(pendingClipChanges(d)).toEqual({ c1: 'removed', c2: 'replaced', c3: 'removed', c5: 'added' });
    expect(JSON.stringify(d.nameClipsPublished)).toBe(snapshot);
    expect(publishedSnapshot(d)).toEqual({ c2: 'https://store/name-c2-v2.webm', c5: U('c5') });
  });
  it('a clip that stops fitting (shorter recording) is a pending removal, and lip-sync has no pending clip changes', () => {
    const d = d0(); d.video.duration = 2;
    expect(Object.keys(pendingClipChanges(d)).sort()).toEqual(['c1', 'c2', 'c3']);
    d.voice.lipsync = true;
    expect(pendingClipChanges(d)).toEqual({});
  });
});

describe('greeting cutaway is drawn above the presenter (camera-only, website background bubble)', () => {
  const cover = { nameCard: { on: false }, mode: 'cutaway', cutaway: { asset: 'logo' } };
  const frames = (project, c = jane) => timelineToComposition(project, { profile: { id: c.id, variables: { firstName: c.firstName, logoUrl: 'https://store/logo.png' } } });
  it('camera-only / screen+camera (one recording track): the cutaway layers come after the camera layers', () => {
    const d = mixed(20, { nameClips: {} }); d.greetingCover = cover;
    const layers = frames(build(d)).layers;
    const idx = (id) => layers.findIndex((l) => l.id === id);
    expect(idx('greeting-cutaway-plate')).toBeGreaterThan(layers.findIndex((l) => /outreach-video/.test(l.id)));
    expect(idx('greeting-cutaway')).toBeGreaterThan(idx('greeting-cutaway-plate'));
  });
  it('website background with the presenter in a bubble: the bubble no longer sits above the cutaway', () => {
    const d = mixed(20, { nameClips: {} }); d.greetingCover = cover;
    d.background = { ...d.background, mode: 'image', image: 'https://store/bg.jpg' };
    const comp = frames(preparePublishProject(build(d), { title: 't' }));
    const L = comp.layers;
    const bubble = L.findIndex((l) => l.camera === 'second');
    expect(bubble).toBeGreaterThanOrEqual(0);
    const plate = L.findIndex((l) => l.id === 'greeting-cutaway-plate');
    const pic = L.findIndex((l) => l.id === 'greeting-cutaway');
    expect(plate).toBeGreaterThan(bubble);
    expect(pic).toBeGreaterThan(plate);
    expect(L[plate].coversCamera).toBe(true);
  });
  it('without a cutaway the bubble stays on top of everything else, as before', () => {
    const d = mixed(20, { nameClips: {} }); d.greetingCover = { nameCard: { on: true }, mode: 'none' };
    d.background = { ...d.background, mode: 'image', image: 'https://store/bg.jpg' };
    const L = frames(build(d)).layers;
    const media = L.filter((l) => l.kind === 'video' || l.kind === 'image');
    expect(media[media.length - 1].camera).toBe('second');
  });
});

describe('name card lasts exactly each prospect\'s own greeting or clip (review fix)', () => {
  // 20 s recording, fallback greeting 1.5 s, name card on (cover off). Ann's clip 4 s; Bob has the AI greeting (1.4 s); Eve no variant (fallback 1.5 s).
  const ann = { id: 'a', firstName: 'Ann', email: 'a@x.test' }; const bob = { id: 'b', firstName: 'Bob', email: 'b@x.test' }; const eve = { id: 'e', firstName: 'Eve', email: 'e@x.test' };
  const mk = (clips, secs = 20, mode = 'none') => {
    const d = defaultDraft();
    d.video = { url: 'https://store/rec.webm', duration: secs };
    d.voice = { ...d.voice, mode: 'local', fallbackUrl: 'https://store/g.wav', fallbackDuration: 1.5 };
    d.greeting = 'Hi {{firstname}}'; d.cta = { enabled: false }; d.header = 'h'; d.message = 'm';
    d.contacts = [ann, bob, eve]; d.greetingCover = { nameCard: { on: true }, mode, disclosure: { on: true } };
    d.nameClips = {};
    for (const [c, sec] of clips) d.nameClips = withClip(d.nameClips, c, { url: `https://store/${c.id}.webm`, duration: sec });
    return d;
  };
  const variants = { b: { url: 'https://store/gb.mp3', duration: 1.4, text: 'Hi Bob', name: 'Bob' } };
  const cardSecs = (d, c, id = 'greeting-name-card') => {
    const p = buildCampaignProject(d, { variants, nameSilenceUrl: SILENCE, now: 1 });
    const l = timelineToComposition(p, { profile: { id: c.id, variables: { firstName: c.firstName } } }).layers.find((x) => x.id === id);
    return l ? l.durationInFrames / 30 : 0;
  };
  it('a 4 s clip with a 1.5 s fallback greeting: Ann\'s card lasts 4 s, Bob 1.4 s, Eve 1.5 s', () => {
    const d = mk([[ann, 4]]);
    expect(cardSecs(d, ann)).toBeCloseTo(4, 1);
    expect(cardSecs(d, bob)).toBeCloseTo(1.4, 1);
    expect(cardSecs(d, eve)).toBeCloseTo(1.5, 1);
  });
  it('mixed clip and non-clip prospects: each card equals its own length; no cover or caption for the clip prospect', () => {
    const d = mk([[ann, 4], [bob, 2.4]], 20, 'none');
    expect(cardSecs(d, ann)).toBeCloseTo(4, 1);
    expect(cardSecs(d, bob)).toBeCloseTo(2.4, 1);
    expect(cardSecs(d, eve)).toBeCloseTo(1.5, 1);
    expect(cardSecs(d, ann, 'greeting-disclosure')).toBe(0);
    expect(cardSecs(d, eve, 'greeting-disclosure')).toBeCloseTo(1.5, 1); // caption keeps the synthetic window
  });
  it('an ineligible clip does not extend the card: it keeps the greeting window', () => {
    const d = mk([[ann, 4]], 4); // 4 s recording: the 4 s clip does not fit
    expect(cardSecs(d, ann)).toBeCloseTo(1.5, 1);
    expect(cardSecs(d, bob)).toBeCloseTo(1.4, 1);
  });
  it('the cover window itself is not lengthened by a long clip', () => {
    const d = mk([[ann, 4]], 20, 'cutaway'); d.greetingCover.cutaway = { asset: 'logo' };
    const p = buildCampaignProject(d, { variants, nameSilenceUrl: SILENCE, now: 1 });
    const l = timelineToComposition(p, { profile: { id: 'e', variables: { logoUrl: 'https://store/l.png' } } }).layers.find((x) => x.id === 'greeting-cutaway-plate');
    expect(l.durationInFrames / 30).toBeCloseTo(1.5, 1);
  });
});

describe('camera stays below the cutaway whatever is added after it (review fix)', () => {
  const site = (scenes, cover = { nameCard: { on: true }, mode: 'cutaway', cutaway: { asset: 'logo' } }) => {
    const d = mixed(20, { nameClips: {} }); d.greetingCover = cover;
    d.background = { ...d.background, mode: 'image', image: 'https://store/bg.jpg' };
    d.scenes = { ...d.scenes, ...scenes };
    return timelineToComposition(build(d), { profile: { id: 'c2', variables: { firstName: 'Omar', logoUrl: 'https://store/logo.png', firstFrameUrl: 'https://store/f.png', lastFrameUrl: 'https://store/l.png', productImageUrl: 'https://store/p.png', serviceImageUrl: 'https://store/s.png', locationImageUrl: 'https://store/loc.png' } } }).layers;
  };
  const at = (L, id) => L.findIndex((l) => l.id === id);
  const cam = (L) => L.findIndex((l) => l.camera === 'second');
  it('website background + cutaway + a closing scene: the camera is below the cutaway, the scene stays below the camera', () => {
    const L = site({ closing: { on: true, seconds: 3 } });
    const closing = L.findIndex((l) => /closing/.test(l.id));
    expect(closing).toBeGreaterThanOrEqual(0);
    expect(cam(L)).toBeGreaterThan(closing);
    expect(at(L, 'greeting-cutaway-plate')).toBeGreaterThan(cam(L));
    expect(at(L, 'greeting-cutaway')).toBeGreaterThan(at(L, 'greeting-cutaway-plate'));
  });
  it('several scenes before and after the cover: same result', () => {
    const L = site({ opening: { on: true, seconds: 2 }, closing: { on: true, seconds: 3 }, product: { on: true, start: 4, seconds: 3, mode: 'full' }, service: { on: true, start: 8, seconds: 3, mode: 'pip' } });
    const media = L.filter((l) => (l.kind === 'video' || l.kind === 'image') && !l.coversCamera);
    expect(media.filter((l) => /^scene-/.test(l.id))).toHaveLength(4);
    expect(cam(L)).toBeGreaterThan(Math.max(...media.filter((l) => !l.camera).map((l) => L.indexOf(l)))); // camera above every non-covering media layer, as before
    expect(L.filter((l) => l.coversCamera).every((l) => L.indexOf(l) > cam(L))).toBe(true);
  });
  it('the name card is still above the cutaway and the camera', () => {
    const L = site({ closing: { on: true, seconds: 3 } });
    expect(at(L, 'greeting-name-card')).toBeGreaterThan(at(L, 'greeting-cutaway'));
  });
  it('no cover present: the order is exactly as before (camera above every media layer)', () => {
    const L = site({ closing: { on: true, seconds: 3 } }, { nameCard: { on: true }, mode: 'none' });
    const media = L.filter((l) => l.kind === 'video' || l.kind === 'image');
    expect(media[media.length - 1].camera).toBe('second');
    expect(L.some((l) => l.coversCamera)).toBe(false);
  });
});
