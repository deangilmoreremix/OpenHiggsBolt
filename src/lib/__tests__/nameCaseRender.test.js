// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { renderLandingPage } from '@vo/lib/landingPages/render.js';
import { TEMPLATES } from '@vo/lib/landingPages/templates.js';

const introId = (Array.isArray(TEMPLATES) ? TEMPLATES : Object.values(TEMPLATES)).find((t) => t.intro)?.id;

describe('co-brand label on a personal intro page', () => {
  const page = (company) => ({ id: 'p1', title: 'Hi', video_url: 'https://example.com/v.mp4', duration: 30, config: { template: introId, brand: { name: 'Sender Co' } } , company });
  const labels = (company) => {
    const r = renderLandingPage({ page: page(company), tokens: { firstname: 'dana', company }, doc: document }); const root = r.root || r.el || r.element;
    return [...root.querySelectorAll('.vp-cobrand .vp-brand-name')].map((n) => n.textContent);
  };
  it('shows a lower-case business in the same case as the page text', () => {
    expect(introId).toBeTruthy();
    expect(labels('acme dental')).toContain('Acme Dental');
  });
  it('leaves an ALL-CAPS business and a mixed-case one alone', () => {
    expect(labels('RIVER CAFE LLC')).toContain('RIVER CAFE LLC');
    expect(labels('iPhone Repair Co')).toContain('iPhone Repair Co');
  });
});
