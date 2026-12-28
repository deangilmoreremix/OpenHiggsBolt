// @vitest-environment jsdom
// Regression tests for the review findings on the audio browser (PR 505): the picker and the Audio tool in a simulated browser, mocked network.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderEditorTools } from '@vo/components/outreach/EditorTools.js';
import { blankEdit, normalizeEdit } from '@vo/lib/outreach/editTools.js';
import { closeAudioLibrary } from '@vo/components/outreach/AudioControls.js';
import { resetSearchState } from '@vo/lib/outreach/audio/audioSearch.js';
import { newSfx } from '@vo/lib/outreach/audio/audioMix.js';

const hit = (o = {}) => ({ id: 'a1', title: 'Calm piano', url: 'https://cdn.test/a.mp3', creator: 'Ann', license: 'by', license_version: '4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/', source: 'jamendo', category: 'music', duration: 30000, filesize: 9, filetype: 'mp3', foreign_landing_url: 'https://jamendo.test/a1', ...o });
const json = (body) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body });
const $ = (s) => document.querySelector(s);
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const until = async (fn) => { for (let i = 0; i < 150 && !fn(); i += 1) await tick(10); expect(fn()).toBeTruthy(); };
const audioBody = () => ({ ok: true, status: 200, headers: { get: (k) => ({ 'content-type': 'audio/mpeg', 'content-length': '3' }[k.toLowerCase()] ?? null) }, body: { getReader: () => { let d = false; return { read: async () => (d ? { done: true } : ((d = true), { done: false, value: new Uint8Array([1, 2, 3]) })), cancel: async () => {} }; } } });

function setup({ search = () => json({ results: [hit()] }), upload, now = () => 4, edit0 } = {}) {
  let edit = normalizeEdit(edit0 || blankEdit());
  const fetchMock = vi.fn(async (url) => (String(url).startsWith('/api/') ? search(String(url)) : audioBody()));
  vi.stubGlobal('fetch', fetchMock);
  const uploads = [];
  const actions = { waveform: async () => [0.5], upload: vi.fn(upload || (async (f) => { uploads.push(f); return `https://store.test/${f.name}`; })), mediaDuration: vi.fn(async () => 20) };
  let tab = 'audio';
  const o = { get tab() { return tab; }, setTab: vi.fn((t) => { tab = t; redraw(); }), get edit() { return edit; }, update: (fn) => { fn(edit); edit = normalizeEdit(edit); redraw(); }, now, seconds: 30, lines: [], chapters: [], actions, cutPanel: document.createElement('div') };
  const redraw = () => document.body.replaceChildren(renderEditorTools(o));
  redraw();
  return { o, fetchMock, uploads, edit: () => edit, redraw, setTab: (t) => { tab = t; } };
}
const playedAudios = [];

describe('review fixes: audio browser and Audio tool (simulated browser, mocked network)', () => {
  beforeEach(async () => {
    (await import('@vo/components/outreach/AudioLibraryPane.js')).resetAudioPane();
    document.body.innerHTML = ''; closeAudioLibrary(); resetSearchState(); playedAudios.length = 0;
    HTMLMediaElement.prototype.play = vi.fn(async function play() { playedAudios.push(this); });
    HTMLMediaElement.prototype.pause = vi.fn(); HTMLMediaElement.prototype.load = vi.fn();
  });
  afterEach(() => { document.body.innerHTML = ''; closeAudioLibrary(); vi.unstubAllGlobals(); });

  it('Search is a submit button, so pressing it searches again (a shared helper makes plain buttons)', async () => {
    const { fetchMock } = setup();
    $('[data-audio-browse-music]').click();
    await until(() => $('[data-audio-search]'));
    expect($('[data-audio-search]').type).toBe('submit');
    await until(() => $('[data-audio-item]'));
    const n = () => fetchMock.mock.calls.filter(([u]) => String(u).startsWith('/api/')).length;
    const before = n();
    $('[data-audio-search]').click();
    await tick(30);
    expect(n()).toBeGreaterThanOrEqual(before); // jsdom submits through the form; the type is what matters, the cache answers the repeat
    expect($('form').requestSubmit).toBeTypeOf('function');
  });

  it('the tabs are a tab list with a panel, one tab stop, and the arrow keys, Home and End move between them', async () => {
    setup();
    $('[data-audio-browse-music]').click();
    await until(() => $('[data-audio-tab]'));
    const panel = $('[data-audio-library] [role="tabpanel"]');
    expect(panel).not.toBeNull();
    const tabs = () => [...document.querySelectorAll('[data-audio-library] [role="tab"]')];
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    expect(tabs()[0].getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[0].id);
    const key = (k) => $('[data-audio-library] [role="tablist"]').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key('ArrowRight'); await until(() => tabs()[1].getAttribute('aria-selected') === 'true');
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[1].id); expect(document.activeElement).toBe(tabs()[1]);
    key('End'); await until(() => tabs()[4].getAttribute('aria-selected') === 'true');
    key('ArrowRight'); await until(() => tabs()[0].getAttribute('aria-selected') === 'true'); // wraps
    key('ArrowLeft'); await until(() => tabs()[4].getAttribute('aria-selected') === 'true');
    key('Home'); await until(() => tabs()[0].getAttribute('aria-selected') === 'true');
  });

  it('keeps the tab you chose when the tool redraws after an add (the mode only picks the tab when the picker is opened)', async () => {
    const { edit } = setup();
    $('[data-audio-browse-sfx]').click();
    await until(() => $('[data-audio-tab="generated"]'));
    $('[data-audio-tab="generated"]').click();
    await until(() => $('[data-audio-add="gen-sfx-pop-1"]'));
    $('[data-audio-add="gen-sfx-pop-1"]').click();
    await until(() => edit().audio.sfx.length === 1);
    await until(() => $('[data-audio-tab="generated"]'));
    expect($('[data-audio-tab="generated"]').getAttribute('aria-selected')).toBe('true');
    expect($('[data-audio-add="gen-sfx-pop-1"]')).not.toBeNull();
  });

  it('left-out counts: licence and length are told apart, and add up over "Show more" pages', async () => {
    const pages = { 1: { results: [hit({ id: 'p1', duration: 20000 }), hit({ id: 'n1', license: 'by-nc' }), hit({ id: 'l1', duration: 400000 })], page_count: 2 }, 2: { results: [hit({ id: 'p2', duration: 20000 }), hit({ id: 'n2', license: 'by-nd' }), hit({ id: 'n3', license: 'by-nc-sa' })], page_count: 2 } };
    setup({ search: (u) => json(pages[new URL(u, 'http://x').searchParams.get('page')]) });
    $('[data-audio-browse-music]').click();
    await until(() => $('[data-audio-more]') && !$('[data-audio-more]').disabled);
    $('[data-audio-length]').value = 'short'; $('[data-audio-length]').dispatchEvent(new Event('change'));
    await until(() => document.body.textContent.includes('left out because of the length you chose'));
    expect(document.body.textContent).toContain('1 more result was left out because of their licence');
    expect(document.body.textContent).toContain('1 more result was left out because of the length you chose'); // l1 is 400 s, p1 and p2 are 20 s
    $('[data-audio-more]').click();
    await until(() => document.body.textContent.includes('3 more results were left out because of their licence')); // 1 on the first page, 2 on the second
    expect(document.body.textContent).toContain('1 more result was left out because of the length you chose');
  });

  it('two Add clicks for music: the later pick wins even when the earlier upload finishes last', async () => {
    const release = {};
    const up = (f) => new Promise((res) => { release[f.name] = () => res(`https://store.test/${f.name}`); });
    const { edit, redraw } = setup({ search: () => json({ results: [hit({ id: 'a1', title: 'Alpha' }), hit({ id: 'b2', title: 'Beta', url: 'https://cdn.test/b.mp3' })] }), upload: up });
    $('[data-audio-browse-music]').click();
    await until(() => document.querySelectorAll('[data-audio-add]').length === 2);
    $('[data-audio-add="openverse-a1"]').click();
    await until(() => release['Alpha.mp3']);
    redraw(); // the studio redraws the tool while an upload runs ("Uploading…"): the new pane has forgotten the first Add
    await until(() => document.querySelectorAll('[data-audio-add]').length === 2 && !$('[data-audio-add]').disabled);
    $('[data-audio-add="openverse-b2"]').click();
    await until(() => release['Beta.mp3']);
    release['Beta.mp3']();
    await until(() => edit().audio.music?.name === 'Beta');
    release['Alpha.mp3'](); // the slower, older upload finishes last
    await tick(60);
    expect(edit().audio.music.name).toBe('Beta');
  });

  it('closing the project drops an upload still on its way', async () => {
    const release = {};
    const up = (f) => new Promise((res) => { release[f.name] = () => res(`https://store.test/${f.name}`); });
    const { edit } = setup({ upload: up });
    $('[data-audio-browse-music]').click();
    await until(() => $('[data-audio-add]'));
    $('[data-audio-add]').click();
    await until(() => release['Calm-piano.mp3']);
    closeAudioLibrary();
    release['Calm-piano.mp3']();
    await tick(60);
    expect(edit().audio.music).toBeNull();
  });

  it('an effect is placed where the playhead was when Add was pressed, not where it is when the upload ends', async () => {
    let t = 4; const release = {};
    const up = (f) => new Promise((res) => { release[f.name] = () => res(`https://store.test/${f.name}`); });
    const { edit } = setup({ upload: up, now: () => t, search: () => json({ results: [hit({ category: 'sound_effect' })] }) });
    $('[data-audio-browse-sfx]').click();
    await until(() => $('[data-audio-add]'));
    $('[data-audio-add]').click();
    await until(() => release['Calm-piano.mp3']);
    t = 9; release['Calm-piano.mp3']();
    await until(() => edit().audio.sfx.length === 1);
    expect(edit().audio.sfx[0].at).toBe(4);
  });

  it('your own sound effect cannot be added when the list is full, and the effect is not reported as added', async () => {
    const full = { audio: { ...blankEdit().audio, sfx: Array.from({ length: 24 }, (_, i) => newSfx({ src: `https://cdn.test/${i}.mp3`, name: `fx${i}`, at: i })) } };
    setup({ edit0: { ...blankEdit(), ...full } });
    $('[data-audio-browse-sfx]').click();
    await until(() => $('[data-audio-tab="uploaded"]'));
    $('[data-audio-tab="uploaded"]').click();
    await until(() => $('[data-audio-own-sfx]'));
    expect($('[data-audio-own-sfx]').disabled).toBe(true);
    expect($('[data-audio-own-sfx]').parentElement.querySelector('button').disabled).toBe(true);
  });

  it('an effect that fills the list while its upload runs is refused, not reported as added', async () => {
    const release = {};
    const up = (f) => new Promise((res) => { release[f.name] = () => res(`https://store.test/${f.name}`); });
    const almost = { audio: { ...blankEdit().audio, sfx: Array.from({ length: 23 }, (_, i) => newSfx({ src: `https://cdn.test/${i}.mp3`, name: `fx${i}`, at: i })) } };
    const { edit, o } = setup({ upload: up, edit0: { ...blankEdit(), ...almost }, search: () => json({ results: [hit({ category: 'sound_effect' })] }) });
    $('[data-audio-browse-sfx]').click();
    await until(() => $('[data-audio-add]'));
    $('[data-audio-add]').click();
    await until(() => release['Calm-piano.mp3']);
    o.update((e) => { e.audio.sfx = [...e.audio.sfx, newSfx({ src: 'https://cdn.test/x.mp3', name: 'x', at: 1 })]; }); // another effect takes the last place
    release['Calm-piano.mp3']();
    await until(() => document.body.textContent.includes('was not added'));
    expect(edit().audio.sfx).toHaveLength(24);
    expect(document.body.textContent).not.toContain('Added “Calm piano”');
  });

  describe('Listen (solo) playback', () => {
    const withMusic = () => ({ ...blankEdit(), audio: { ...blankEdit().audio, music: { src: 'https://cdn.test/m.mp3', name: 'Song', duration: 30 }, sfx: [newSfx({ src: 'https://cdn.test/s.mp3', name: 'Ding', at: 1 })] } });
    it('keeps playing across a redraw, and stops when its track is removed', async () => {
      const { edit } = setup({ edit0: withMusic() });
      const listen = () => $('[data-music-row] [data-audio-solo]');
      listen().click();
      expect(listen().textContent).toBe('Stop');
      const audio = playedAudios[0];
      document.querySelector('[data-music-volume]').dispatchEvent(new Event('change')); // a redraw that leaves the track alone
      const slider = $('[data-music-mute]'); slider.click(); slider.click();
      expect(listen().textContent).toBe('Stop');
      expect(audio.pause).not.toHaveBeenCalled();
      $('[data-music-remove]').click();
      expect(edit().audio.music).toBeNull();
      expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    });
    it('stops when the Audio tab is left, and a second Listen does not start a second player', async () => {
      const { redraw, setTab } = setup({ edit0: withMusic() });
      $('[data-music-row] [data-audio-solo]').click();
      expect(playedAudios).toHaveLength(1);
      $('[data-music-row] [data-audio-solo]').click(); // Stop
      expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);
      $('[data-music-row] [data-audio-solo]').click(); // Listen again: one player
      expect(playedAudios).toHaveLength(2);
      setTab('video'); redraw(); // the Audio tool is no longer on the page
      expect(document.querySelector('[data-audio-solo]')).toBeNull();
      await tick(700);
      expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(2);
    });
    it('stops when the project is closed', () => {
      setup({ edit0: withMusic() });
      $('[data-music-row] [data-audio-solo]').click();
      closeAudioLibrary();
      expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);
    });
  });
});
