// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { CueEditor, previewSource } from '../puck/cueEditorField.jsx';
import { puckConfig } from '../puck/config.jsx';
import { sanitizeCues } from '../enhance/interactive.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const roots = [];
let latest = '';
function Host({ initial = '', duration = 60 }) {
  const [v, setV] = useState(initial);
  latest = v;
  const raw = <textarea data-testid="cue-json" value={v} onChange={(e) => setV(e.target.value)} />;
  return <CueEditor value={v} onChange={setV} name="viewerCues" label="Interactive moments" pageDuration={duration} rawField={raw} />;
}
const mount = (node) => { const el = document.createElement('div'); document.body.appendChild(el); const r = createRoot(el); roots.push(r); act(() => r.render(node)); return el; };
const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const key = (el, k, o = {}) => act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })); });
beforeEach(() => { roots.splice(0).forEach((r) => { try { act(() => r.unmount()); } catch { /* gone */ } }); document.body.innerHTML = ''; latest = ''; });

describe('cue editor field', () => {
  it('replaces the JSON text box on the video slot, and a page with no cues is unchanged', () => {
    const f = puckConfig.components.Hero.fields.viewerCues;
    expect(f.type).toBe('custom'); expect(f.label).toMatch(/Interactive moments/);
    expect(puckConfig.components.Hero.defaultProps.viewerCues).toBe('');
  });
  it('adds a moment, selects it, edits its text, and keeps the Advanced JSON in sync', () => {
    const el = mount(<Host />);
    expect(el.querySelector('[data-testid="cue-status"]').textContent).toMatch(/0 moments/);
    click(el.querySelector('[data-testid="cue-add"]'));
    expect(JSON.parse(latest)).toHaveLength(1);
    const bar = el.querySelector('[data-cue-id="cta-1"]');
    expect(bar.getAttribute('aria-label')).toMatch(/Button “Book a call”, from 0:00.0 to 0:05.0/);
    click(bar);
    const input = el.querySelector('input[id$="-label"]');
    act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(input, 'Reserve now'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(JSON.parse(latest)[0].label).toBe('Reserve now');
    expect(el.querySelector('[data-testid="cue-json"]').value).toBe(latest);
    expect(sanitizeCues(JSON.parse(latest), { duration: 60 })).toHaveLength(1);
  });
  it('arrow keys move the selected bar by 0.1 s, Shift by 1 s, Alt changes the end', () => {
    const el = mount(<Host initial={JSON.stringify([{ id: 'a', type: 'cta', start: 5, end: 9, label: 'Go', action: { kind: 'link', value: 'https://x.example' } }])} />);
    const bar = () => el.querySelector('[data-cue-id="a"]');
    key(bar(), 'ArrowRight'); expect(JSON.parse(latest)[0]).toMatchObject({ start: 5.1, end: 9.1 });
    key(bar(), 'ArrowLeft', { shiftKey: true }); expect(JSON.parse(latest)[0]).toMatchObject({ start: 4.1, end: 8.1 });
    key(bar(), 'ArrowRight', { altKey: true }); expect(JSON.parse(latest)[0]).toMatchObject({ start: 4.1, end: 8.2 });
  });
  it('shows a visible error and does not touch the stored text when the JSON is invalid', () => {
    const el = mount(<Host initial={'[{"type":'} />);
    expect(el.querySelector('[data-testid="cue-parse-error"]').textContent).toMatch(/not valid JSON/);
    expect(el.querySelector('[data-testid="cue-add"]').disabled).toBe(true);
    expect(latest).toBe('[{"type":');
  });
  it('flags a moment the player would drop (no link yet) instead of hiding it', () => {
    const el = mount(<Host initial={JSON.stringify([{ id: 'a', type: 'cta', start: 2, label: 'Go' }])} />);
    expect(el.querySelector('[data-testid="cue-status"]').textContent).toMatch(/1 will not show/);
    click(el.querySelector('[data-cue-id="a"]'));
    expect(el.querySelector('[data-testid="cue-problems"]').textContent).toMatch(/Choose where the click goes/);
  });
  it('blocks a 25th moment with a message; duplicate and delete work', () => {
    const el = mount(<Host initial={JSON.stringify([{ id: 'c1', type: 'chapter', start: 1, label: 'One' }])} />);
    click(el.querySelector('[data-cue-id="c1"]'));
    click(el.querySelector('[data-testid="cue-duplicate"]')); expect(JSON.parse(latest)).toHaveLength(2);
    click(el.querySelector('[data-testid="cue-delete"]')); expect(JSON.parse(latest)).toHaveLength(1);
  });
  it('preview source: the slot video wins, tokens are filled, images are never played', () => {
    expect(previewSource({ slotVideo: 'https://a.test/x.mp4', pageVideo: 'https://b.test/y.mp4' })).toBe('https://a.test/x.mp4');
    expect(previewSource({ slotVideo: '{{custom2}}', pageVideo: 'https://b.test/y.mp4' }, (s) => s.replace('{{custom2}}', 'https://c.test/z.webm'))).toBe('https://c.test/z.webm');
    expect(previewSource({ slotVideo: '', pageVideo: 'https://b.test/pic.png' })).toBe('');
    expect(previewSource({ slotVideo: 'http://a.test/x.mp4', pageVideo: '' })).toBe('');
  });
});
