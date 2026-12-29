/**
 * Picks logo-free demos for each industry tab of the sale pages, best matches first.
 * npx tsx marketing/december-upgrades/gallery-candidates.mts sale-home.html
 * Writes gallery-candidates.json (more than needed per tab, so broken videos can be skipped).
 */
import { readFileSync, writeFileSync } from 'node:fs';

const R = new URL('../../src/data/', import.meta.url).pathname;
const PER_TAB = 85;
// removed by eye: visible watermarks and brand logos, real people's likenesses, TV and film characters
const skip = new Set<string>(JSON.parse(readFileSync(new URL('./gallery-skip.json', import.meta.url), 'utf8')));

const lb: any = await import(R + 'landingBranding.ts');
const all: any[] = [];
for (const f of ['minimaxH3Demos', 'seedance25Demos', 'seedance1Demos', 'promptFeedDemos', 'seedance2PromptDemos', 'demoLibraryRegistry']) {
  const m: any = await import(R + f + '.ts');
  for (const [name, v] of Object.entries(m))
    if (Array.isArray(v) && (v as any[])[0]?.videoSrc && (f !== 'demoLibraryRegistry' || name === 'DEMO_LIBRARY_VIDEO_DEMOS')) all.push(...(v as any[]));
}
const bySrc = new Map<string, any>();
for (const d of all) if (d.videoSrc && d.slug && !bySrc.has(d.videoSrc)) bySrc.set(d.videoSrc, d);

// the page's own "Has logo" cards are out, whatever the app's list says
const page = readFileSync(process.argv[2], 'utf8');
const flagged = new Set<string>();
const onPage: Record<string, string[]> = {};
for (const panel of page.split('<div class="indpanel"').slice(1)) {
  const tab = /data-ind="([^"]+)"/.exec(panel)![1];
  onPage[tab] = [];
  for (const card of panel.split('<div class="card pzcard">').slice(1)) {
    const src = /data-src="([^"#]+)/.exec(card)![1];
    if (card.includes('class="pzlogo"')) flagged.add(src);
    else onPage[tab].push(src);
  }
}
// sexualised, gory or other people's characters and brands: not for a sales page
const UNSUITABLE = /\b(nsfw|lingerie|bikini|swimsuit|sensual|seductive|sexy|cleavage|nude|naked|blood|bloody|gore|corpse|gun|guns|rifle|pistol|shoot(ing|out)|murder|kill(s|ing)?|war|soldier|horror|zombie|drug|vape|cigarette|smok(e|ing) a|beer|whisk(e)?y|vodka|casino|gambl\w*|trump|biden|putin|elon|musk|taylor swift|marvel|avengers|spider-?man|batman|superman|iron man|joker|disney|pixar|pok[eé]mon|pikachu|naruto|goku|dragon ball|star wars|jedi|harry potter|ghibli|mario|minecraft|fortnite|transformers|john wick|godzilla|barbie|mickey)\b/i;
const text = (d: any) => `${d.title} ${d.useCase} ${(d.tags || []).join(' ')} ${d.rawCategory || ''}`;
const pool = [...bySrc.values()].filter(
  (d) => !flagged.has(d.videoSrc) && !skip.has(d.videoSrc) && !d.videoSrc.startsWith('/media/') && !lb.isLogoClip(d) && !/\blogo\b/i.test(text(d)) && !UNSUITABLE.test(`${text(d)} ${d.prompt || ''}`),
);

const TABS: Record<string, RegExp> = {
  'commercials': /commercial|advert|\bad\b|brand film|product film|promo/i,
  'ugc-ads': /\bugc\b|review|unboxing|testimonial|influencer|selfie|haul|try.?on|demonstrat|presenter|talking to (the )?camera|holds? (up )?the|vlog|creator|try(ing)? (this|the)|routine/i,
  'ecommerce-products': /product|unboxing|e-?commerce|shop|bottle|packaging|sneaker|watch|jewel|perfume|bag\b|gadget|headphone/i,
  'ugc-creator-ads': /\bugc\b|vlog|creator|grwm|influencer|selfie|podcast|talking|morning routine|daily/i,
  'restaurants-food': /food|restaurant|coffee|burger|pizza|chef|cook|kitchen|recipe|drink|dessert|chocolate|noodle|ramen|bakery|cafe|tea\b|fruit|juice/i,
  'real-estate': /real estate|house|home\b|apartment|villa|interior|architect|room|building|property|living space|garden|loft|mansion|furniture|renovat/i,
  'beauty-skincare-fashion': /beauty|skincare|skin care|makeup|cosmetic|fashion|runway|outfit|dress|hair|lipstick|serum|perfume|jewel|model walk/i,
  'fitness-wellness-coaching': /fitness|gym|workout|yoga|running|runner|athlete|exercise|wellness|meditat|health|coach|training session|boxing|cycling|stretch/i,
  'education-training': /educat|tutorial|lesson|teach|explain|learn|school|class|science|history|how to|documentary|lecture|student|museum|diagram/i,
  'technology-saas-apps': /tech|software|saas|\bapp\b|phone|laptop|robot|\bai\b|futur|interface|dashboard|computer|device|digital|cyber|hologram/i,
  'finance-professional-services': /financ|business|office|corporate|consult|bank|invest|money|meeting|lawyer|professional|startup|entrepreneur|insurance|account|executive|interview|speech|presentation|boardroom|conference|client|advisor|career|laptop|manager/i,
  'entertainment-media-creators': /film|movie|cinematic|anime|animation|music|dance|concert|trailer|comedy|story|game|fantasy|stage|performance/i,
  'automotive': /\bcar\b|cars\b|automotive|vehicle|driving|drive|motorcycle|racing|race|truck|suv|mercedes|bmw|porsche|ferrari|supercar|road/i,
  'travel-hotels-hospitality': /travel|hotel|resort|vacation|beach|city|mountain|tour|trip|destination|airport|flight|island|landscape|hospitality|village|street/i,
  'sports-outdoors': /sport|football|soccer|basketball|tennis|surf|ski|snow|climb|hik|outdoor|skate|bike|swim|athlete|golf|forest|river|camp|fishing/i,
  'business-more': /business|shop|store|service|market|brand|company|work|craft|local|small|team/i,
  'viral-trending': /viral|trend|funny|comedy|meme|asmr|satisfying|transform|pov|challenge|cute|pet|cat\b|dog\b/i,
  'full-library': /./,
  'community': /./,
};

const generated: any = await import(R + 'nicheDemos.generated.ts');
const featured = new Set<string>(Object.values(generated.NICHE_DEMOS as Record<string, any[]>).flat().map((d) => d.videoSrc));
const score = (d: any, tab: string) => {
  const re = new RegExp(TABS[tab].source, 'gi');
  return (
    (onPage[tab]?.includes(d.videoSrc) ? 1000 : 0) +
    Math.min(3, `${d.title} ${d.useCase}`.match(re)?.length ?? 0) * 10 +
    Math.min(3, (d.tags || []).join(' ').match(re)?.length ?? 0) * 4 +
    Math.min(5, String(d.prompt || '').slice(0, 700).match(re)?.length ?? 0) +
    (featured.has(d.videoSrc) ? 3 : 0)
  );
};

const taken = new Set<string>();
const titles = new Set<string>();
const picked: Record<string, any[]> = {};
for (const tab of Object.keys(TABS)) picked[tab] = [];
// tabs take turns, so no tab takes all the good matches first
const ranked: Record<string, any[]> = {};
for (const tab of Object.keys(TABS))
  ranked[tab] = pool.map((d) => [score(d, tab), d] as const).filter(([s]) => s > 0 || tab === 'full-library' || tab === 'community').sort((a, b) => b[0] - a[0]).map(([, d]) => d);
const order = [...Object.keys(TABS).filter((t) => !['business-more', 'viral-trending', 'full-library', 'community'].includes(t)), 'viral-trending', 'business-more', 'full-library', 'community'];
// the tabs with the fewest matches pick first
order.sort((a, b) => Number(['ugc-ads', 'finance-professional-services'].includes(b)) - Number(['ugc-ads', 'finance-professional-services'].includes(a)));
for (let round = 0; round < PER_TAB; round++) {
  for (const tab of order) {
    const next = ranked[tab].find((d) => !taken.has(d.videoSrc) && !titles.has(d.title.trim().toLowerCase()));
    if (!next) continue;
    taken.add(next.videoSrc);
    titles.add(next.title.trim().toLowerCase());
    picked[tab].push({
      slug: next.slug, src: next.videoSrc, title: next.title, useCase: next.useCase || next.category || '',
      tag: next.category || 'Demo', prompt: next.prompt || '', model: next.modelName || next.model || '',
      duration: next.durationLabel || '', aspect: next.aspectRatio || '',
    });
  }
}
writeFileSync(new URL('./gallery-candidates.json', import.meta.url), JSON.stringify(picked));
console.log('pool', pool.length, 'flagged on page', flagged.size);
console.log(Object.entries(picked).map(([t, v]) => `${t}:${v.length}`).join(' '));
