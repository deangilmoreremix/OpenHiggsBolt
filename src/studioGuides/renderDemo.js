// HTML for the studio demo pages (/demos and /demos/<id>), in the same design as the studio guide pages.
import { esc, escP, img, section, topBar, footer, featureCard } from './renderGuide.js';
import { demoHref, demoLength } from './demoPages.js';

const p = (s) => `<p>${esc(s)}</p>`;

const demoTile = (d) =>
  `<a class="sg-tile" href="${esc(demoHref(d.id))}">${img(d.posterSrc, `${d.name} demo`)}<div><strong>${esc(d.name)}</strong><p>${esc(d.tagline)}</p><span class="count">▶ ${demoLength(d.seconds)} demo →</span></div></a>`;

/** One row per feature: a quick comparison before the full write-ups below. */
const featureTable = (features) => `<h3 style="margin:0 0 12px">Features at a glance</h3><div class="sg-scroll" style="margin-bottom:32px"><table class="sg-table"><thead><tr><th>Feature</th><th>What it does</th><th>What you need</th><th>Limits</th></tr></thead><tbody>${features.map((f) => `<tr><td><a href="#feature-${esc(f.id)}"><strong>${esc(f.name)}</strong></a></td><td>${esc(f.definition)}</td><td>${esc(f.inputRequired || 'Nothing extra')}</td><td>${esc(f.restrictions || 'None')}</td></tr>`).join('')}</tbody></table></div>`;

/** Body HTML of one demo page. `groups` and `guideCount` feed the shared footer. */
export function renderDemoHtml(page, guideCount, groups = []) {
  const { demo: d, guide: g } = page;
  const len = demoLength(d.seconds);
  const toc = [];
  const parts = [];
  const add = (id, label, html) => { if (html) { toc.push([id, label]); parts.push(html); } };

  add('overview', 'Overview', section('overview', `What is ${d.name}?`, '',
    `<div class="sg-overview">${page.overview.map(p).join('')}${page.bestFor ? `<p><strong>Best for:</strong> ${esc(page.bestFor)}</p>` : ''}</div>`));

  add('steps', 'The demo, step by step', section('steps', `${d.name} in ${page.videoSteps.length} steps`, 'This is what the recording above shows, in order.',
    `<ol class="sg-steps">${page.videoSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`));

  const promo = page.promo;
  if (promo) {
    add('promo', 'Product video', section('promo', `${d.name} in ${Math.round(promo.seconds)} seconds`, 'A short product video made from real screens with sample data. It has sound effects and no narration.',
      `<figure class="sg-shot-video" style="margin:0"><div class="sg-tour"><video controls preload="none" playsinline poster="${esc(promo.posterSrc)}" src="${esc(promo.videoSrc)}" aria-label="${esc(d.name)} product video"></video></div></figure>`));
  }

  const v = page.deepDive;
  if (v) {
    const vlen = demoLength(v.seconds);
    add('deep-dive', 'Full deep dive', section('deep-dive', `The full ${d.name} deep dive`, `Every control and mode, explained as it is used. ${vlen} with narration.`,
      `<figure id="deep-dive-video" class="sg-shot-video" style="margin:0"><div class="sg-tour"><video controls preload="none" playsinline poster="${esc(v.posterSrc)}" src="${esc(v.videoSrc)}" aria-label="${esc(d.name)} deep dive video"></video><button type="button" class="sg-play" data-keep-fill aria-label="Play the ${esc(d.name)} deep dive, ${vlen}"></button><span class="sg-tour-len">DEEP DIVE · ${vlen}</span></div><figcaption class="sg-cap">A ${vlen} narrated walkthrough of ${esc(d.name)}. Results shown are sample media; ${d.id === 'smartsales' ? 'Free Practice needs no key, and Advanced AI uses your own OpenAI key.' : 'generating your own uses your own MuAPI key.'}</figcaption></figure>`));
  }

  add('deeper', 'Go deeper', page.deeperSteps.length && section('deeper', `Using ${d.name} in full`, 'The demo is a short version. These are the full steps in the real studio.',
    `<ol class="sg-steps">${page.deeperSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`));

  const clips = page.featureVideos || [];
  add('feature-videos', 'Feature videos', clips.length && section('feature-videos', 'Every feature, on video', `${clips.length} short videos made from real screens with sample data. They have sound effects and no narration.`,
    `<div class="sg-grid">${clips.map((f) => `<div class="sg-card"><video controls preload="none" playsinline poster="${esc(f.posterSrc)}" src="${esc(f.videoSrc)}" aria-label="${esc(f.name)} video" style="display:block;width:100%;aspect-ratio:16/9;border-radius:10px;background:#000"></video><h3>${esc(f.name)}</h3><p>${esc(f.what)}</p></div>`).join('')}</div>`));

  add('features', `Features (${page.features.length})`, page.features.length && section('features', `Every ${d.name} feature, explained`,
    `${page.features.length} features, each with what it is, why you would use it, what it needs and its limits.`,
    `${page.keyFeatures.length ? `<ul class="sg-chips" aria-label="Key features" style="margin-bottom:28px">${page.keyFeatures.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}${featureTable(page.features)}${page.features.map((f, i) => featureCard(g, f, i)).join('')}`));

  add('modes', 'Modes', page.modes.length && section('modes', `${d.name} modes`, 'The ways this studio can work, and when to pick each one.',
    `<div class="sg-grid">${page.modes.map((m) => `<div class="sg-card"><h3>${esc(m.mode)}</h3><p>${escP(m.description)}</p>${m.useCase ? `<div class="meta">Best for: ${esc(m.useCase)}</div>` : ''}</div>`).join('')}</div>${page.modelCapabilities ? `<p style="margin-top:20px"><strong>Models:</strong> ${escP(page.modelCapabilities)}</p>` : ''}`));

  add('inputs', 'Inputs', page.inputs.length && section('inputs', `What ${d.name} needs from you`, 'Each input, whether it is required, and when to use it.',
    `<div class="sg-scroll"><table class="sg-table"><thead><tr><th>Input</th><th>Description</th><th>When to use</th><th>Rules</th></tr></thead><tbody>${page.inputs.map((x) => `<tr><td><strong>${esc(x.name)}</strong><br>${x.required ? '<span class="sg-req">Required</span>' : '<span class="sg-opt">Optional</span>'}</td><td>${esc(x.description)}</td><td>${esc(x.whenToUse)}</td><td>${esc(x.restrictions || x.restriction || '')}</td></tr>`).join('')}</tbody></table></div>`));

  add('outputs', 'What you get', page.outputs.length && section('outputs', 'What you get', `What ${d.name} gives you when it finishes.`,
    `<ul class="sg-ul">${page.outputs.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>`));

  add('use-cases', 'Ways to use it', page.useCases.length && section('use-cases', `Ways to use ${d.name}`, 'Real jobs this studio does well, each with the steps to do it.',
    `<div class="sg-grid">${page.useCases.map((u) => `<div class="sg-card"><h3>${esc(u.title)}</h3>${u.description ? p(u.description) : ''}${u.steps.length ? `<ol class="sg-small">${u.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}</div>`).join('')}</div>`));

  add('workflows', 'Example workflows', page.workflows.length && section('workflows', 'Example workflows', 'Start-to-finish routes through the studio.',
    `<div class="sg-grid">${page.workflows.map((w) => `<div class="sg-card"><h3>${esc(w.title)}</h3><ol class="sg-small">${w.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`).join('')}</div>`));

  add('tips', 'Tips', page.tips.length && section('tips', 'Tips for better results', '', `<ul class="sg-ul">${page.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`));

  add('limits', 'Good to know', page.limits.length && section('limits', 'Good to know before you start', 'What can go wrong, and what to do about it.',
    `<div class="sg-table-wrap"><table class="sg-table"><thead><tr><th>Limit</th><th>What happens</th><th>What to do</th></tr></thead><tbody>${page.limits.map((l) => `<tr><td>${esc(l.limitation)}</td><td>${esc(l.impact)}</td><td>${esc(l.workaround)}</td></tr>`).join('')}</tbody></table></div>`));

  add('glossary', 'Glossary', page.glossary.length && section('glossary', 'Terms used in this studio', 'Plain-language meanings for the words you will see.',
    `<dl class="sg-gloss">${page.glossary.map((t) => `<div><dt>${esc(t.term)}</dt><dd>${esc(t.definition)}</dd></div>`).join('')}</dl>`));

  add('faq', 'FAQ', page.faqs.length && section('faq', 'Frequently asked questions', '',
    `<div class="sg-faq">${page.faqs.map((q) => `<details><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('')}</div>`));

  add('more', 'More demos', page.moreDemos.length && section('more', 'More studio demos', 'Watch what the other studios do.',
    `<div class="sg-rel">${page.moreDemos.map(demoTile).join('')}</div>`));

  const guideLink = page.guideHref ? `<a class="sg-btn ghost" href="${esc(page.guideHref)}">Read the full guide</a>` : '';
  return `<div class="sg" data-demo="${esc(d.id)}">${topBar()}<main class="sg-wrap">
  <nav class="sg-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/demos/">Studio demos</a> / <span aria-current="page">${esc(d.name)}</span></nav>
  <section class="sg-hero"><div>
    <span class="sg-eyebrow">${esc(d.category)} · Studio demo</span>
    <h1>${esc(d.name)} <em>Demo</em></h1>
    <p class="sg-tag">${esc(d.tagline)}</p>
    <p class="sg-lead">${esc(d.summary)}</p>
    <div class="sg-cta"><a class="sg-btn primary" href="${esc(d.href)}">Open ${esc(d.name)} →</a><a class="sg-btn ghost" href="#demo-video"><span aria-hidden="true">▶</span> Watch the demo · ${len}</a>${page.deepDive ? `<a class="sg-btn ghost" href="#deep-dive"><span aria-hidden="true">▶</span> Full deep dive · ${demoLength(page.deepDive.seconds)}</a>` : ''}${guideLink}</div>
  </div><figure id="demo-video" class="sg-shot-video" style="margin:0;scroll-margin-top:80px"><div class="sg-tour"><video controls preload="none" playsinline poster="${esc(d.posterSrc)}" src="${esc(d.videoSrc)}" aria-label="${esc(d.name)} demo video"></video><button type="button" class="sg-play" data-keep-fill aria-label="Play the ${esc(d.name)} demo, ${len}"></button><span class="sg-tour-len">VIDEO · ${len}</span></div><figcaption class="sg-cap">A ${len} screen recording of ${esc(d.name)}. Results shown are sample media.</figcaption></figure></section>
  <nav class="sg-toc" aria-label="On this page"><strong>On this page</strong><ul>${toc.map(([id, l]) => `<li><a href="#${id}">${esc(l)}</a></li>`).join('')}</ul></nav>
  ${parts.join('')}
  <div class="sg-band"><h2>Try ${esc(d.name)} yourself</h2><p>Open the studio and make your own, or browse the demos for all the other studios.</p>
  <div class="sg-cta"><a class="sg-btn primary" href="${esc(d.href)}">Open ${esc(d.name)}</a><a class="sg-btn ghost" href="/demos/">All studio demos</a></div></div>
  </main>${footer(guideCount, groups)}</div>`;
}

/** Body HTML of the demos hub: every studio demo, grouped by category. */
export function renderDemosHubHtml(groups, total, guideCount, guideGroups = []) {
  return `<div class="sg" data-demo="hub">${topBar()}<main class="sg-wrap">
  <nav class="sg-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">Studio demos</span></nav>
  <section class="sg-hero" style="grid-template-columns:1fr"><div>
    <span class="sg-eyebrow">Studio demos</span>
    <h1>Watch each studio <em>in action</em></h1>
    <p class="sg-lead">${total} short screen recordings, one for each studio. Every demo page adds the steps, example workflows, tips and answers to common questions.</p>
    <div class="sg-cta"><a class="sg-btn primary" href="/studio">Open the app</a><a class="sg-btn ghost" href="/studios/">Browse the feature guides</a></div>
  </div></section>
  <nav class="sg-toc" aria-label="Categories"><strong>Categories</strong><ul>${groups.map((c) => `<li><a href="#demos-${esc(c.id.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}">${esc(c.title)}</a></li>`).join('')}</ul></nav>
  ${groups.map((c) => `<section class="sg-cat" id="demos-${esc(c.id.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}"><h2>${esc(c.title)}</h2><div class="sg-rel">${c.demos.map(demoTile).join('')}</div></section>`).join('')}
  </main>${footer(guideCount, guideGroups)}</div>`;
}
