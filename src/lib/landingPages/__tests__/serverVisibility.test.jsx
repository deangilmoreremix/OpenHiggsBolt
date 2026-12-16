// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { renderToString } from 'react-dom/server';
import { Render } from '@puckeditor/core';
import { filterHiddenSections } from '../puck/visibilityRules.js';
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';

const tb = (id, text, showWhen, extra = {}) => ({ type: 'TextBlock', props: { id, text, showWhen, ...extra } });
const NOW = Date.parse('2026-12-09T12:00:00Z');
const data = {
  root: { props: {} },
  content: [
    tb('all', 'ALWAYS-MARK'),
    tb('personal', 'PERSONAL-ONLY-MARK', { personal: 'yes' }),
    tb('brightline', 'BRIGHTLINE-SECRET', { key: 'company', op: 'equals', value: 'Brightline' }),
    tb('city', 'CITY-MARK', { key: 'city', op: 'in', value: 'Austin, Dallas' }),
    tb('ended', 'ENDED-MARK', { before: '2026-01-01' }),
    tb('future', 'FUTURE-MARK', { after: '2027-01-01' }),
    tb('open', 'OPEN-WINDOW-MARK', { after: '2026-01-01', before: '2027-01-01' }),
    tb('desktop', 'ONLY-DESKTOP-MARK', { mobile: false, tablet: false }),
    { type: 'Grid', props: { id: 'grid', items: [tb('nested', 'NESTED-BRIGHTLINE-SECRET', { key: 'company', op: 'equals', value: 'Brightline' }), tb('nestedOk', 'NESTED-OK')] } },
  ],
};
const json = (view) => JSON.stringify(filterHiddenSections(data, { now: NOW, ...view }));

describe('server-side section filtering (privacy)', () => {
  it('an anonymous visitor gets none of the personal, company, city or ended/future content', () => {
    const s = json({ tokens: {}, personalLink: false });
    for (const m of ['PERSONAL-ONLY-MARK', 'BRIGHTLINE-SECRET', 'CITY-MARK', 'ENDED-MARK', 'FUTURE-MARK', 'NESTED-BRIGHTLINE-SECRET']) expect(s).not.toContain(m);
    for (const m of ['ALWAYS-MARK', 'OPEN-WINDOW-MARK', 'NESTED-OK']) expect(s).toContain(m);
  });
  it('device-only rules stay in the data (CSS hides them, nothing private)', () => {
    expect(json({ tokens: {}, personalLink: false })).toContain('ONLY-DESKTOP-MARK');
  });
  it('another company\'s link does not get the Brightline sections; Brightline\'s does, even nested', () => {
    const joe = json({ tokens: { company: "Joe's Pizza", city: 'Dallas' }, personalLink: true });
    expect(joe).not.toContain('BRIGHTLINE-SECRET'); expect(joe).not.toContain('NESTED-BRIGHTLINE-SECRET'); expect(joe).not.toContain('ENDED-MARK');
    expect(joe).toContain('PERSONAL-ONLY-MARK'); expect(joe).toContain('CITY-MARK');
    const maya = json({ tokens: { company: 'Brightline', city: 'Austin' }, personalLink: true });
    expect(maya).toContain('BRIGHTLINE-SECRET'); expect(maya).toContain('NESTED-BRIGHTLINE-SECRET');
  });
  it('the date window follows the clock passed in, so it is decided per request', () => {
    expect(json({ tokens: {}, personalLink: false, now: Date.parse('2027-06-01') })).toContain('FUTURE-MARK');
    expect(json({ tokens: {}, personalLink: false, now: Date.parse('2027-06-01') })).not.toContain('OPEN-WINDOW-MARK');
  });
  it('does not change the input and keeps visible content identical', () => {
    const before = JSON.stringify(data);
    const out = filterHiddenSections(data, { tokens: { company: 'Brightline' }, personalLink: true, now: NOW });
    expect(JSON.stringify(data)).toBe(before);
    expect(out.content.find((c) => c.props.id === 'all')).toEqual(data.content[0]);
  });
  it('the rendered HTML of the filtered data has the same visible text as the client would show, and no hidden text', () => {
    const view = { tokens: {}, personalLink: false, now: NOW };
    const render = (d) => renderToString(<PageContext.Provider value={{ page: { id: 'p1', video_url: '', title: 't' }, tokens: view.tokens, personalLink: false, now: NOW, handlers: {}, preview: false }}><Render config={puckConfig} data={d} /></PageContext.Provider>);
    const full = render(data); const filtered = render(filterHiddenSections(data, view));
    expect(filtered).toBe(full);   // the client already hid them: filtering changes nothing a visitor sees
    for (const m of ['PERSONAL-ONLY-MARK', 'BRIGHTLINE-SECRET', 'ENDED-MARK']) expect(filtered).not.toContain(m);
    expect(filtered).toContain('ALWAYS-MARK');
  });
});
