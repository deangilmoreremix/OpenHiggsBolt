// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderEditorTools, TABS } from '@vo/components/outreach/EditorTools.js';
import { blankEdit, normalizeEdit } from '@vo/lib/outreach/editTools.js';

function mount(tab, extra = {}) {
  let edit = normalizeEdit(blankEdit());
  const calls = [];
  const actions = {
    removeSilences: vi.fn(), frameFace: vi.fn(), applyBackground: vi.fn(), upload: vi.fn(async () => 'https://cdn.x/music.mp3'), picture: vi.fn(async () => 'https://cdn.x/logo.png'),
    waveform: vi.fn(async () => [0.2, 1, 0.5]), makeCaptions: vi.fn(), captionsFile: vi.fn(), makeChapters: vi.fn(), mediaDuration: vi.fn(async () => 42),
  };
  const o = {
    tab, setTab: vi.fn(), get edit() { return edit; },
    update: (fn, opts) => { fn(edit); edit = normalizeEdit(edit); calls.push(opts || {}); },
    now: () => 3, seconds: 20, lines: [], chapters: [], setChapters: vi.fn(), actions, cutPanel: document.createElement('div'), ...extra,
  };
  const node = renderEditorTools(o);
  document.body.replaceChildren(node);
  return { o, actions, calls, edit: () => edit };
}
const $ = (s) => document.querySelector(s);
// The studio re-renders the panel after each change; the harness does it by hand.
const redraw = (o) => document.body.replaceChildren(renderEditorTools(o));

describe('Video Outreach editor tools', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('shows every tab and switches', () => {
    const { o } = mount('cut');
    expect([...document.querySelectorAll('[data-tools-tab]')].map((b) => b.dataset.toolsTab)).toEqual(TABS.map(([k]) => k));
    $('[data-tools-tab="look"]').click();
    expect(o.setTab).toHaveBeenCalledWith('look');
  });

  it('cut: remove silences and transitions', () => {
    const { actions, edit } = mount('cut');
    $('[data-silence="normal"]').click();
    expect(actions.removeSilences).toHaveBeenCalledWith('normal');
    $('[data-transition="fade"]').click();
    expect(edit().transition).toBe('fade');
  });

  describe('split, reorder and freeze frame (Cut tab)', () => {
    it('splits at the playhead, reorders, deletes and joins the parts', () => {
      const { o, edit } = mount('cut', { now: () => 8, seconds: 20 });
      expect(document.querySelectorAll('[data-split-part]')).toHaveLength(1);
      $('[data-split-here]').click(); redraw(o);
      expect(edit().finish.segments).toEqual([[0, 8], [8, 20]]);
      expect(document.querySelectorAll('[data-split-part]')).toHaveLength(2);
      $('[data-split-earlier="1"]').click(); redraw(o);
      expect(edit().finish.segments).toEqual([[8, 20], [0, 8]]);
      $('[data-split-delete="0"]').click(); redraw(o);
      expect(edit().finish.segments).toEqual([[0, 8]]);
      $('[data-split-join]').click();
      expect(edit().finish.segments).toEqual([]);
    });

    it('will not split too close to a part edge, and says why', () => {
      const { edit } = mount('cut', { now: () => 0.03, seconds: 20 });
      $('[data-split-here]').click();
      expect(edit().finish.segments).toEqual([]);
      expect($('[data-split-msg]').textContent).toMatch(/at least 0.1 s inside/);
    });

    it('freezes a frame at the playhead for a chosen hold, moves it and removes it', () => {
      const { o, edit } = mount('cut', { now: () => 5, seconds: 20 });
      expect($('[data-freeze-remove]').disabled).toBe(true);
      const hold = $('[data-freeze-hold]'); hold.value = '2.5'; hold.dispatchEvent(new Event('change'));
      $('[data-freeze-here]').click(); redraw(o);
      expect(edit().finish.freeze).toEqual({ at: 5, hold: 2.5 });
      expect($('[data-split-tools]').textContent).toMatch(/Finished length[^.]*22\.50 s/);
      $('[data-freeze-remove]').click();
      expect(edit().finish.freeze).toBe(null);
    });

    it('shows the frame number and time at the playhead using the clip frame rate', () => {
      mount('cut', { now: () => 2, fps: 25, seconds: 20 });
      expect($('[data-split-tools]').textContent).toMatch(/frame 50 \u00b7 2\.00 s/);
    });
  });

  describe('audio: speed and equaliser', () => {
    it('speed is on the Look tab and changes the finishing recipe', () => {
      const { edit } = mount('look');
      const s = $('[data-finish-speed]'); s.value = '1.5'; s.dispatchEvent(new Event('change'));
      expect(edit().finish.speed).toBe(1.5);
    });
    it('bass and treble are on the Audio tab, scaled -1..1', () => {
      const { edit } = mount('audio');
      const b = $('[data-finish-bass]'); b.value = '0.5'; b.dispatchEvent(new Event('change'));
      const t = $('[data-finish-treble]'); t.value = '-0.25'; t.dispatchEvent(new Event('change'));
      expect(edit().finish.bass).toBe(0.5);
      expect(edit().finish.treble).toBe(-0.25);
    });
  });

  it('audio: noise model is off by default, has a strength, a size note, and a before/after listen', async () => {
    const { edit, actions } = mount('audio', {});
    actions.denoisePreview = vi.fn(async () => ({ before: 'blob:before', after: 'blob:after', seconds: 12 }));
    expect(edit().finish.rnnoise).toBe(0);
    expect($('[data-finish-rnnoise-box]').textContent).toMatch(/149 KB/);
    expect($('[data-finish-rnnoise-box]').textContent).toMatch(/Off/);
    const r = $('[data-finish-rnnoise]'); r.value = '0.6'; r.dispatchEvent(new Event('change'));
    expect(edit().finish.rnnoise).toBe(0.6);
    $('[data-finish-rnnoise-preview]').click();
    await Promise.resolve(); await Promise.resolve();
    expect(actions.denoisePreview).toHaveBeenCalledWith(0.6);
  });

  describe('undo / redo, voiceovers and video details', () => {
    it('shows Undo and Redo and calls the history', () => {
      const history = { canUndo: () => true, canRedo: () => false, undo: vi.fn(), redo: vi.fn() };
      mount('cut', { history });
      expect($('[data-edit-undo]').disabled).toBe(false); expect($('[data-edit-redo]').disabled).toBe(true);
      $('[data-edit-undo]').click(); expect(history.undo).toHaveBeenCalled();
    });

    it('audio: adds a voiceover from a file at the playhead, sets its volume and removes it', async () => {
      const { o, actions, edit } = mount('audio', { now: () => 4.5 });
      actions.upload.mockResolvedValue('https://cdn.x/vo.wav'); actions.mediaDuration.mockResolvedValue(6);
      const input = $('[data-voiceover-file]');
      Object.defineProperty(input, 'files', { value: [new File(['x'], 'Intro line.wav', { type: 'audio/wav' })] });
      input.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 0));
      expect(edit().audio.voiceovers).toHaveLength(1);
      expect(edit().audio.voiceovers[0]).toMatchObject({ src: 'https://cdn.x/vo.wav', name: 'Intro line', at: 4.5, duration: 6, volume: 1 });
      redraw(o);
      expect(document.querySelectorAll('[data-voiceover-row]')).toHaveLength(1);
      const v = $('[data-voiceover-volume]'); v.value = '0.7'; v.dispatchEvent(new Event('change'));
      expect(edit().audio.voiceovers[0].volume).toBe(0.7);
      redraw(o); $('[data-voiceover-remove]').click();
      expect(edit().audio.voiceovers).toEqual([]);
    });

    it('audio: speaks typed text with the local voice and inserts it', async () => {
      const { actions, edit } = mount('audio', { now: () => 1 });
      actions.speakVoiceover = vi.fn(async () => ({ src: 'https://cdn.x/spoken.wav', duration: 2.2 }));
      document.body.replaceChildren(renderEditorTools({ ...{ tab: 'audio', setTab() {}, get edit() { return edit(); }, update: (fn) => fn(edit()), now: () => 1, seconds: 20, lines: [], chapters: [], setChapters() {}, cutPanel: document.createElement('div') }, actions }));
      $('[data-voiceover-text]').value = 'Hello Sam';
      $('[data-voiceover-speak]').click();
      await new Promise((r) => setTimeout(r, 0));
      expect(actions.speakVoiceover).toHaveBeenCalledWith('Hello Sam');
      expect(edit().audio.voiceovers[0]).toMatchObject({ src: 'https://cdn.x/spoken.wav', at: 1, duration: 2.2 });
    });

    it('cut: shows the MediaInfo details when asked', async () => {
      const { actions } = mount('cut', { sourceUrl: 'blob:a' });
      expect($('[data-video-details]')).toBeNull(); // only when the studio supplies the action
      actions.mediaDetails = vi.fn(async () => ({ src: 'blob:a', rows: [['Resolution', '1280 x 720'], ['Audio codec', 'Opus']] }));
      document.body.replaceChildren(renderEditorTools({ tab: 'cut', setTab() {}, edit: normalizeEdit(blankEdit()), update() {}, now: () => 0, seconds: 5, lines: [], chapters: [], setChapters() {}, actions, cutPanel: document.createElement('div'), sourceUrl: 'blob:a' }));
      $('[data-video-details-read]').click();
      await new Promise((r) => setTimeout(r, 0));
      expect($('[data-detail="Resolution"]').textContent).toBe('1280 x 720');
      expect($('[data-detail="Audio codec"]').textContent).toBe('Opus');
    });
  });
});
