import { describe, expect, it } from 'vitest';
import { assignPictures } from '../lib/assignPictures';
import { buildCatalogue, peoplePictureUrls } from '../lib/pictureCatalogue';
import { buildDesignSpec, PEOPLE_RULE } from '../lib/designSpec';
import type { DirectorPlan } from '../lib/directorPlan';
import type { SiteCapture } from '../lib/directorClient';

const info = (over: Partial<NonNullable<SiteCapture['cropInfo']>[number]>) => ({ route: 'home', cut: 'card' as const, width: 600, height: 400, text: 'Managed IT support for your whole office, every day.', imageShare: 0.2, portraits: 0, map: false, ...over });
const capture = {
  url: 'https://acme.io/',
  title: 'Acme',
  page: { url: 'https://img/page.png', width: 1920, height: 3000 },
  crops: ['https://img/card1.png', 'https://img/face.png', 'https://img/quote.png', 'https://img/card2.png'],
  cropInfo: [info({}), info({ portraits: 1, text: 'Jane Smith' }), info({ text: '"They saved our business." — a happy customer, five stars' }), info({ text: 'Cloud backup that restores in minutes for every team.' })],
  assets: [
    { url: 'https://img/team.png', category: 'team', alt: 'Our team' },
    { url: 'https://img/ivan.png', category: 'photo', alt: 'Ivan-headshot' },
    { url: 'https://img/desk.png', category: 'photo', alt: 'Help Desk Support' },
  ],
  images: ['https://img/server.png'],
  brand: { background: null, text: null, accent: null, fontFamily: null },
  content: { headline: 'IT that works', headings: ['Support', 'Backup'] },
  transient: false,
} as unknown as SiteCapture;
const PEOPLE = ['https://img/face.png', 'https://img/quote.png', 'https://img/team.png', 'https://img/ivan.png'];
const shot = (recipeId: string) => ({ kind: 'shot' as const, recipeId, durationSec: 4, headline: 'Line', caption: '', transition: 'cut' as const });
const plan: DirectorPlan = { title: 'Acme', summary: '', palette: { background: '#000', text: '#fff', accent: '#f00' }, scenes: [shot('brand/url-scan'), shot('brand/people-gallery'), shot('brand/feature-zoom'), shot('brand/hub')] };

describe('people and testimonials (upstream 0.3, D1/D2)', () => {
  it('finds the pictures of people and testimonials: portraits, quotes, team assets, labelled headshots, not a "Help Desk" photo', () => {
    expect([...peoplePictureUrls(capture)].sort()).toEqual([...PEOPLE].sort());
  });

  it('leaves every one of them out of every scene when the person did not confirm them', () => {
    const shown = assignPictures(plan, buildCatalogue(capture), { people: 'hide' }).flatMap((s) => [...s.crops, ...s.screens]);
    for (const url of PEOPLE) expect(shown).not.toContain(url);
    expect(shown).toContain('https://img/desk.png');
  });

  it('shows them in the people scene once the person said yes', () => {
    const gallery = assignPictures(plan, buildCatalogue(capture), { people: 'show' })[1].crops;
    expect(gallery.some((u) => PEOPLE.includes(u))).toBe(true);
  });

  it('records the answer with the data rules, only for a site that has such pictures', () => {
    expect(buildDesignSpec(plan, capture, '', 'show').dataRules).toContain(PEOPLE_RULE.show);
    expect(buildDesignSpec(plan, capture, '', 'hide').dataRules).toContain(PEOPLE_RULE.hide);
    expect(buildDesignSpec(plan, capture, '').dataRules.some((r) => /People and testimonials/.test(r))).toBe(false);
  });
});

describe('pictures labelled only with a person\'s name (connections.com, 11 Dec production run)', () => {
  // The capture filed the customers' headshots as "completed_work" or "photo" with just a first name as the label.
  const named = (alt: string, category = 'completed_work') => ({ url: `https://img/${alt}.png`, category, alt });
  const people = [named('darren'), named('rob', 'photo'), named('bob-reynold', 'photo'), named('David-q', 'photo'), named('Elijah', 'photo'), named('Julio', 'service'), named('christian', 'photo')];
  const things = [named('identify', 'photo'), named('business-profit', 'photo'), named('downtime-monster', 'photo'), named('Help Desk Support', 'photo'), named('16_The Connections-Way_Step 1', 'photo'), named('microsoft-365-item', 'product'), named('wwd-video-thumb', 'service')];
  const site = { ...capture, crops: [], cropInfo: [], assets: [...people, ...things] } as unknown as SiteCapture;

  it('treats them as people, and keeps labels that describe a thing', () => {
    expect([...peoplePictureUrls(site)].sort()).toEqual(people.map((p) => p.url).sort());
  });

  it('leaves them out of every scene when the person did not confirm them', () => {
    const shown = assignPictures(plan, buildCatalogue(site), { people: 'hide' }).flatMap((s) => [...s.crops, ...s.screens]);
    for (const p of people) expect(shown).not.toContain(p.url);
    expect(shown.some((u) => things.some((t) => t.url === u))).toBe(true);
  });
});

describe('testimonial cards written without quote marks (connections.com, 11 Dec production run)', () => {
  // The two cards the capture cut from the home page; the client's name and title sit below the cut-off text.
  const quotes = [
    'True Peace Of Mind With Responsive, Reliable IT Support · Since working with Connections, we have true peace of mind. Knowing they’re monitoring everything behind the scenes lets us stay focused on de',
    'Responsive IT That Frees You To Work And Hire From Anywhere · Since partnering with Connections for Business, we’ve been able to work securely and effectively from anywhere with a decent internet conn',
  ];
  const services = [
    'Help Desk Support · Live & Local 24/7 Help Desk. Our support specialists answer every request within 15 minutes.',
    'Save HALF in One Year · Reactive support tickets are cut in half within the first year',
    'HOME · WHAT WE DO · HOW WE DO IT · RESOURCES · CONTACT · FREE RISK ASSESSMENT · Finally, a Cure for Your IT Headaches',
  ];
  const site = {
    ...capture,
    assets: [],
    crops: [...quotes, ...services].map((_, i) => `https://img/crop-${i}.png`),
    cropInfo: [...quotes, ...services].map((text) => info({ text, imageShare: 0 })),
  } as unknown as SiteCapture;

  it('counts a customer speaking about the company as a testimonial, not service cards', () => {
    expect([...peoplePictureUrls(site)].sort()).toEqual(['https://img/crop-0.png', 'https://img/crop-1.png']);
  });
});
