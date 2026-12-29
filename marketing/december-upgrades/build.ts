// Builds the six December sale upgrade pages into ./dist/upgrades/<slug>/index.html.
// The design is the sale page itself: template.html is a copy of it, and only text, links and media are swapped.
// Frames for the image slots are cut from the videos in SITE_DIR (a local copy of the sale site) with ffmpeg.
// Copy and prices come from the app's data files. Run: npx tsx marketing/december-upgrades/build.ts
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import { fileURLToPath } from 'node:url';
import { UPGRADE_PRODUCTS, formatUpgradePrice } from '../../src/data/upgradePricing';
import { UPGRADE_CONTENT } from '../../src/data/upgradeContent';
import * as WL from '../../src/data/whiteLabel';

type Item = { name: string; text: string };
type Price = { label: string; price: string; period: string; blurb?: string; features?: string[]; href: string; cta: string };
type Page = {
  slug: string; name: string; headline: string; marked: string; sub: string;
  video: { src: string; poster: string };
  intro: string[]; forYou: string[];
  groups: { title: string; blurb?: string; items: Item[] }[];
  steps: Item[]; uses: Item[]; faqs: { q: string; a: string }[]; notes: string[]; prices: Price[];
};

const APP = 'https://go.smartvid.app';
const SLUG: Record<string, string> = { 'smart-warmup': 'smartwarmupai', 'smart-agent-sdr': 'smartagentsdr' };

const upgrades: Page[] = UPGRADE_PRODUCTS.map((p) => {
  const c = UPGRADE_CONTENT[p.id];
  if (!c) throw new Error(`No content for ${p.id}`);
  const [first, ...rest] = p.headline.split(/(?<=[.,])\s+/);
  return {
    slug: SLUG[p.id] ?? p.id, name: p.name, headline: rest.length ? first : '', marked: rest.length ? rest.join(' ') : first, sub: p.sub,
    video: { src: `/deep-dives/${p.deepDiveId}.mp4`, poster: `/deep-dives/${p.deepDiveId}.jpg` },
    intro: c.intro, forYou: c.forYou, groups: c.groups, steps: c.steps, uses: c.useCases, faqs: c.faqs, notes: c.goodToKnow,
    prices: p.options.map((o) => ({
      label: o.label, price: formatUpgradePrice(o.price), period: o.period, blurb: o.blurb, features: o.features,
      href: APP, cta: 'Get it on go.smartvid.app',
    })),
  };
});

const KEEP_FAQ = ['What is included in the $999/year?', 'What costs extra?', 'Do I need to build anything myself?'];

const whiteLabel: Page = {
  slug: 'white-label', name: 'White Label',
  headline: 'Your own AI video business,', marked: 'under your brand.',
  sub: 'Put your logo, name and domain on SmartVideo GO, then sell access or video services to your own customers.',
  video: { src: APP + WL.WHITE_LABEL_FILM.videoSrc, poster: APP + WL.WHITE_LABEL_FILM.posterSrc },
  intro: [`${WL.WHITE_LABEL_NAME} is ${WL.WHITE_LABEL_PRICE_LABEL}. ${WL.WHITE_LABEL_COST_NOTE}`],
  forYou: [],
  groups: [
    { title: 'What is included', items: WL.WHITE_LABEL_INCLUDES.map((i) => ({ name: i.title, text: i.body })) },
    { title: 'Ways to sell it', items: WL.WHITE_LABEL_WAYS.map((i) => ({ name: i.title, text: i.body })) },
  ],
  steps: WL.WHITE_LABEL_MONEY_STEPS.map((s) => ({ name: s.title, text: s.body })),
  uses: [],
  faqs: WL.WHITE_LABEL_FAQ.filter((f) => KEEP_FAQ.includes(f.q)),
  notes: [WL.WHITE_LABEL_COST_NOTE, 'No earnings are promised. Your results depend on your offer, your sales and your delivery.'],
  prices: [{ label: 'Business Edition', price: '$999', period: '/year', href: WL.WHITE_LABEL_BUY_URL, cta: WL.WHITE_LABEL_CTA }],
};

const pages = [...upgrades, whiteLabel];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const template = readFileSync(new URL('./template.html', import.meta.url), 'utf8');
const dist = fileURLToPath(new URL('./dist/upgrades/', import.meta.url));
const SITE = process.env.SITE_DIR ?? '';

/** Five stills from the page's own video, for the image slots of the design. */
function frames(p: Page): string[] {
  mkdirSync(`${dist}${p.slug}/img`, { recursive: true });
  const input = p.video.src.startsWith('http') ? p.video.src : SITE + p.video.src;
  const length = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', input]).toString());
  return [0.14, 0.32, 0.5, 0.68, 0.86].map((at, i) => {
    const out = `${dist}${p.slug}/img/${i + 1}.jpg`;
    if (!existsSync(out)) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(length * at), '-i', input, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', out]);
    return `/upgrades/${p.slug}/img/${i + 1}.jpg`;
  });
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const videoLength = (p: Page) => clock(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p.video.src.startsWith('http') ? p.video.src : SITE + p.video.src]).toString()));

function render(p: Page, lengths: Record<string, string>): string {
  const img = frames(p);
  const $ = cheerio.load(template);
  const sec = $('main > section');
  if (sec.length !== 24) throw new Error(`template changed: ${sec.length} sections`);
  const at = (i: number) => sec.eq(i);
  const items = p.groups.flatMap((g) => g.items);
  const item = (i: number) => items[i % items.length];
  const who = [...p.forYou, ...p.uses.map((u) => u.name), ...items.map((i) => i.name)];
  const price = p.prices[0];
  const priceText = `${price.price} ${price.period}`;
  const short = (t: string) => t.split(/(?<=\.)\s/)[0];

  /** Point a video or still box at this page's media. */
  const media = (box: cheerio.Cheerio<any>, poster: string, label: string, video?: string) => {
    box.find('img').first().attr('src', poster).attr('alt', label);
    box.find('.cap').text(label);
    if (video) box.attr('data-src', video).attr('data-title', label).attr('aria-label', `Play: ${label}`);
  };
  /** Replace a heading's text, keeping its highlight span around the second part. */
  const heading = (h: cheerio.Cheerio<any>, plain: string, marked: string, tail = '') => {
    const span = h.children('span, em').first().clone().text(marked);
    h.empty().append(esc(plain) + ' ', span, tail);
  };
  const buy = (el: cheerio.Cheerio<any>) => el.replaceWith(`<a class="${(el.attr('class') ?? '').replace(' off', '')}" href="${price.href}" rel="noopener">${esc(price.cta)}</a>`);

  $('title').text(`${p.name} | December to Remember Sale`);
  $('meta[name="description"], meta[property="og:description"]').attr('content', p.sub);
  $('meta[property="og:title"]').attr('content', `${p.name} | December to Remember Sale`);
  $('.promo a').prev('.tag');
  const promo = $('.promo');
  const tag = promo.find('.tag').clone();
  const link = promo.find('a').clone();
  promo.empty().append(tag, `${esc(p.name)} &middot; `, link);

  // 0 hero
  at(0).find('.eyebrow').text(`${p.name} · December to Remember Sale`);
  heading(at(0).find('h1'), p.headline, p.marked);
  at(0).find('.sub').text(p.sub);

  // 1 walkthrough video (the sale page's chapter buttons are timed to its own film, so they are dropped)
  heading(at(1).find('h2'), 'Watch how it works,', 'start to finish', '.');
  at(1).find('.sec-c p').text(`A recorded walkthrough of ${p.name}. It only loads when you press play.`);
  media(at(1).find('.vid'), p.video.poster, `${p.name} walkthrough`, p.video.src);
  at(1).find('.chaps').remove();

  // 2 start-here notes
  at(2).find('.note p').each((i, el) => { $(el).text(who[i]); });

  // 3 try it
  heading(at(3).find('h2'), 'Pick a feature and see what it', 'does', '.');
  at(3).find('.sec-c p').text('Choose one. The right side tells you what it is.');
  at(3).find('.trywin .win span').text(p.name);
  at(3).find('.trychips').html(items.slice(0, 5).map((f, i) => `<button type="button" class="${i ? '' : 'on'}" data-name="${esc(f.name)}" data-blurb="${esc(f.text)}" data-href="#studios" data-img="${img[i]}" data-cost="">${esc(f.name)}</button>`).join(''));
  at(3).find('.tryshot img').attr('src', img[0]);
  at(3).find('.ag-h').html('<i></i>Feature');
  at(3).find('.tn').text(item(0).name);
  at(3).find('.tb').text(item(0).text);
  at(3).find('.tc').text(p.name);

  // 5 deep dives: one per upgrade
  const dd = at(5);
  dd.find('.sec-c .eyebrow').text('Upgrade walkthroughs');
  heading(dd.find('h2'), 'Every upgrade,', 'start to finish', '.');
  dd.find('.sec-c p').text(`${pages.length} recorded videos, one per upgrade. Pick one and press play. Nothing loads until you do.`);
  dd.find('.ddfams').remove();
  dd.find('.ddplayer .win span').text(p.name);
  media(dd.find('.ddplayer .vid'), p.video.poster, `${p.name}: deep dive`, p.video.src);
  dd.find('.ddname').text(p.name);
  dd.find('.ddlen').text(lengths[p.slug]);
  dd.find('.ddtag').text(p.sub);
  dd.find('.ddlist').html([p, ...pages.filter((o) => o !== p)].map((o, i) => `<button type="button" class="${i ? '' : 'on'}" data-dd="${o.slug}" data-fam="Upgrade" data-src="${o.video.src}" data-poster="${o.video.poster}" data-title="${esc(o.name)}: deep dive" data-name="${esc(o.name)}" data-len="${lengths[o.slug]}"><img loading="lazy" alt="" src="${o.video.poster}"><span><b>${esc(o.name)}</b><small>Upgrade · ${lengths[o.slug]}</small></span></button>`).join(''));

  // 6 quick answer
  at(6).find('p').text(p.intro.join(' '));

  // 8 offer card
  at(8).find('figure').each((i, el) => {
    media($(el).find('.vid'), img[i + 1], item(i).name);
    $(el).find('figcaption').text(item(i).name);
  });
  heading(at(8).find('h2'), `${p.name}.`, priceText);
  at(8).find('.obox > p').text(p.sub);
  const rows = [['Offer', price.label], ['Product', p.name], ['Price', priceText]];
  at(8).find('.orow').each((i, el) => { $(el).find('b').text(rows[i][0]); $(el).find('span').text(rows[i][1]); });
  buy(at(8).find('.btn'));
  at(8).find('.ochecks').html(items.slice(0, 3).map((f) => `<span>&#10003; ${esc(f.name)}</span>`).join(''));

  // 9 three steps
  const how = at(9);
  how.find('.eyebrow').text('How it works');
  heading(how.find('h2'), p.name + ',', 'in three steps', '.');
  how.find('.sec-c p').text('From opening it to a first result.');
  const steps = p.steps.slice(0, 3);
  how.find('.polaroid').each((i, el) => { media($(el).find('.vid'), img[i], steps[i].name); $(el).find('h3').text(steps[i].name); });
  how.find('.stepcard').each((i, el) => { $(el).find('h3').text(steps[i].name); $(el).find('p').text(steps[i].text); });

  // 10 yellow band
  const y = at(10);
  y.find('.eyebrow').text('What you do with it');
  y.find('h2').html(`${esc(p.name)}: <span class="uline">how it works</span>`);
  y.find('h2 + p').text(p.intro[1] ?? p.sub);
  const bullets = p.uses.length ? p.uses : p.groups[p.groups.length - 1].items;
  y.find('.arrows').html(bullets.slice(0, 3).map((u) => `<li>${esc(u.name)}</li>`).join(''));
  y.find('figure a').attr('href', '#vsl').attr('aria-label', `Watch ${p.name}`);
  media(y.find('figure .vid'), img[3], p.name);
  y.find('figcaption').text(`${p.name}. Watch the walkthrough.`);

  // 11 problem
  at(11).find('.eyebrow').text('What it is');
  at(11).find('h2').text(`Why ${p.name}?`);
  at(11).find('p').text(p.intro[0]);

  // 14 what you get
  const get = at(14);
  heading(get.find('h2'), p.name + ',', 'what is inside', '.');
  get.find('h2 + p').text(p.sub);
  get.find('.hi').each((i, el) => { $(el).find('.hico').text(item(i).name[0]); $(el).find('b').text(item(i).name); $(el).find('p').text(item(i).text); });
  get.find('a[href="#offer"]').html('See the feature list &rarr;');
  get.find('a[href="#studios"]').html('Watch the walkthroughs &rarr;');
  get.find('.nbok').text(`✓ ${items.length} things to explore.`);
  get.find('.frame .win span').text(p.name);
  media(get.find('.frame .vid'), img[4], p.name);
  get.find('p.cap').text(short(p.intro[0]));

  // 15 hub
  const hub = at(15);
  hub.find('.kicker').text('Inside the upgrade');
  heading(hub.find('h2'), p.name + ',', 'all in one place', '.');
  hub.find('.sec-c p').text(p.sub);
  hub.find('.hubcard').each((i, el) => {
    const f = item(i + 3);
    media($(el).find('.vid'), img[i], f.name);
    $(el).find('h3').text(f.name);
    $(el).find('p').text(f.text);
    $(el).find('a').html('Watch it &rarr;');
  });
  hub.find('.hubcircle b').text(p.name);
  hub.find('.hubcircle span').text(`${items.length} features`);

  // 16 who it is for
  const w = at(16);
  heading(w.find('h2'), 'Made for', 'people like you', '.');
  w.find('.whocard h3').each((i, el) => { $(el).text(who[i]); });
  w.find('.more').html(`More areas: ${p.groups.map((g) => `<span class="pillx">${esc(g.title)}</span>`).join('')}`);

  // 17 evidence
  at(17).find('p').text(`The video is a recording of ${p.name} inside SmartVideo GO AI, and the pictures on this page are frames from it. Results shown in it are sample content.`);
  at(17).find('.btn').html('See the feature list &rarr;');

  // 18 counts
  at(18).find('h2').text('What do you actually get?');
  at(18).find('p.muted').text('Real counts from this page.');
  const counts = [[items.length, 'features listed'], [p.groups.length, 'feature groups'], [p.steps.length, 'steps to a result'], [p.faqs.length, 'questions answered'], [p.prices.length, 'ways to buy']];
  at(18).find('.stats > div').each((i, el) => { $(el).find('b').text(String(counts[i][0])); $(el).find('span').text(String(counts[i][1])); });

  // 19 the other upgrades
  const other = at(19);
  other.find('.eyebrow').text('More upgrades');
  heading(other.find('h2'), 'See the other', 'upgrades', '.');
  other.find('.sec-c p').text('Press play on any of them, or open its page.');
  other.find('.demogrid').html(pages.filter((o) => o !== p).slice(0, 5).map((o) => `<div class="card"><div class="body" style="padding:0"><div class="vid" data-src="${o.video.src}" data-title="${esc(o.name)}" role="button" tabindex="0" aria-label="Play: ${esc(o.name)}"><img loading="lazy" src="${o.video.poster}" alt="${esc(o.name)}"><div class="play"><span>&#9654;</span></div><div class="cap">${esc(o.name)}</div></div></div><div class="body"><a class="ulink" href="/upgrades/${o.slug}/">${esc(o.name)} &rarr;</a></div></div>`).join(''));

  // 21 offer table
  const offer = at(21);
  offer.find('p.muted').first().text(`What ${p.name} includes.`);
  offer.find('thead th').eq(0).text('Feature');
  offer.find('tbody').html(p.groups.map((g) => `<tr><td colspan="2"><b>${esc(g.title)}</b></td></tr>${g.items.map((i) => `<tr><td>${esc(i.name)}</td><td class="small muted">${esc(i.text)}</td></tr>`).join('')}`).join(''));
  const card = offer.find('.price-card');
  card.find('.amt').text(priceText);
  card.find('p').text(p.notes.join(' '));
  buy(card.find('.btn'));
  for (const o of p.prices.slice(1)) card.after(`<div class="price-card"><div class="kicker">${esc(o.label)}</div><div class="amt">${o.price} ${esc(o.period)}</div><p class="small muted">${esc(o.blurb ?? '')}</p><a class="btn big" href="${o.href}" rel="noopener">${esc(o.cta)}</a></div>`);

  // 22 questions
  at(22).find('.ruledfaq').html(p.faqs.map((f, i) => `<details${i ? '' : ' open'}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join(''));

  // 23 closing call
  const end = at(23);
  heading(end.find('h2'), p.name + ',', priceText + '.');
  end.find('p').first().text(p.sub);
  buy(end.find('.fctas .btn'));
  $('.ftr .fbrand p').text(`${p.name}: December to Remember Sale.`);

  // The sale page's inline script keeps a line of text per deep dive; give it this list's.
  const tags = JSON.stringify(Object.fromEntries(pages.map((o) => [o.slug, o.sub])));
  return $.html().replace(/var tags=\{.*?\};(?=document)/s, () => `var tags=${tags.replace(/</g, '\\u003c')};`);
}

rmSync(dist, { recursive: true, force: true });
for (const p of pages) mkdirSync(dist + p.slug, { recursive: true });
const lengths = Object.fromEntries(pages.map((p) => [p.slug, videoLength(p)]));
for (const p of pages) writeFileSync(`${dist}${p.slug}/index.html`, render(p, lengths));
console.log(pages.map((p) => p.slug).join(' '));
