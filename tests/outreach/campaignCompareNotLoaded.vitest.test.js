// @vitest-environment jsdom
// VO-10 gap 1: a campaign whose stats are not loaded must read "not measured" in the comparison, never zeros.
// SYNTHETIC data; nothing calls a service.
import { describe, it, expect } from 'vitest';
import { createEngagementReport } from '../../apps/video-outreach/src/components/outreach/EngagementReport.js';
import { compareCampaigns } from '../../apps/video-outreach/src/lib/outreach/engagementReport.js';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const button = (label) => { const b = el('button', '', label); b.type = 'button'; return b; };
const card = (title, sub) => { const c = el('section'); c.append(el('h2', '', title), el('p', '', sub || '')); return c; };
const loaded = { opened: 4, watched: 2, finished: 1, clicks: 1, leads: 0, avgProgress: 50 };

describe('compareCampaigns with an unloaded campaign', () => {
  it('keeps it as a not-measured row (nulls), and a loaded zero stays 0', () => {
    const cmp = compareCampaigns([{ id: 'a', name: 'A', contacts: 5 }, { id: 'b', name: 'B', contacts: 5, summary: { opened: 0, watched: 0, finished: 0, clicks: 0, leads: 0 } }]);
    expect(cmp.rows).toHaveLength(2);
    const a = cmp.rows.find((r) => r.id === 'a'); const b = cmp.rows.find((r) => r.id === 'b');
    expect(a.measured).toBe(false);
    expect([a.opened, a.watched, a.finished, a.clicks, a.leads, a.watchedRate, a.openRate]).toEqual([null, null, null, null, null, null, null]);
    expect(b.measured).toBe(true); expect(b.opened).toBe(0); expect(b.clicks).toBe(0);
  });
  it('never names an unloaded campaign the leader', () => {
    const cmp = compareCampaigns([{ id: 'a', contacts: 50 }, { id: 'b', contacts: 50, summary: { ...loaded, opened: 20, watched: 10 } }, { id: 'c', contacts: 50, summary: { ...loaded, opened: 20, watched: 5 } }]);
    expect(cmp.leader).toBe('b');
  });
});

describe('comparison table (real component)', () => {
  it('shows "not measured" cells for an unloaded campaign and real numbers for a loaded one', () => {
    const report = createEngagementReport({ ui: { el, button, card }, now: () => new Date('2026-12-16T12:00:00Z'), download: () => {},
      getCampaigns: () => [{ id: 'a', name: 'Unloaded', contacts: 5 }, { id: 'b', name: 'Loaded', contacts: 5, summary: loaded }],
      getPeople: () => ({ links: [], contacts: {} }), load: async () => ({ engagement: [], thumbnails: [] }) });
    document.body.replaceChildren(report.render());
    const rows = [...document.querySelectorAll('[data-report-campaign-table] tbody tr')];
    const cellsOf = (name) => [...rows.find((tr) => tr.textContent.includes(name)).children].map((c) => c.textContent);
    const un = cellsOf('Unloaded');
    expect(un.slice(2, 8)).toEqual(['not measured', 'not measured', 'not measured', 'not measured', 'not measured', 'not measured']);
    expect(un.join('|')).not.toMatch(/\b0\b.*%/);
    const ok = cellsOf('Loaded');
    expect(ok[2]).toBe('4'); expect(ok[3]).toBe('2'); expect(ok[7]).toBe('0');
  });
});
