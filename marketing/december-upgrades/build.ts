// Builds the six December sale upgrade pages into ./dist/upgrades/<slug>/index.html.
// The design is the sale page itself: template.html is a copy of it, and only text, links and media are swapped.
// Frames for the image slots are cut from the videos in SITE_DIR (a local copy of the sale site) with ffmpeg.
// Copy and prices come from the app's data files. Run: npx tsx marketing/december-upgrades/build.ts
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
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
// December to Remember Sale: the live one-time Stripe payment links and their prices.
const SALE: Record<string, [string, string]> = {
  'go-viral': ['$49', 'https://buy.stripe.com/9B6eVcfBa3vW45TaUw5Rm1w'],
  'video-outreach': ['$49', 'https://buy.stripe.com/eVq8wOdt2d6w59X1jW5Rm1x'],
  smartwarmupai: ['$99', 'https://buy.stripe.com/6oU00ibkU6I88m96Eg5Rm1y'],
  smartagentsdr: ['$99', 'https://buy.stripe.com/bJe28qdt25E4gSF6Eg5Rm1z'],
  'ai-apps': ['$199', 'https://buy.stripe.com/aFabJ060A1nO45T9Qs5Rm1A'],
  'white-label': ['$499', 'https://buy.stripe.com/aFabJ0ex66I859XgeQ5Rm1B'],
};
const REGULAR_PRICE = /\$\d|\ba year\b|yearly|monthly plan|per month|subscription|two packages/i;
for (const p of pages) {
  const [amount, href] = SALE[p.slug];
  const label = p.slug === 'ai-apps' ? 'Apps + Training' : 'December sale';
  p.prices = [{ label, price: amount, period: 'one time', href, cta: `Get it for ${amount}` }];
  const included = p.slug === 'white-label' ? p.faqs.find((f) => f.q.startsWith('What is included')) : undefined;
  p.faqs = [
    { q: 'What does it cost?', a: `${p.name} is ${amount} one time in the December to Remember Sale.` },
    ...(included ? [{ q: 'What is included?', a: included.a }] : []),
    ...p.faqs.filter((f) => f !== included && !REGULAR_PRICE.test(`${f.q} ${f.a}`)),
  ];
}
whiteLabel.intro = [`${WL.WHITE_LABEL_NAME} is ${SALE['white-label'][0]} one time in the December to Remember Sale. ${WL.WHITE_LABEL_COST_NOTE}`];
whiteLabel.video.poster = '/upgrades/white-label/img/3.jpg';
const CARDS: string[][] = JSON.parse(readFileSync(new URL('./upgrade-cards.json', import.meta.url), 'utf8'));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const template = readFileSync(new URL('./template.html', import.meta.url), 'utf8');
const dist = fileURLToPath(new URL('./dist/upgrades/', import.meta.url));
const SITE = process.env.SITE_DIR ?? '';

/** `shot` picks the screenshot's moment, for chapters where the default lands mid-animation. */
type Chapter = { at: number; title: string; text: string; shot?: number };
const CHAPTERS: Record<string, Chapter[]> = JSON.parse(readFileSync(new URL('./chapters.json', import.meta.url), 'utf8'));
type Shot = Chapter & { img: string; start: number; end: number };

const source = (p: Page) => (p.video.src.startsWith('http') ? p.video.src : SITE + p.video.src);
const seconds = (p: Page) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', source(p)]).toString());
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** One screenshot per chapter, cut from that chapter of the upgrade's own video. */
function shots(p: Page): Shot[] {
  const chapters = CHAPTERS[p.slug];
  if (!chapters) throw new Error(`No chapters for ${p.slug}`);
  const length = seconds(p);
  return chapters.map((c, i) => {
    // The White Label film has other material between some chapters, so those chapters end early.
    const end = p.slug === 'white-label' && c.at === 46.7 ? 57 : chapters[i + 1]?.at ?? length;
    const out = `${dist}${p.slug}/img/${i + 1}.jpg`;
    mkdirSync(`${dist}${p.slug}/img`, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(c.shot ?? c.at + 0.5), '-i', source(p), '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', out]);
    return { ...c, start: c.shot ?? c.at + 0.5, end: Math.floor(end), img: `/upgrades/${p.slug}/img/${i + 1}.jpg` };
  });
}

/** The short demo of each upgrade, served by the app. White Label's is the personalization workflow it includes. */
const DEMO: Record<string, string> = { 'go-viral': 'go-ai-viral', 'video-outreach': 'video-outreach', smartwarmupai: 'smartwarmupai', smartagentsdr: 'agentsdr', 'ai-apps': 'apps', 'white-label': 'personalization' };

function render(p: Page): string {
  const shot = shots(p);
  const pick = (i: number) => shot[i % shot.length];
  const $ = cheerio.load(template);
  // Every page shows the industry gallery; it says which upgrade personalization comes with.
  const industries = $('#industries').remove();
  if (industries.length !== 1) throw new Error('template changed: no industry gallery');
  const personalizes = p.slug === 'go-viral' || p.slug === 'white-label';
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
  // The master page's scrolling sale bar: same markup and stars, with this upgrade's own words.
  const mq = $('.promo.mq');
  if (mq.length !== 1) throw new Error('template changed: no scrolling sale bar');
  const stars = mq.find('.mq-g').first().children('svg').slice(0, 2).toArray().map((el) => $.html($(el).clone().removeAttr('class')));
  const words = [p.name, `${p.prices[0].price} ${p.prices[0].period}`, ...p.groups.flatMap((g) => g.items.map((x) => x.name))];
  mq.find('.mq-g').each((copy, el) => {
    const items = [`<span class="tag">December to Remember Sale</span>`, ...words.map((w) => `<span class="x">${esc(w)}</span>`), '<span class="mq-go">See the offer &rarr;</span>'];
    $(el).html(items.map((item, k) => item + stars[k % 2]).join(''));
  });
  mq.find('.mq-link').attr('aria-label', `December to Remember Sale: ${p.name}. See the offer`);
  // The sale page's exit popup, same design, with this upgrade's own words and checkout link.
  // Its list is built by the script from this page's offer table.
  const bye = $('#bye');
  if (bye.length !== 1) throw new Error('template changed: no exit popup');
  const total = `<span data-total>${items.length}</span>`;
  bye.find('#bye-d').html(`${esc(p.name)} is ${price.price} one time in the December to Remember Sale, with ${total} things inside. Leave without it and this is the list you leave behind.`);
  bye.find('.bye-note').html(`<b>${price.price} one time</b>December to Remember Sale price for ${esc(p.name)}.`);
  bye.find('.bye-sc').attr('aria-label', p.name);
  bye.find('.bye-list').attr('aria-label', `What is in ${p.name}`);
  bye.find('.bye-count b').html(`${total} things in ${esc(p.name)}`);
  const tick = bye.find('.bye-watch li svg').first();
  bye.find('.bye-watch ul').html([`${p.name} walkthrough`, `${p.name} short demo`].map((t) => `<li>${$.html(tick)}${esc(t)}</li>`).join(''));
  bye.find('.bye-go').attr('href', price.href).attr('rel', 'noopener').text(price.cta);
  $('script[src^="/sale/december-sale.js"]').attr('src', '/upgrades/bye.js');

  // The other five upgrades, in the sale page's section, right after the offer card.
  const others = CARDS.filter(([slug]) => slug !== p.slug);
  if (others.length !== 5) throw new Error(`upgrade-cards.json does not list ${p.slug} once`);
  const cards = others.map(([slug, name, video, thumb, what]) => `<div class="card"><div class="body" style="padding:0"><div class="vid" data-src="${video}" data-title="${esc(name)} walkthrough" role="button" tabindex="0" aria-label="Play: ${esc(name)} walkthrough"><img loading="lazy" src="${thumb}" alt="${esc(name)} walkthrough"><div class="play"><span>&#9654;</span></div><div class="cap">${esc(name)}</div></div></div><div class="body"><div class="eyebrow small-e">Sold separately</div><h3>${esc(name)}</h3><p class="muted">${esc(what)}</p><a class="btn" href="/upgrades/${slug}/">See ${esc(name)}</a></div></div>`).join('');
  at(8).after(`<section id="upgrades"><div class="container"><div class="sec-c"><div class="eyebrow small-e">More upgrades</div><h2>Upgrades, <span class="mark">sold separately</span>.</h2><p class="muted">Each one is bought on its own. Press play, or open its page.</p></div><div class="cols c3" style="margin-top:28px">${cards}</div></div></section>`);
  at(5).remove();
  at(19).remove();

  // 0 hero
  at(0).find('.eyebrow').text(`${p.name} · December to Remember Sale`);
  heading(at(0).find('h1'), p.headline, p.marked);
  at(0).find('.sub').text(p.sub);

  // Menu labels for what this page holds
  const menu: Record<string, string> = { '#vsl': 'Watch', '#studios': 'Upgrades', '#made-free': 'Screens', '#models': 'Clips' };
  $('.nav-links a').each((i, el) => { const label = menu[$(el).attr('href') ?? '']; if (label) $(el).text(label); });
  $('a[href="#studios"]').attr('href', '#upgrades');
  $('.ftr a[href="#upgrades"]').text('More upgrades');
  $('a[href="#demos"]').remove();

  // 1 walkthrough video, with its chapters
  heading(at(1).find('h2'), 'Watch how it works,', 'start to finish', '.');
  at(1).find('.sec-c p').text(`A recorded walkthrough of ${p.name}. It only loads when you press play. Jump to any part below.`);
  media(at(1).find('.vid'), p.video.poster, `${p.name} walkthrough`, p.video.src);
  at(1).find('.chaps').html(shot.map((c) => `<button type="button" data-seek="${Math.floor(c.at)}">${esc(c.title)}</button>`).join(''));

  // 2 start-here notes
  at(2).find('.note p').each((i, el) => { $(el).text(who[i]); });

  // 3 try it
  heading(at(3).find('h2'), 'Pick a feature and see what it', 'does', '.');
  at(3).find('.sec-c p').text('Choose one. The picture shows it and the right side tells you what it is.');
  at(3).find('.trywin .win span').text(p.name);
  at(3).find('.trychips').html(shot.slice(0, 5).map((c, i) => `<button type="button" class="${i ? '' : 'on'}" data-name="${esc(c.title)}" data-blurb="${esc(c.text)}" data-href="#vsl" data-img="${c.img}" data-cost="${esc(p.name)}">${esc(c.title)}</button>`).join(''));
  at(3).find('.tryshot img').attr('src', shot[0].img);
  at(3).find('.ag-h').html('<i></i>Feature');
  at(3).find('.tn').text(shot[0].title);
  at(3).find('.tb').text(shot[0].text);
  at(3).find('.tc').text(p.name);
  at(3).find('.to').attr('href', '#vsl').html('Watch the walkthrough &rarr;');

  // 4 the short demo
  const short4 = at(4);
  const demo = `${APP}/demos/${DEMO[p.slug]}`;
  short4.find('.eyebrow').text('Short demo');
  heading(short4.find('h2'), `${p.name},`, 'at a glance', '.');
  short4.find('.sec-c p').text(p.slug === 'white-label' ? 'The personalization workflow that comes with White Label: one video, made for each business.' : `A short demo of ${p.name}. It only loads when you press play.`);
  media(short4.find('.vid'), `${demo}.jpg`, `${p.name}: short demo`, `${demo}.mp4`);
  short4.find('.chaps').remove();

  // 6 quick answer
  at(6).find('p').text(p.intro.join(' '));

  // 7 existing customers
  at(7).find('h3').text(`Already own ${p.name}?`);
  at(7).find('.loombox p').text('Your existing purchased access remains governed by your original offer. Contact our support team if you are unsure whether you need this upgrade.');

  // 8 offer card
  at(8).find('figure').each((i, el) => {
    media($(el).find('.vid'), pick(i + 1).img, pick(i + 1).title);
    $(el).find('figcaption').text(pick(i + 1).title);
  });
  heading(at(8).find('h2'), `${p.name}.`, priceText);
  at(8).find('.obox > p').text(p.sub);
  const rows = [['Offer', price.label], ['Product', p.name], ['Price', priceText]];
  at(8).find('.orow').each((i, el) => { $(el).find('b').text(rows[i][0]); $(el).find('span').text(rows[i][1]); });
  buy(at(8).find('.btn'));
  at(8).find('.ochecks').html(shot.slice(0, 3).map((c) => `<span>&#10003; ${esc(c.title)}</span>`).join(''));

  // 9 three steps
  const how = at(9);
  how.find('.eyebrow').text('How it works');
  heading(how.find('h2'), p.name + ',', 'in three steps', '.');
  how.find('.sec-c p').text('Three parts of the walkthrough.');
  const steps = [pick(1), pick(2), pick(3)];
  how.find('.polaroid').each((i, el) => { media($(el).find('.vid'), steps[i].img, steps[i].title); $(el).find('h3').text(steps[i].title); });
  how.find('.stepcard').each((i, el) => { $(el).find('h3').text(steps[i].title); $(el).find('p').text(steps[i].text); });

  // 10 yellow band
  const y = at(10);
  y.find('.eyebrow').text('What you do with it');
  y.find('h2').html(`${esc(p.name)}: <span class="uline">how it works</span>`);
  y.find('h2 + p').text(p.intro[1] ?? p.sub);
  const bullets = p.uses.length ? p.uses : p.groups[p.groups.length - 1].items;
  y.find('.arrows').html(bullets.slice(0, 3).map((u) => `<li>${esc(u.name)}</li>`).join(''));
  y.find('figure a').attr('href', '#vsl').attr('aria-label', `Watch ${p.name}`);
  media(y.find('figure .vid'), pick(4).img, p.name);
  y.find('figcaption').text(`${p.name}. Watch the walkthrough.`);

  // 11 problem
  at(11).find('.eyebrow').text('What it is');
  at(11).find('h2').text(`Why ${p.name}?`);
  at(11).find('p').text(p.intro[0]);

  // 12 start and result, then more screens
  const wl = p.slug === 'white-label';
  const first = wl ? shot[2] : shot[0];
  const last = wl ? shot[3] : pick(shot.length - 2);
  const clip = (c: Shot, cls = 'vid') => `<div class="${cls}" data-src="${p.video.src}" data-start="${c.start}" data-end="${c.end}" data-title="${esc(c.title)}" role="button" tabindex="0" aria-label="Play: ${esc(c.title)}"><img loading="lazy" src="${c.img}" alt="${esc(c.title)}"><div class="play"><span>&#9654;</span></div><div class="cap">${esc(c.title)}</div></div>`;
  const ba = at(12);
  ba.find('h2').text(`${p.name}: from first screen to result.`);
  ba.find('.lead').text(`${first.title}, then ${last.title.toLowerCase()}. Press play on either one to watch that part.`);
  ba.find('[data-pzv="before"]').text('Start');
  ba.find('[data-pzv="after"]').text('Result');
  ba.find('.pzcol.pzb').html(`<p class="small"><strong>Start</strong> <span class="muted">${esc(first.title)}</span></p>${clip(first)}`);
  ba.find('.pzcol.pza').html(`<p class="small"><strong>Result</strong> <span class="muted">${esc(last.title)}</span></p><div class="pzwrap">${clip(last)}</div>`);
  ba.find('.pzopen, .pzpanel, .pzdemo > p').remove();
  ba.find('h3').filter((i, el) => $(el).text().startsWith('More')).text(wl ? 'More ways to sell it' : `Ways to use ${p.name}`);
  const uses = wl ? p.groups[1].items : p.uses.slice(0, 3);
  const grid = ba.find('.filterable');
  grid.removeClass('filterable').removeAttr('data-page').html(`<div class="cols c3" style="gap:24px">${uses.map((u, i) => { const c = pick(i + 1); return `<div class="reelcard rcard">${clip(c)}<div class="rb"><div class="rt"><strong>${esc(u.name)}</strong><span>${esc(p.name)}</span></div><p class="tag">${esc(u.text)}</p></div></div>`; }).join('')}</div>`);
  grid.nextAll().remove();

  // 13 every screen, in the gallery layout
  const free = at(13);
  free.find('.sec-c .eyebrow').text('Every screen');
  heading(free.find('.sec-c h2'), 'A closer look at', p.name, '.');
  free.find('.sec-c p').eq(0).text('Screenshots taken from the walkthrough, one for each part of it.');
  free.find('.sec-c p').eq(1).text('Tap a square to see what is inside.');
  free.find('.mftiles').html(p.groups.map((g, i) => `<button type="button" class="mftile" data-uptab="${i}"><b>${g.items.length}</b><span class="mflabel">${esc(g.title)}</span><span class="mfnote">${esc(g.items.slice(0, 3).map((x) => x.name).join(', '))}</span><span class="mfgo">See what’s inside &rarr;</span></button>`).join(''));
  free.find('.mftiles').next('p').remove();
  const tabs = [{ title: 'Screenshots', cards: shot.map((c) => `<div class="mfcard"><div class="vid still"><img loading="lazy" src="${c.img}" alt="${esc(c.title)}"></div><p class="small"><strong>${esc(c.title)}</strong><br><span class="muted">${esc(c.text)}</span></p></div>`) },
    ...p.groups.map((g) => ({ title: g.title, cards: g.items.map((x) => `<div class="mfcard"><p class="small"><strong>${esc(x.name)}</strong><br><span class="muted">${esc(x.text)}</span></p></div>`) }))];
  free.find('.mf').replaceWith(`<div class="mf" data-up><div class="mftabs" role="tablist">${tabs.map((t, i) => `<button type="button" role="tab" class="${i ? '' : 'on'}" data-uptab="${i - 1}">${esc(t.title)} <span class="mfn">(${t.cards.length})</span></button>`).join('')}</div>${tabs.map((t, i) => `<div class="mfpanel" data-uppanel="${i - 1}"${i ? ' hidden' : ''}><h3 class="mftitle">${esc(t.title)}</h3><div class="cols c4 mfgrid">${t.cards.join('')}</div></div>`).join('')}</div>`);
  free.find('.mf').nextAll().remove();

  // 14 what you get
  const get = at(14);
  heading(get.find('h2'), p.name + ',', 'what is inside', '.');
  get.find('h2 + p').text(p.sub);
  get.find('.hi').each((i, el) => { $(el).find('.hico').text(item(i).name[0]); $(el).find('b').text(item(i).name); $(el).find('p').text(item(i).text); });
  get.find('a[href="#offer"]').html('See the feature list &rarr;');
  get.find('a[href="#upgrades"]').html('See the other upgrades &rarr;');
  get.find('.nbok').text(`✓ ${items.length} things to explore.`);
  get.find('.frame .win span').text(p.name);
  media(get.find('.frame .vid'), pick(5).img, p.name);
  get.find('p.cap').text(short(p.intro[0]));

  // 15 hub
  const hub = at(15);
  hub.find('.kicker').text('Inside the upgrade');
  heading(hub.find('h2'), p.name + ',', 'all in one place', '.');
  hub.find('.sec-c p').text(p.sub);
  hub.find('.hubcard').each((i, el) => {
    const c = pick(shot.length - 1 - i);
    media($(el).find('.vid'), c.img, c.title);
    $(el).find('h3').text(c.title);
    $(el).find('p').text(c.text);
    $(el).find('a').attr('href', '#vsl').html('Watch it &rarr;');
  });
  hub.find('.hubcircle b').text(p.name);
  hub.find('.hubcircle span').text(`${items.length} features`);

  // 16 who it is for
  const w = at(16);
  heading(w.find('h2'), 'Made for', 'people like you', '.');
  w.find('.whocard h3').each((i, el) => { $(el).text(who[i]); });
  w.find('.more').html(`More areas: ${p.groups.map((g) => `<span class="pillx">${esc(g.title)}</span>`).join('')}`);

  // 17 evidence
  at(17).find('p').text(`The video is a recording of ${p.name} inside SmartVideo GO AI, and the screenshots on this page are frames from it. Results shown in it are sample content.`);
  at(17).find('.btn').html('See the feature list &rarr;');

  // 18 counts
  at(18).find('h2').text('What do you actually get?');
  at(18).find('p.muted').text('Real counts from this page.');
  const counts = [[items.length, 'features listed'], [p.groups.length, 'feature groups'], [p.steps.length, 'steps to a result'], [p.faqs.length, 'questions answered'], [p.prices.length, 'ways to buy']];
  at(18).find('.stats > div').each((i, el) => { $(el).find('b').text(String(counts[i][0])); $(el).find('span').text(String(counts[i][1])); });

  // 20 each part as its own clip
  const clips = at(20);
  clips.find('.eyebrow').text('Watch by part');
  heading(clips.find('h2'), 'Jump to what', 'you need', '.');
  clips.find('.sec-c p').text(`Each card plays one part of the ${p.name} walkthrough.`);
  clips.find('.sec-c').next('.cols').html(shot.map((c) => `<div class="card"><div class="body" style="padding:0">${clip(c)}<div class="body"><p class="small"><strong>${esc(c.title)}</strong><br><span class="muted">${clock(c.at)} to ${clock(c.end)}</span></p><details><summary class="small">What you see</summary><p class="small muted" style="margin-top:8px">${esc(c.text)}</p></details></div></div></div>`).join(''));
  clips.find('.sec-c').next('.cols').nextAll().remove();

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

  $('body').append(`<script>document.addEventListener('click',function(e){var b=e.target.closest('[data-uptab]');if(!b)return;var s=b.closest('section'),id=b.getAttribute('data-uptab');s.querySelectorAll('.mftabs button').forEach(function(x){x.classList.toggle('on',x.getAttribute('data-uptab')===id)});s.querySelectorAll('[data-uppanel]').forEach(function(x){x.hidden=x.getAttribute('data-uppanel')!==id});if(b.classList.contains('mftile'))s.querySelector('.mf').scrollIntoView({behavior:'smooth'})});</script>`);
  // The sale page's inline script keeps a line of text per deep dive; give it this list's.
  const tags = JSON.stringify(Object.fromEntries(pages.map((o) => [o.slug, o.sub])));
  industries.find('.sec-c p').html(personalizes
    ? esc(`Personalization is part of ${p.name}. Press the ✦ Personalize tab on any demo, add a website and a first name, and see them appear on it.`)
    : `Personalization is not part of ${esc(p.name)}. It comes with <a href="/upgrades/go-viral/">GO-Viral</a>, sold separately. Press the ✦ Personalize tab on any demo to try it.`);
  $('#before-after').after(industries);
  $('body').append('<script src="/upgrades/thumb-start.js" defer></script>');
  return $.html().replace(/var tags=\{.*?\};(?=document)/s, () => `var tags=${tags.replace(/</g, '\\u003c')};`);
}

for (const p of pages) mkdirSync(dist + p.slug, { recursive: true });
for (const p of pages) writeFileSync(`${dist}${p.slug}/index.html`, render(p));
console.log(pages.map((p) => p.slug).join(' '));

// Seconds at which each video shows its thumbnail (measured by matching frames). The script sets the
// player's start time just before site.js builds it, on these pages and on the sale page.
const STARTS = JSON.parse(readFileSync(new URL('./thumb-starts.json', import.meta.url), 'utf8'));
writeFileSync(`${dist}thumb-start.js`, `(function(){var S=${JSON.stringify(STARTS)};
document.addEventListener('click',function(e){var v=e.target.closest&&e.target.closest('.vid[data-src]');if(!v||v.querySelector('video'))return;
if(v.hasAttribute('data-thumb-start')){v.removeAttribute('data-start');v.removeAttribute('data-thumb-start')}
if(v.hasAttribute('data-start'))return;var i=v.querySelector('img');if(!i)return;var t=S[v.getAttribute('data-src')+'|'+i.getAttribute('src')];
if(t){v.setAttribute('data-start',t);v.setAttribute('data-thumb-start','')}},true)})();
`);

// The sale page's popup script, adjusted for one upgrade: it counts features, remembers each page
// separately, and its button goes to checkout.
let bye = readFileSync(`${SITE}/sale/december-sale.js`, 'utf8');
for (const [from, to] of [
  ["var KEY = 'december-signoff-seen'", "var KEY = 'december-signoff-seen:' + location.pathname"],
  ["(n === 1 ? ' studio' : ' studios')", "(n === 1 ? ' item' : ' items')"],
  ["if (e.target.closest('.bye-go')) { e.preventDefault(); close(true); }", "if (e.target.closest('.bye-go')) return;"],
]) {
  if (!bye.includes(from)) throw new Error(`popup script changed: ${from}`);
  bye = bye.replace(from, to);
}
writeFileSync(`${dist}bye.js`, bye);
