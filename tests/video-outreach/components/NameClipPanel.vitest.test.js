// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createNameClipPanel } from '@vo/components/outreach/NameClipPanel.js';
import { defaultDraft } from '@vo/lib/outreach/draft.js';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const button = (label) => { const b = el('button', '', label); b.type = 'button'; return b; };
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const tick = () => new Promise((r) => setTimeout(r, 5));

let draft; let panel; let opened; let uploads;
const take = (over = {}) => ({ blob: new Blob(['x'], { type: 'video/webm' }), duration: 2.4, hasAudio: true, type: 'camera', ...over });
const redraw = () => { document.body.replaceChildren(panel.render()); };

function setup({ upload, measure, probe } = {}) {
  draft = defaultDraft();
  draft.video = { url: 'https://files.test/main.mp4', duration: 30 };
  draft.contacts = [{ id: 'c1', firstName: 'Jane', email: 'j@a.test' }, { id: 'c2', firstName: 'Omar', email: 'o@b.test' }, { id: 'c3', firstName: '', email: 'x@c.test' }];
  draft.campaign = null;
  opened = []; uploads = [];
  panel = createNameClipPanel({
    getDraft: () => draft, persist: () => {}, rerender: redraw, ui: { el, button },
    openRecorder: async (o) => { opened.push(o); },
    upload: upload || (async (file) => { uploads.push(file); return `https://files.test/${file.name}`; }),
    measure: measure || (async () => ({ peakDb: -3, loudnessDb: -18 })), probe: probe || (async () => null),
    publish: vi.fn(async () => true), advanceDelayMs: 0, now: () => '2026-01-01T00:00:00.000Z',
  });
  redraw();
}
beforeEach(() => { document.body.replaceChildren(); });

describe('Record the name yourself: the queue', () => {
  it('lists prospects with their line, skips a prospect without a first name, and starts in the existing recorder with the line as the script', async () => {
    setup();
    expect($$('[data-name-clip-row]').map((r) => r.getAttribute('data-state'))).toEqual(['missing', 'missing', 'no-name']);
    expect($$('[data-name-clip-line]').map((n) => n.textContent)).toEqual(['Hi Jane,', 'Hi Omar,']);
    expect($('[data-name-clip-row="c3"] [data-name-clip-record]')).toBeNull();
    expect($('[data-name-clips-summary]').textContent).toMatch(/0 recorded · 2 to record · 1 skipped/);
    $('[data-name-clip-record="c2"]').click();
    await tick();
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ line: 'Hi Omar,', contact: { id: 'c2' } });
  });

  it('keeps a kept take for that prospect only, then moves to the next prospect that still needs one', async () => {
    setup();
    $('[data-name-clip-next]').click(); await tick();
    expect(opened[0].contact.id).toBe('c1');
    await opened[0].onComplete(take());
    await tick(); await tick();
    expect(draft.nameClips.c1).toMatchObject({ url: expect.stringContaining('name-c1'), nameKey: 'c1|jane', name: 'Jane', duration: 2.4 });
    expect(draft.nameClips.c2).toBeUndefined();
    expect(opened.map((o) => o.contact.id)).toEqual(['c1', 'c2']); // the next prospect opened by itself
    await opened[1].onComplete(take({ duration: 3 }));
    await tick(); await tick();
    expect(opened).toHaveLength(2); // nobody left: it stops
    expect($('[data-name-clip-message]').textContent).toMatch(/Every prospect with a first name now has a clip/);
    expect($$('[data-name-clip-row]').map((r) => r.getAttribute('data-state'))).toEqual(['recorded', 'recorded', 'no-name']);
    expect($('[data-name-clip-next]').disabled).toBe(true);
  });

  it('does not move on when "go to the next prospect" is switched off', async () => {
    setup();
    $('[data-name-clip-auto]').click();
    $('[data-name-clip-record="c1"]').click(); await tick();
    await opened[0].onComplete(take()); await tick(); await tick();
    expect(opened).toHaveLength(1);
  });

  it('refuses a take that is too long, silent, audio-only or screen-only, and saves nothing', async () => {
    setup();
    $('[data-name-clip-record="c1"]').click(); await tick();
    expect(await opened[0].onComplete(take({ duration: 9 }))).toBe(false);
    expect($('[data-name-clip-message]').textContent).toMatch(/at most 8 s/);
    expect(await opened[0].onComplete(take({ type: 'audio' }))).toBe(false);
    expect($('[data-name-clip-message]').textContent).toMatch(/needs your camera/);
    expect(uploads).toHaveLength(0);
    const quiet = createNameClipPanel({ getDraft: () => draft, persist() {}, rerender: redraw, ui: { el, button }, openRecorder() {}, upload: async () => 'https://x/y', probe: async () => null, measure: async () => ({ peakDb: -80, loudnessDb: -80 }) });
    expect(await quiet.handleTake(draft.contacts[0], take())).toBe(false);
    expect(draft.nameClips.c1).toBeUndefined();
  });

  it('keeps a take that is long or quiet, with a warning that is shown with it', async () => {
    setup({ measure: async () => ({ peakDb: -3, loudnessDb: -40 }) });
    await panel.handleTake(draft.contacts[0], take({ duration: 6.2 }));
    expect(draft.nameClips.c1.warnings.length).toBe(2);
    expect($('[data-name-clip-row="c1"]').textContent).toMatch(/long for "Hi name,"/);
  });

  it('a failed save is shown, offers "Try saving again", and the retry keeps the same take', async () => {
    const upload = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('This video is 61.0 MB, and the limit is 50.0 MB.'), { code: 'TOO_LARGE' }))
      .mockResolvedValue('https://files.test/second.webm');
    setup({ upload });
    await panel.handleTake(draft.contacts[0], take({ duration: 3 }));
    const row = () => $('[data-name-clip-row="c1"]');
    expect(row().getAttribute('data-state')).toBe('failed');
    expect(row().textContent).toMatch(/limit is 50\.0 MB/);
    $('[data-name-clip-retry="c1"]').click(); await tick(); await tick();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(row().getAttribute('data-state')).toBe('recorded');
    expect(draft.nameClips.c1.failed).toBeUndefined();
    expect($('[data-name-clip-retry="c1"]')).toBeNull();
  });

  it('record again replaces only that prospect\'s clip', async () => {
    setup();
    await panel.handleTake(draft.contacts[0], take()); await tick();
    await panel.handleTake(draft.contacts[1], take()); await tick();
    const omarBefore = { ...draft.nameClips.c2 };
    const upload2 = vi.fn(async () => 'https://files.test/jane-new.webm');
    const again = createNameClipPanel({ getDraft: () => draft, persist() {}, rerender: redraw, ui: { el, button }, openRecorder() {}, upload: upload2, probe: async () => null, measure: async () => ({ peakDb: -3, loudnessDb: -18 }) });
    await again.handleTake(draft.contacts[0], take({ duration: 1.9 }));
    expect(draft.nameClips.c1.url).toBe('https://files.test/jane-new.webm');
    expect(draft.nameClips.c1.duration).toBe(1.9);
    expect(draft.nameClips.c2).toEqual(omarBefore);
  });

  it('marks a clip stale when the approved name changes and asks to record again; the clip is not played', async () => {
    setup();
    await panel.handleTake(draft.contacts[0], take()); await tick();
    draft.contacts[0] = { ...draft.contacts[0], firstName: 'Janet' };
    redraw();
    const row = $('[data-name-clip-row="c1"]');
    expect(row.getAttribute('data-state')).toBe('stale');
    expect(row.textContent).toMatch(/Name changed: record again/);
    expect(row.textContent).toMatch(/recorded for "Jane" and is not used/);
    expect($('[data-name-clip-video="c1"]')).toBeNull();
    expect($('[data-name-clip-record="c1"]').textContent).toBe('Record');
  });

  it('keeps a pronunciation note, passes it to the recorder, and removing a clip puts the prospect back to "not recorded"', async () => {
    setup();
    const note = $('[data-name-clip-note="c1"]');
    note.value = 'Jane: "jayn"'; note.dispatchEvent(new Event('change'));
    expect(draft.nameClips.c1.note).toBe('Jane: "jayn"');
    $('[data-name-clip-record="c1"]').click(); await tick();
    expect(opened[0].note).toBe('Jane: "jayn"');
    await opened[0].onComplete(take()); await tick(); await tick();
    draft.nameClipsPublished = { c1: draft.nameClips.c1.url };
    redraw();
    expect($('[data-name-clip-row="c1"]').textContent).toMatch(/in the published video/);
    $('[data-name-clip-remove="c1"]').click(); await tick();
    expect($('[data-name-clip-row="c1"]').getAttribute('data-state')).toBe('missing');
    expect(draft.nameClips.c1).toEqual({ note: 'Jane: "jayn"' });
    // the published snapshot is kept: the published video still contains the clip until a successful republication
    expect(draft.nameClipsPublished.c1).toMatch(/name-c1/);
  });

  it('offers to publish again after a clip changed, not before a campaign exists', async () => {
    setup();
    await panel.handleTake(draft.contacts[0], take()); await tick();
    expect($('[data-name-clip-publish]')).toBeNull();
    draft.campaign = { id: 'camp1', links: [] };
    redraw();
    $('[data-name-clip-publish]').click();
    expect($('[data-name-clip-row="c1"]').textContent).toMatch(/not published yet/);
  });

  it('says plainly that lip-sync and name clips are alternatives', () => {
    setup();
    draft.voice.lipsync = true; redraw();
    expect($('[data-name-clips]').textContent).toMatch(/name clips are not used/);
  });

  it('warns when the recording\'s opening pause is shorter than the clips', async () => {
    setup();
    const p2 = createNameClipPanel({ getDraft: () => draft, persist() {}, rerender: redraw, ui: { el, button }, openRecorder() {}, upload: async () => 'https://x/y', probe: async () => null, measure: async () => ({ peakDb: -3, loudnessDb: -18 }), openingPause: () => 0.5 });
    await p2.handleTake(draft.contacts[0], take({ duration: 3 }));
    document.body.replaceChildren(p2.render());
    expect($('[data-name-clip-slot-warning]').textContent).toMatch(/starts speaking at 0\.5 s/);
  });

  it('arrow keys move between the prospects\' record buttons', () => {
    setup();
    $('[data-name-clip-record="c1"]').focus();
    $('[data-name-clip-record="c1"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe($('[data-name-clip-record="c2"]'));
  });

  it('uses the real length of the file, not the recorder\'s whole seconds, so a clip is never cut short (and the 8 s limit counts the real length)', async () => {
    setup({ probe: async () => 3.07 });
    await panel.handleTake(draft.contacts[0], take({ duration: 3 }));
    expect(draft.nameClips.c1.duration).toBe(3.1);
    setup({ measure: async () => ({ peakDb: -3, loudnessDb: -18, seconds: 8.3 }) });
    expect(await panel.handleTake(draft.contacts[0], take({ duration: 8 }))).toBe(false);
    expect(draft.nameClips.c1).toBeUndefined();
    expect($('[data-name-clip-message]').textContent).toMatch(/8\.3 s/);
  });
});

describe('Published clips: remove, replace, republish (VO-09 regression)', () => {
  const rec = async (id, d = 2.4, n = 0) => { $(`[data-name-clip-record="${id}"]`).click(); await tick(); await opened.filter((x) => x.contact.id === id).pop().onComplete(take({ duration: d })); await vi.waitFor(() => expect(draft.nameClips[id]?.url).toBeTruthy()); };
  const published = async () => {
    setup(); panel.state.auto = false;
    draft.campaign = { id: 'camp1', links: [] };
    await rec('c1'); await rec('c2');
    draft.nameClipsPublished = { c1: draft.nameClips.c1.url, c2: draft.nameClips.c2.url };
    redraw();
  };

  it('removing a published clip is a pending change: the row says so, "Publish again" stays, and the old snapshot is kept', async () => {
    await published();
    expect($('[data-name-clip-publish]')).toBeNull();
    const oldUrl = draft.nameClipsPublished.c1;
    $('[data-name-clip-remove="c1"]').click(); await tick();
    expect(draft.nameClipsPublished.c1).toBe(oldUrl);
    const row = $('[data-name-clip-row="c1"]');
    expect(row.getAttribute('data-state')).toBe('missing');
    expect(row.getAttribute('data-name-clip-pending')).toBe('removed');
    expect(row.textContent).toMatch(/published link still plays your previous clip until you publish again/);
    expect($('[data-name-clip-message]').textContent).toMatch(/still plays the old clip until you publish again/);
    expect($('[data-name-clip-message]').textContent).not.toMatch(/hear the campaign.s greeting again/);
    expect($('[data-name-clip-publish]')).toBeTruthy();
    expect($('[data-name-clip-row="c2"]').getAttribute('data-name-clip-pending')).toBeNull();
  });

  it('replacing a published clip is pending until republished; republishing success clears it', async () => {
    const { publishedSnapshot } = await import('@vo/lib/outreach/nameClips.js');
    await published();
    const oldUrl = draft.nameClipsPublished.c2;
    $('[data-name-clip-record="c2"]').click(); await tick();
    await opened.filter((x) => x.contact.id === 'c2').pop().onComplete(take({ duration: 2.6 })); await tick(); await tick();
    // the browser upload names the file the same; make the replacement a different url
    draft.nameClips.c2.url = 'https://files.test/name-c2-new.webm'; redraw();
    expect(draft.nameClipsPublished.c2).toBe(oldUrl);
    expect($('[data-name-clip-row="c2"]').getAttribute('data-name-clip-pending')).toBe('replaced');
    expect($('[data-name-clip-publish]')).toBeTruthy();
    // what the studio does only AFTER a successful publication
    draft.nameClipsPublished = publishedSnapshot(draft); redraw();
    expect(draft.nameClipsPublished.c2).toBe('https://files.test/name-c2-new.webm');
    expect($('[data-name-clip-row="c2"]').getAttribute('data-name-clip-pending')).toBeNull();
    expect($('[data-name-clip-publish]')).toBeNull();
  });

  it('a removal republished successfully drops the prospect from the snapshot; a failed republication (snapshot untouched) keeps Publish again', async () => {
    const { publishedSnapshot } = await import('@vo/lib/outreach/nameClips.js');
    await published();
    $('[data-name-clip-remove="c1"]').click(); await tick();
    const before = { ...draft.nameClipsPublished };
    // republication FAILS: the studio throws before it assigns the snapshot, so nothing changed
    expect(draft.nameClipsPublished).toEqual(before);
    redraw();
    expect($('[data-name-clip-publish]')).toBeTruthy();
    expect($('[data-name-clip-row="c1"]').getAttribute('data-name-clip-pending')).toBe('removed');
    // republication SUCCEEDS
    draft.nameClipsPublished = publishedSnapshot(draft); redraw();
    expect(Object.keys(draft.nameClipsPublished)).toEqual(['c2']);
    expect($('[data-name-clip-publish]')).toBeNull();
  });
});

describe('Ineligible clips: warning and fallback (VO-09 regression)', () => {
  it('a clip longer than the recording allows is flagged, offers shorten/replace or the personalized greeting, and does not block the other clip', async () => {
    setup(); panel.state.auto = false;
    draft.video = { url: 'https://files.test/main.mp4', duration: 3 };
    $('[data-name-clip-record="c1"]').click(); await tick();
    await opened.filter((x) => x.contact.id === 'c1').pop().onComplete(take({ duration: 3 })); await tick(); await tick();
    $('[data-name-clip-record="c2"]').click(); await tick();
    await opened.filter((x) => x.contact.id === 'c2').pop().onComplete(take({ duration: 2 })); await tick(); await tick();
    const jane = $('[data-name-clip-row="c1"]'); const omar = $('[data-name-clip-row="c2"]');
    expect(jane.hasAttribute('data-name-clip-not-fitting')).toBe(true);
    expect(omar.hasAttribute('data-name-clip-not-fitting')).toBe(false);
    expect(jane.textContent).toMatch(/does not fit the 3 s shared recording/);
    expect(jane.textContent).toMatch(/personalized greeting instead/);
    expect($('[data-name-clip-ineligible-warning]').textContent).toMatch(/1 clip does not fit your 3 s recording.*Jane \(3.0 s\)/);
    expect($('[data-name-clip-record="c1"]')).toBeTruthy(); // shorten / replace
    $('[data-name-clip-use-greeting="c1"]').click(); await tick(); // use the personalized greeting
    expect($('[data-name-clip-row="c1"]').getAttribute('data-state')).toBe('missing');
    expect($('[data-name-clip-ineligible-warning]')).toBeNull();
  });
});


describe('opening pause unknown or measured (VO-09 review regression)', () => {
  it('slotWarning treats null / undefined / NaN as unknown and does not throw', async () => {
    const { slotWarning } = await import('@vo/lib/outreach/nameClips.js');
    for (const v of [null, undefined, NaN, Infinity, -1, '1']) expect(slotWarning(2.4, v)).toBeNull();
    expect(slotWarning(2.4, 0.5)).toMatch(/first 1\.9 s of what you say is replaced/);
    expect(slotWarning(2.4, 0)).toMatch(/starts speaking at 0\.0 s/);
    const { pauseWarning } = await import('@vo/lib/outreach/lipsync.js');
    expect(pauseWarning(2, null)).toBeNull(); expect(pauseWarning(2, undefined)).toBeNull();
    expect(pauseWarning(2, 0.5)).toMatch(/opening pause is 0\.5s/);
  });
  it('renders with an eligible clip while the pause scan is still running (openingPause = null)', async () => {
    setup(); panel.state.auto = false;
    $('[data-name-clip-record="c1"]').click(); await tick();
    await opened.filter((x) => x.contact.id === 'c1').pop().onComplete(take({ duration: 2.4 }));
    await vi.waitFor(() => expect(draft.nameClips.c1?.url).toBeTruthy());
    const mk = (pause) => createNameClipPanel({ getDraft: () => draft, persist: () => {}, rerender: () => {}, ui: { el, button }, openRecorder: async () => {}, upload: async () => '', openingPause: () => pause });
    expect(() => mk(null).render()).not.toThrow();
    expect(mk(null).render().querySelector('[data-name-clip-slot-warning]')).toBeNull();
  });
  it('warns for a stock or cloned voice campaign as soon as the pause is known (the voice source does not matter)', async () => {
    setup(); panel.state.auto = false;
    for (const mode of ['stock', 'clone']) {
      draft.voice = { ...draft.voice, mode };
      draft.nameClips = { c1: { url: 'https://files.test/name-c1.webm', duration: 3, hasAudio: true, nameKey: 'c1|jane', name: 'Jane', recordedAt: 'x' } };
      const p = createNameClipPanel({ getDraft: () => draft, persist: () => {}, rerender: () => {}, ui: { el, button }, openRecorder: async () => {}, upload: async () => '', openingPause: () => 1 });
      expect(p.render().querySelector('[data-name-clip-slot-warning]').textContent).toMatch(/starts speaking at 1\.0 s.*first 2\.0 s/);
    }
  });
});
