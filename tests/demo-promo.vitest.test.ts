import { describe, it, expect } from 'vitest';
import { getAllDemos, getDemoPage } from '../src/studioGuides/loadDemoPages.js';
import { renderDemoHtml } from '../src/studioGuides/renderDemo.js';

describe('studio demo pages', () => {
  it('all render, and only SmartAgentSDR shows the product video', () => {
    for (const { id } of getAllDemos()) {
      const html = renderDemoHtml(getDemoPage(id), 1);
      expect(html.includes('/demos/agentsdr-promo.mp4'), id).toBe(id === 'agentsdr');
    }
  });
});
