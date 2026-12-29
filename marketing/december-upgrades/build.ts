// Builds the six December sale upgrade pages into ./dist/upgrades/<slug>/index.html.
// Copy and prices come from the app's data files. Run: npx tsx marketing/december-upgrades/build.ts
import { mkdirSync, writeFileSync } from 'node:fs';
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
const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="#d4ec4f"/><path d="M12 9l12 7-12 7z" fill="#050505"/></svg><span>Smart<b>Vid</b></span>';
const spark = (fill: string) => `<svg class="spark" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2C22 14 26 18 38 20 26 22 22 26 20 38 18 26 14 22 2 20 14 18 18 14 20 2Z" fill="${fill}" stroke="#050505" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
const head = (kicker: string, title: string, mark: string) => `<div class="sec-c"><div class="eyebrow small-e">${esc(kicker)}</div><h2>${esc(title)} <span class="mark">${esc(mark)}</span></h2></div>`;
const cards = (items: Item[]) => `<div class="cols c3 upcards">${items.map((i) => `<div class="card"><h3>${esc(i.name)}</h3><p>${esc(i.text)}</p></div>`).join('')}</div>`;
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;

const STYLE = `<style>
.upcards{margin-top:34px}.upcards .card{padding:22px;border:2px solid #0a0d16;border-radius:10px;box-shadow:5px 5px 0 #0a0d16;background:#fff}
.upvid{max-width:900px;margin:0 auto}.upprose{max-width:760px;margin:24px auto 0;font-size:1.08rem}.upprose li{margin:.4em 0}
.upprice{display:flex;flex-wrap:wrap;gap:24px;justify-content:center;margin-top:34px}.upprice .card{flex:1 1 280px;max-width:380px;padding:28px;text-align:center;background:#fff;border:2.5px solid #0a0d16;border-radius:10px;box-shadow:8px 8px 0 #2563eb}
.upprice .amt{font-size:3rem;font-weight:800;display:block}.upprice ul{text-align:left}.upprice .btn{white-space:normal}
.upmore{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:24px}
@media(max-width:900px){.upcards{grid-template-columns:1fr}}
</style>`;

function render(p: Page): string {
  const title = `${p.name} | December to Remember Sale`;
  const others = pages.filter((o) => o.slug !== p.slug).map((o) => `<a class="btn ghost" href="/upgrades/${o.slug}/">${esc(o.name)}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(p.sub)}"><meta name="robots" content="noindex, nofollow">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;800&family=Gabarito:wght@500;700;800;900&family=Inter:wght@400;600;800;900&family=Caveat:wght@600;700&display=swap" rel="stylesheet">
<link rel="icon" href="/favicon.webp"><link rel="stylesheet" href="/assets/site.css">${STYLE}</head><body>
<div class="promo"><span class="tag">December to Remember Sale</span>${esc(p.name)} &middot; <a href="#price">See the price &rarr;</a></div>
<header class="hdr"><nav class="container"><a class="logo" href="/" data-svlogo="30" aria-label="SmartVid home">${LOGO}</a><span class="pill"><i>&#9654;</i>GO AI</span>
<div class="nav-links"><a href="#watch">Watch</a><a href="#features">Features</a><a href="#how">How it works</a><a href="#price">Price</a><a href="#faq">FAQ</a><a href="/">The sale</a></div><a class="btn cta-h" href="#price">See the price</a><button class="burger" type="button" aria-label="Menu">&#9776;</button></nav></header>
<main><section class="hero hero-c"><div class="container">
<div class="eyebrow">${esc(p.name)} &middot; December to Remember Sale</div>${spark('#d9ff00')}${spark('#22d3ee')}
<h1>${esc(p.headline)} <em class="hl">${esc(p.marked)}</em></h1>
<p class="sub">${esc(p.sub)}</p>
<div class="ctas"><a class="btn big" href="#price">See the price</a><a class="btn ghost big" href="#watch">Watch it work</a></div>
</div></section>
<section id="watch"><div class="container">${head('Watch', 'See it', 'working')}
<div class="ddplayer upvid"><div class="win"><i></i><i></i><i></i><span>${esc(p.name)}</span></div><div class="vid" data-src="${p.video.src}" data-title="${esc(p.name)}" role="button" tabindex="0" aria-label="Play: ${esc(p.name)}"><img src="${p.video.poster}" alt="${esc(p.name)}"><div class="play"><span>&#9654;</span></div></div></div>
<div class="upprose">${p.intro.map((t) => `<p>${esc(t)}</p>`).join('')}${p.forYou.length ? `<h3>Who it is for</h3>${list(p.forYou)}` : ''}</div></div></section>
<section id="features" class="band-blue"><div class="container">${p.groups.map((g) => `${head('Features', g.title, '')}${g.blurb ? `<p class="upprose">${esc(g.blurb)}</p>` : ''}${cards(g.items)}`).join('')}</div></section>
<section id="how"><div class="container">${head('How it works', 'From start to', 'first result')}${cards(p.steps.map((s, i) => ({ name: `${i + 1}. ${s.name}`, text: s.text })))}</div></section>
${p.uses.length ? `<section class="band-yellow"><div class="container">${head('Ways to use it', 'Put it to', 'work')}${cards(p.uses)}</div></section>` : ''}
<section id="price"><div class="container">${head('Price', 'Get', p.name)}<div class="upprice">${p.prices.map((o) => `<div class="card"><h3>${esc(o.label)}</h3><span class="amt">${o.price}</span><p>${esc(o.period)}</p>${o.blurb ? `<p>${esc(o.blurb)}</p>` : ''}${o.features ? list(o.features) : ''}<a class="btn big" href="${o.href}" rel="noopener">${esc(o.cta)}</a></div>`).join('')}</div>
<div class="upprose"><h3>Good to know</h3>${list(p.notes)}</div></div></section>
<section id="faq" class="faqc"><div class="container"><div class="sec-c"><div class="kicker">Questions</div><h2>The short <span class="mark">answers</span>.</h2></div><div class="ruledfaq">${p.faqs.map((f, i) => `<details${i ? '' : ' open'}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div></div></section>
<section class="final"><div class="container"><div class="sec-c"><h2>More <span class="mark">upgrades</span></h2><div class="upmore">${others}</div></div></div></section></main>
<footer class="ftr"><div class="container fgrid"><div class="fbrand"><a class="logo" href="/" data-svlogo="28" aria-label="SmartVid home">${LOGO}</a><p>SmartVideo GO AI: December to Remember Sale.</p></div>
<div><h4>SmartVideo GO AI</h4><a href="${APP}" rel="noopener">go.smartvid.app</a><a href="/">The sale</a><a href="#price">Price</a></div></div></footer>
<div id="lb" role="dialog" aria-label="Screenshot"><img alt=""></div>
<script>window.SV={ds:{}}</script><script src="/assets/site.js" defer></script><script src="/assets/smartvid-logo.js" defer></script></body></html>
`;
}

const dist = fileURLToPath(new URL('./dist/upgrades/', import.meta.url));
for (const p of pages) {
  mkdirSync(dist + p.slug, { recursive: true });
  writeFileSync(`${dist}${p.slug}/index.html`, render(p));
}
console.log(pages.map((p) => p.slug).join(' '));
