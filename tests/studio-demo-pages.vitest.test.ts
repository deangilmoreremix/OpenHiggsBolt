import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getAllDemos, getDemoGroups, getDemoPage } from '../src/studioGuides/loadDemoPages.js';
import { getAllGuides, getGuideGroups } from '../src/studioGuides/loadGuides.js';
import { demoHead, paragraphs } from '../src/studioGuides/demoPages.js';
import { renderDemoHtml, renderDemosHubHtml } from '../src/studioGuides/renderDemo.js';

const demos = getAllDemos();
const guideCount = getAllGuides().length;

describe('studio demo pages (/demos)', () => {
  it('shows the studio deep dive on its demo page when one exists, using the landing page files', () => {
    const withDive = demos.map((d) => getDemoPage(d.id)).filter((p) => p && p.deepDive);
    expect(withDive.length).toBeGreaterThanOrEqual(20);
    for (const page of withDive) {
      const v = page.deepDive;
      expect(fs.existsSync(path.join(process.cwd(), 'public', v.videoSrc)), v.id).toBe(true);
      const html = renderDemoHtml(page, guideCount, getGuideGroups());
      expect(html, v.id).toContain('id="deep-dive"');
      expect(html, v.id).toContain(v.videoSrc);
      expect(JSON.stringify(demoHead(page, 'https://go.smartvid.app').jsonLd), v.id).toContain('deep dive');
    }
    const caption = getDemoPage('caption-studio');
    expect(caption.deepDive && caption.deepDive.id).toBe('caption');
    const downloader = getDemoPage('smartdownloader');
    expect(downloader.deepDive && downloader.deepDive.id).toBe('media');
  });

  it('has a page for every studio demo, with the demo video and its recording on disk', () => {
    expect(demos.length).toBeGreaterThan(20);
    for (const d of demos) {
      const page = getDemoPage(d.id);
      expect(page, d.id).toBeTruthy();
      for (const f of [d.videoSrc, d.posterSrc]) expect(fs.existsSync(path.join(process.cwd(), 'public', f)), `${d.id}: ${f}`).toBe(true);
      const html = renderDemoHtml(page, guideCount, getGuideGroups());
      expect(html, d.id).toContain(d.videoSrc);
      expect(html, d.id).toContain('id="steps"');
      expect(html, d.id).toContain('id="more"');
    }
  });

  it('adds the guide write-up (overview, tips, questions) wherever the studio has a guide', () => {
    const withGuide = demos.map((d) => getDemoPage(d.id)).filter((p) => p && p.guide);
    expect(withGuide.length).toBeGreaterThanOrEqual(demos.length - 3);
    for (const page of withGuide) {
      const id = page.demo.id;
      expect(page.overview.length, id).toBeGreaterThan(0);
      expect(page.faqs.length, id).toBeGreaterThan(0);
      expect(page.tips.length, id).toBeGreaterThan(0);
      expect(page.guideHref, id).toMatch(/^\/studios\/.+\/$/);
    }
  });

  it('explains every feature of the studio on its demo page', () => {
    const pages = demos.map((d) => getDemoPage(d.id)).filter((p) => p && p.guide && p.guide.features.length);
    expect(pages.length).toBeGreaterThanOrEqual(demos.length - 4);
    for (const page of pages) {
      const id = page.demo.id;
      expect(page.features.length, id).toBeGreaterThan(0);
      const html = renderDemoHtml(page, getAllGuides().length, getGuideGroups());
      expect(html, id).toContain('id="features"');
      for (const f of page.features) {
        expect(html, `${id}/${f.id}`).toContain(`id="feature-${f.id}"`);
        expect(f.details.split(/\s+/).length, `${id}/${f.id} details`).toBeGreaterThanOrEqual(35);
      }
    }
  });

  it('links to the studio guide and groups the hub by category', () => {
    const groups = getDemoGroups();
    expect(groups.reduce((n, c) => n + c.demos.length, 0)).toBe(demos.length);
    const hub = renderDemosHubHtml(groups, demos.length, guideCount, getGuideGroups());
    for (const d of demos) expect(hub, d.id).toContain(`/demos/${d.id}/`);
  });

  it('describes each page for search engines', () => {
    const h = demoHead(getDemoPage('image')!, 'https://go.smartvid.app');
    expect(h.canonical).toBe('https://go.smartvid.app/demos/image/');
    expect(h.jsonLd.some((j: { '@type': string }) => j['@type'] === 'VideoObject')).toBe(true);
    expect(h.jsonLd.some((j: { '@type': string }) => j['@type'] === 'FAQPage')).toBe(true);
  });

  it('splits long text on blank lines', () => {
    expect(paragraphs('One.\n\nTwo.\n\n\nThree.')).toEqual(['One.', 'Two.', 'Three.']);
  });

  it('the Video Pages demo covers the new features, with honestly labelled stand-in shots', () => {
    const page = getDemoPage('video-pages');
    expect(page).toBeTruthy();
    const names = page.features.map((f) => f.name);
    for (const n of ['Featured item and video', 'Automatic branding', 'Bulk personalized pages', 'After-submit rules', 'Booking and purchase clicks', 'Share card and QR download', 'Save conflict handling']) expect(names).toContain(n);
    expect(page.workflows.map((w) => w.title)).toContain('Website to a page you approved');
    expect(page.faqs.length).toBe(5);
    const shots = page.features.filter((f) => f.screenshot && /standin/.test(f.screenshot));
    expect(shots.length).toBeGreaterThanOrEqual(4);
    for (const f of shots) {
      expect(f.caption, f.name).toMatch(/stand-in/i);
      expect(fs.existsSync(path.join(process.cwd(), 'public', f.screenshot)), f.name).toBe(true);
      expect(fs.statSync(path.join(process.cwd(), 'public', f.screenshot)).size).toBeLessThan(300 * 1024);
    }
    const html = renderDemoHtml(page, guideCount, getGuideGroups());
    expect(html).toContain('Bulk personalized pages');
  });
});

describe('SmartAgentSDR feature videos', () => {
  it('appear only on the agentsdr demo page, with every file on disk', () => {
    const page = getDemoPage('agentsdr');
    expect(page.featureVideos.length).toBe(43);
    const html = renderDemoHtml(page, guideCount, getGuideGroups());
    expect(html).toContain('id="feature-videos"');
    for (const v of page.featureVideos) {
      expect(html).toContain(v.videoSrc);
      for (const f of [v.videoSrc, v.posterSrc]) expect(fs.existsSync(path.join(process.cwd(), 'public', f)), f).toBe(true);
    }
    for (const d of demos.filter((x) => x.id !== 'agentsdr')) expect(getDemoPage(d.id).featureVideos, d.id).toEqual([]);
  });
});
