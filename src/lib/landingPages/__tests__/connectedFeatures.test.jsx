// @vitest-environment jsdom
// VP-062 interactive transcript, VP-127 lazy video, quality choices, and the "Form and scoring" questions on the public form,
// all through the same Puck components the editor and /p/[slug] render.
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { VideoPlayer, LeadForm, ImageScope } from '../puck/components.jsx';
import { PageContext, ViewerContext } from '../puck/context.js';
import { slotFields, SLOT_DEFAULTS } from '../puck/slotFields.js';
import { transcriptField } from '../puck/transcriptField.jsx';
import { puckConfig } from '../puck/config.jsx';
import { qualificationQuestions, publicQualification, withQualification, validateAnswers, QUALIFICATION_PRESETS } from '../enhance/formRules.js';
import { sanitizeConfig } from '../templates.js';
import { tokenAnswers } from '../leadPipeline.js';

const VTT = 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nWelcome to the tour\n\n00:00:02.500 --> 00:00:05.000\nHere is the <b>kitchen</b>\n\n00:00:06.000 --> 00:00:08.000\nAnd the garden';
const page = { id: 'pg', title: 'T', video_url: 'https://cdn.test/a.webm', poster_url: 'https://img.test/p.svg', duration: null };
const wrap = (node, extra = {}) => <PageContext.Provider value={{ page, tokens: {}, handlers: {}, preview: false, ...extra }}>{node}</PageContext.Provider>;
const withViewer = (viewer, node) => <ViewerContext.Provider value={viewer}>{node}</ViewerContext.Provider>;
const mount = async (node) => { const root = document.createElement('div'); document.body.appendChild(root); const r = createRoot(root); await act(async () => { r.render(node); }); return { root, unmount: () => act(() => r.unmount()) }; };
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('VP-062 transcript on the Puck video player', () => {
  it('the editor has the fields, and defaults keep it off for older pages', () => {
    const f = slotFields();
    expect(f.viewerTranscript.type).toBe('custom'); expect(f.viewerTranscriptShow.options.map((o) => o.value)).toEqual(['yes', 'no']); expect(f.viewerQualities.type).toBe('textarea');
    expect(SLOT_DEFAULTS.viewerTranscript).toBe(''); expect(puckConfig.components.Hero.fields.viewerTranscript).toBeTruthy();
    const out = renderToString(wrap(<VideoPlayer />));
    expect(out).not.toContain('pk-transcript');
  });
  it('pasted WebVTT becomes a list of buttons, tags removed', () => {
    const out = renderToString(wrap(withViewer({ transcript: VTT }, <VideoPlayer />)));
    expect(out).toContain('aria-label="Transcript"'); expect((out.match(/pk-transcript-line/g) || []).length).toBe(3);
    expect(out).toContain('Here is the kitchen'); expect(out).not.toContain('<b>kitchen');
    expect(renderToString(wrap(withViewer({ transcript: VTT, transcriptShow: 'no' }, <VideoPlayer />)))).not.toContain('pk-transcript');
    expect(renderToString(wrap(withViewer({ transcript: 'not vtt at all' }, <VideoPlayer />)))).not.toContain('pk-transcript');
  });
  it('a click seeks the video, timeupdate highlights the spoken line, keys move between lines', async () => {
    const m = await mount(wrap(withViewer({ transcript: VTT }, <VideoPlayer />)));
    const video = m.root.querySelector('video'); const lines = () => [...m.root.querySelectorAll('.pk-transcript-line')];
    video.play = vi.fn(() => Promise.resolve());
    await act(async () => { lines()[2].click(); });
    expect(video.currentTime).toBe(6); expect(video.play).toHaveBeenCalled();
    await act(async () => { video.dispatchEvent(new Event('play')); });
    await act(async () => { video.currentTime = 2.7; video.dispatchEvent(new Event('timeupdate')); });
    expect(lines().map((l) => l.getAttribute('aria-current'))).toEqual([null, 'true', null]);
    expect(lines().map((l) => l.tabIndex)).toEqual([-1, 0, -1]);   // one tab stop: the line being spoken
    await act(async () => { lines()[1].focus(); lines()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    expect(document.activeElement).toBe(lines()[2]);
    m.unmount();
  });
  it('uses the subtitles file when asked and nothing is pasted', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob([VTT]) })));
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x'); globalThis.URL.revokeObjectURL = vi.fn();
    const m = await mount(wrap(withViewer({ subtitles: 'https://cdn.test/s.vtt', transcriptShow: 'yes' }, <VideoPlayer />)));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(m.root.querySelectorAll('.pk-transcript-line').length).toBe(3);
    m.unmount();
    const off = await mount(wrap(withViewer({ subtitles: 'https://cdn.test/s.vtt' }, <VideoPlayer />)));   // an older page: subtitles only, no transcript
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(off.root.querySelector('.pk-transcript')).toBeNull(); off.unmount();
  });
  it('the upload field reads a .vtt file into the field and reports the lines found', async () => {
    const f = transcriptField('Transcript'); const seen = []; let value = '';
    const root = document.createElement('div'); document.body.appendChild(root); const r = createRoot(root);
    const draw = () => act(() => { r.render(React.createElement(f.render, { value, onChange: (v) => { seen.push(v); value = v; }, name: 'viewerTranscript' })); });
    draw();
    const input = root.querySelector('input[type=file]');
    const file = new File([VTT], 'talk.vtt', { type: 'text/vtt' }); file.text = async () => VTT;
    await act(async () => { Object.defineProperty(input, 'files', { value: [file], configurable: true }); input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(seen.at(-1)).toBe(VTT); draw();
    expect(root.textContent).toContain('3 transcript lines found');
    act(() => r.unmount());
  });
  it('the transcript text survives saving (sanitizeConfig keeps it on the component)', () => {
    const cfg = sanitizeConfig({ template: 'clean', puck: { content: [{ type: 'Hero', props: { id: 'h', headline: 'x', viewerTranscript: VTT, viewerTranscriptShow: 'yes' } }], root: { props: {} }, zones: {} } });
    expect(cfg.puck.content[0].props.viewerTranscript).toBe(VTT);
  });
});

describe('VP-127 lazy video loading and quality choices', () => {
  const players = () => renderToString(wrap(<ImageScope><VideoPlayer slotVideo="https://cdn.test/one.webm" /><VideoPlayer slotVideo="https://cdn.test/two.webm" /></ImageScope>));
  it('the first player loads its metadata, later ones fetch nothing until they are near', () => {
    expect([...players().matchAll(/preload="(\w+)"/g)].map((m) => m[1])).toEqual(['metadata', 'none']);
  });
  it('an IntersectionObserver reports near: preload switches to metadata; without one it loads at once', async () => {
    let cb; const observe = vi.fn(); const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(f) { cb = f; } observe(...a) { observe(...a); } disconnect() { disconnect(); } });
    const m = await mount(wrap(<ImageScope><VideoPlayer slotVideo="https://cdn.test/one.webm" /><VideoPlayer slotVideo="https://cdn.test/two.webm" /></ImageScope>));
    const vids = () => [...m.root.querySelectorAll('video')];
    expect(vids().map((v) => v.getAttribute('preload'))).toEqual(['metadata', 'none']);
    expect(observe).toHaveBeenCalledTimes(2);
    await act(async () => { cb([{ isIntersecting: true }]); });   // the callback of the second observer was stored last
    expect(vids().map((v) => v.getAttribute('preload'))).toEqual(['metadata', 'metadata']);
    m.unmount(); vi.unstubAllGlobals();
    const plain = await mount(wrap(<ImageScope><VideoPlayer slotVideo="https://cdn.test/one.webm" /><VideoPlayer slotVideo="https://cdn.test/two.webm" /></ImageScope>));
    expect([...plain.root.querySelectorAll('video')].map((v) => v.getAttribute('preload'))).toEqual(['metadata', 'metadata']);
    plain.unmount();
  });
  it('playing a far video also starts loading it, and the poster stays', async () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    const m = await mount(wrap(<ImageScope><VideoPlayer slotVideo="https://cdn.test/one.webm" /><VideoPlayer slotVideo="https://cdn.test/two.webm" /></ImageScope>));
    const second = m.root.querySelectorAll('video')[1]; second.play = vi.fn(() => Promise.resolve());
    expect(second.getAttribute('poster')).toBe('https://img.test/p.svg');
    await act(async () => { m.root.querySelectorAll('.pk-video-play')[1].click(); });
    expect(second.getAttribute('preload')).toBe('metadata'); expect(second.play).toHaveBeenCalled();
    m.unmount();
  });
  it('quality choices: a menu appears only with extra renditions and switching keeps the position', async () => {
    const viewer = { qualities: '720p | https://cdn.test/a-720.webm\nbad line\n1080p | http://insecure.test/x.webm\n1080p | https://cdn.test/a-1080.webm' };
    expect(renderToString(wrap(withViewer({}, <VideoPlayer />)))).not.toContain('pk-vctl-quality');
    const m = await mount(wrap(withViewer(viewer, <VideoPlayer />)));
    const select = m.root.querySelector('.pk-vctl-quality select');
    expect([...select.options].map((o) => o.textContent)).toEqual(['Original', '720p', '1080p']);
    const video = m.root.querySelector('video'); video.play = vi.fn(() => Promise.resolve());
    Object.defineProperty(video, 'paused', { value: false, configurable: true }); video.currentTime = 4;
    await act(async () => { select.value = '1'; select.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(video.getAttribute('src')).toBe('https://cdn.test/a-720.webm');
    await act(async () => { video.currentTime = 0; video.dispatchEvent(new Event('loadedmetadata')); });
    expect(video.currentTime).toBe(4); expect(video.play).toHaveBeenCalled();
    m.unmount();
  });
});

describe('"Form and scoring" questions on the public form', () => {
  const qual = { fields: [{ key: 'budget', label: 'Budget', type: 'select', required: true, options: [{ label: 'Under $1,000', value: 'under-1k' }, { label: 'Over $20,000', value: 'over-20k' }] }, { key: 'notes2', label: 'Anything else?', type: 'textarea' }], presets: ['timeframe', 'budget'], rules: [{ id: 'r1', key: 'budget', op: 'equals', value: 'over-20k', points: 40 }] };
  const form = (extraPage = {}, props = {}) => renderToString(wrap(<LeadForm title="T" submitLabel="Send" {...props} />, { page: { ...page, ...extraPage } }));
  it('questions and presets are listed once, in order, without scoring rules', () => {
    expect(qualificationQuestions(qual).map((f) => f.key)).toEqual(['budget', 'notes2', 'timeframe']);
    const pub = publicQualification(qual); expect(Object.keys(pub)).toEqual(['fields']); expect(JSON.stringify(pub)).not.toMatch(/points|rules/);
    expect(publicQualification({ rules: qual.rules })).toBeNull(); expect(publicQualification(undefined)).toBeNull();
    expect(withQualification([{ key: 'budget', label: 'My budget', type: 'text' }], qual).map((f) => f.key)).toEqual(['budget', 'notes2', 'timeframe']);
    const own = [{ key: 'name', label: 'Name', type: 'text' }]; expect(withQualification(own, undefined)).toBe(own);
  });
  it('the form asks them after its own boxes, labelled, and only on the first step the owner chose', () => {
    const out = form({ qualification: publicQualification(qual) });
    expect(out).toContain('name="budget"'); expect(out).toContain('Under $1,000'); expect(out).toContain('value="under-1k"');
    expect(out).toContain('name="name"'); expect(out.indexOf('name="name"')).toBeLessThan(out.indexOf('name="budget"'));
    expect(out).toContain('aria-required="true"');
  });
  it('the editor preview reads the saved config of the page, the same way', () => {
    expect(form({ config: { qualification: qual } })).toContain('name="budget"');
  });
  it('a form that already asks the same key keeps its own box', () => {
    const out = form({ qualification: publicQualification(qual) }, { fields: [{ key: 'budget', label: 'Your budget', type: 'text' }, { key: 'email', label: 'Email', type: 'email' }] });
    expect(out.match(/name="budget"/g)).toHaveLength(1); expect(out).toContain('Your budget');
  });
  it('answers are constraint-checked and stored under the label tokens scoring reads', () => {
    const fields = withQualification([{ key: 'email', label: 'Email', type: 'email', required: true }], qual).map((f) => ({ ...f, options: f.options }));
    const bad = validateAnswers(fields.map((f) => ({ ...f, step: 1 })), { email: 'a@b.co', budget: 'free money' });
    expect(bad.ok).toBe(false); expect(bad.errors.budget).toMatch(/one of the options/);
    const good = validateAnswers(fields.map((f) => ({ ...f, step: 1 })), { email: 'a@b.co', budget: 'over-20k' });
    expect(good.ok).toBe(true); expect(tokenAnswers(fields, good.clean)).toMatchObject({ BUDGET: 'over-20k', EMAIL: 'a@b.co' });
    // the lead route drops keys with other characters, so "When do you want to start?" is stored without its question mark
    const tf = tokenAnswers([{ key: 'timeframe', label: 'When do you want to start?' }], { timeframe: 'asap' });
    expect(tf).toEqual({ 'WHEN DO YOU WANT TO START': 'asap' });
    Object.keys(tf).forEach((k) => expect(k).toMatch(/^[A-Za-z0-9 _.-]{1,64}$/));
  });
  it('typing, validation and sending in the browser store the answer', async () => {
    const sent = [];
    const m = await mount(wrap(<LeadForm title="T" submitLabel="Send" />, { page: { ...page, qualification: publicQualification(qual) }, handlers: { onLead: async (a, meta) => { sent.push({ a, meta }); return {}; } } }));
    const set = async (el, v) => { await act(async () => { const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); };
    await set(m.root.querySelector('[name=name]'), 'Ann'); await set(m.root.querySelector('[name=email]'), 'ann@example.com');
    await act(async () => { m.root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(sent).toHaveLength(0); expect(m.root.textContent).toContain('Budget is required');   // required question is enforced
    await set(m.root.querySelector('[name=budget]'), 'over-20k');
    await act(async () => { m.root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(sent).toHaveLength(1); expect(sent[0].a).toMatchObject({ NAME: 'Ann', EMAIL: 'ann@example.com', BUDGET: 'over-20k' });
    m.unmount();
  });
  it('the personalizer form is left alone, and a page without questions is untouched', () => {
    const o = { kind: 'personalizer' };
    expect(form({ qualification: publicQualification(qual) }, { options: o })).not.toContain('name="budget"');
    expect(form({})).toBe(form({ qualification: null })); expect(form({})).not.toContain('<select');
  });
  it('the preset list the panel offers is what the form can ask', () => {
    Object.keys(QUALIFICATION_PRESETS).forEach((k) => expect(qualificationQuestions({ presets: [k] }).map((f) => f.key)).toEqual([k]));
  });
});
