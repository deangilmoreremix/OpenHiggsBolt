// HTML for the public studio guide pages. Pure string functions (no DOM) so the pages are fully server-rendered.
// Everything from the knowledge base goes through esc(); slugs and routes are URL-safe by construction (tested).
import { GUIDES, GUIDES_BY_CATEGORY, SITE_NAME, relatedGuides, type Guide } from '@/data/studioGuides';

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const guideHref = (slug: string) => esc(`/studios/${encodeURIComponent(slug)}`);
const len = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// SmartVideo GO palette: near-black panels, cyan primary, violet secondary (same as the app and landing page).
export const GUIDE_CSS = `
.sg{--bg:#030303;--panel:#0a0a0a;--panel2:#111;--line:rgba(255,255,255,.08);--text:#e8eaef;--mute:#9aa1ae;--accent:#22d3ee;--accent2:#06b6d4;--violet:#a855f7;--pink:#f0abfc;
  background:radial-gradient(900px 420px at 12% -6%,rgba(34,211,238,.10),transparent 60%),radial-gradient(800px 380px at 92% 4%,rgba(168,85,247,.10),transparent 60%),var(--bg);
  color:var(--text);min-height:100vh;font-family:var(--font-inter),Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;line-height:1.6;-webkit-font-smoothing:antialiased}
.sg *{box-sizing:border-box}.sg a{color:inherit}
.sg-wrap{max-width:1180px;margin:0 auto;padding:0 20px}
.sg-top{position:sticky;top:0;z-index:20;background:rgba(3,3,3,.88);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.sg-top .sg-wrap{display:flex;align-items:center;gap:16px;height:60px}
.sg-logo{font-weight:800;text-decoration:none;letter-spacing:-.01em;white-space:nowrap}
.sg-logo span{background:linear-gradient(90deg,var(--accent),var(--violet));-webkit-background-clip:text;background-clip:text;color:transparent}
.sg-top nav{margin-left:auto;display:flex;gap:6px;align-items:center}
.sg-top nav a{text-decoration:none;color:var(--mute);font-size:14px;padding:6px 10px;border-radius:8px;white-space:nowrap}
.sg-top nav a:hover{color:var(--text)}
.sg-btn{display:inline-flex;align-items:center;gap:8px;text-decoration:none;font-weight:700;border-radius:12px;padding:12px 20px;font-size:15px;border:1px solid transparent;transition:.2s}
.sg-btn.primary{background:linear-gradient(90deg,var(--accent),#38bdf8);color:#031014 !important}
.sg-btn.primary:hover{box-shadow:0 0 24px rgba(34,211,238,.45)}
.sg-btn.ghost{border-color:rgba(34,211,238,.45);color:#d9f9ff !important}
.sg-btn.ghost:hover{background:rgba(34,211,238,.1)}
.sg-top .sg-btn{padding:8px 14px;font-size:14px}
.sg-crumbs{font-size:13px;color:var(--mute);padding:20px 0 0}
.sg-crumbs a{text-decoration:none;color:var(--mute)}.sg-crumbs a:hover{color:var(--accent)}
.sg-hero{display:grid;grid-template-columns:1.05fr 1fr;gap:40px;align-items:center;padding:28px 0 48px}
.sg-eyebrow{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);border:1px solid rgba(34,211,238,.3);background:rgba(34,211,238,.08);padding:5px 12px;border-radius:999px;margin-bottom:16px}
.sg h1{font-size:clamp(32px,5vw,54px);line-height:1.08;margin:0 0 16px;font-weight:900;letter-spacing:-.02em}
.sg h1 em{font-style:normal;background:linear-gradient(90deg,var(--accent),var(--violet));-webkit-background-clip:text;background-clip:text;color:transparent}
.sg-tag{font-size:20px;font-weight:600;margin:0 0 12px}
.sg-lead{font-size:18px;color:#c7cbd3;margin:0 0 14px}
.sg-best{font-size:15px;color:var(--mute);margin:0 0 24px}
.sg-cta{display:flex;flex-wrap:wrap;gap:12px}
.sg-shot{border-radius:16px;overflow:hidden;border:1px solid var(--line);background:var(--panel);box-shadow:0 20px 60px rgba(0,0,0,.55),0 0 0 1px rgba(34,211,238,.06)}
.sg-shot img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:top center}
.sg-toc{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:16px 20px;margin:0 0 48px}
.sg-toc strong{display:block;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);margin-bottom:8px}
.sg-toc ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.sg-toc a{display:inline-block;text-decoration:none;font-size:14px;padding:5px 12px;border-radius:999px;background:var(--panel2);border:1px solid var(--line)}
.sg-toc a:hover{border-color:var(--accent);color:var(--accent)}
.sg-sec{padding:0 0 56px;scroll-margin-top:80px}
.sg h2{font-size:clamp(24px,3.2vw,34px);margin:0 0 8px;font-weight:800;letter-spacing:-.01em}
.sg-sub{color:var(--mute);margin:0 0 28px;max-width:760px}
.sg h3{font-size:20px;margin:0 0 10px;font-weight:700}
.sg-tour{position:relative;max-width:960px}
.sg-tour video{display:block;width:100%;max-width:960px;aspect-ratio:16/9;border-radius:16px;border:1px solid var(--line);background:#000;box-shadow:0 20px 60px rgba(0,0,0,.55)}
.sg-tour-len{position:absolute;left:16px;top:16px;padding:6px 12px;border-radius:999px;background:rgba(3,3,3,.82);border:1px solid rgba(34,211,238,.45);color:#d9f9ff;font-size:13px;font-weight:700;letter-spacing:.04em;pointer-events:none}
.sg-note{border:1px solid rgba(245,158,11,.4);background:rgba(245,158,11,.08);border-radius:12px;padding:12px 16px;margin:16px 0 0;font-size:14px;max-width:960px}
.sg-overview p{color:#c7cbd3;max-width:860px}
.sg-chips{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0 0;padding:0;list-style:none}
.sg-chips li{font-size:13px;padding:6px 12px;border-radius:10px;background:var(--panel2);border:1px solid var(--line);color:#d4d7de}
.sg-feature{padding:26px 28px;border:1px solid var(--line);background:var(--panel);border-radius:18px;margin:0 0 16px;scroll-margin-top:80px}
.sg-feature .sg-num{font-size:12px;font-weight:800;color:var(--accent);letter-spacing:.12em}
.sg-def{color:#d4d7de;margin:0 0 16px;max-width:860px}
.sg-dl{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.sg-dl div{border-left:2px solid var(--line);padding-left:12px}
.sg-dl dt{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.sg-dl dd{margin:2px 0 0;font-size:15px;color:#d4d7de}
.sg-dl .why{border-color:var(--accent2)}.sg-dl .need{border-color:var(--violet)}.sg-dl .limit{border-color:#f59e0b}
.sg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px}
.sg-card{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:20px}
.sg-card p{margin:0;color:#c7cbd3;font-size:15px}
.sg-card .meta{font-size:13px;color:var(--mute);margin-top:8px}
.sg-steps{counter-reset:s;list-style:none;margin:0;padding:0;display:grid;gap:12px;max-width:860px}
.sg-steps li{counter-increment:s;position:relative;padding:14px 16px 14px 56px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}
.sg-steps li::before{content:counter(s);position:absolute;left:14px;top:12px;width:28px;height:28px;border-radius:50%;background:rgba(34,211,238,.15);color:var(--accent);font-weight:800;display:grid;place-items:center;font-size:14px}
.sg-small{list-style:decimal;margin:8px 0 0 18px;padding:0;color:#c7cbd3;font-size:14px}
.sg-ul{margin:0;padding:0 0 0 20px;color:#c7cbd3;display:grid;gap:6px;max-width:860px}
.sg-table{width:100%;border-collapse:collapse;font-size:14px;border:1px solid var(--line)}
.sg-table th,.sg-table td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}
.sg-table th{background:var(--panel2);font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.sg-table td{color:#d4d7de}
.sg-req{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(34,211,238,.15);color:var(--accent);white-space:nowrap}
.sg-opt{font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--panel2);color:var(--mute);white-space:nowrap}
.sg-scroll{overflow-x:auto}
.sg-gloss{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px;margin:0}
.sg-gloss div{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:14px 16px}
.sg-gloss dt{font-weight:700}.sg-gloss dd{margin:4px 0 0;color:#c7cbd3;font-size:14px}
.sg-faq details{border:1px solid var(--line);background:var(--panel);border-radius:12px;margin:0 0 10px;max-width:900px}
.sg-faq summary{cursor:pointer;padding:16px 18px;font-weight:600;list-style:none}
.sg-faq summary::-webkit-details-marker{display:none}
.sg-faq summary::after{content:'+';float:right;color:var(--accent);font-weight:800}
.sg-faq details[open] summary::after{content:'–'}
.sg-faq details p{margin:0;padding:0 18px 16px;color:#c7cbd3}
.sg-rel{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px}
.sg-tile{display:block;text-decoration:none;border:1px solid var(--line);background:var(--panel);border-radius:14px;overflow:hidden;transition:.2s}
.sg-tile:hover{border-color:rgba(34,211,238,.6);transform:translateY(-2px)}
.sg-tile img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:var(--panel2)}
.sg-tile div{padding:14px 16px}
.sg-tile strong{display:block;margin-bottom:4px}
.sg-tile p{margin:0;font-size:14px;color:var(--mute)}
.sg-tile .count{display:inline-block;margin-top:10px;font-size:12px;color:var(--accent);font-weight:700}
.sg-band{border:1px solid rgba(34,211,238,.3);background:linear-gradient(135deg,rgba(34,211,238,.10),rgba(168,85,247,.10),rgba(255,255,255,.02));border-radius:22px;padding:40px;text-align:center;margin:0 0 56px}
.sg-band p{color:#c7cbd3;max-width:640px;margin:8px auto 20px}
.sg-band .sg-cta{justify-content:center}
.sg-foot{border-top:1px solid var(--line);padding:28px 0 40px;font-size:13px;color:var(--mute)}
.sg-foot .sg-wrap{display:flex;flex-wrap:wrap;gap:12px 20px;justify-content:space-between}
.sg-foot nav{display:flex;flex-wrap:wrap;gap:14px}
.sg-foot a{text-decoration:none;color:var(--mute)}.sg-foot a:hover{color:var(--accent)}
.sg-cat{margin:0 0 48px;scroll-margin-top:80px}
@media(max-width:860px){.sg-hero{grid-template-columns:1fr}.sg-top nav a.sg-hide{display:none}.sg-band{padding:28px 20px}}
@media(prefers-reduced-motion:reduce){.sg *{transition:none !important}}
`;

const header = () => `<header class="sg-top"><div class="sg-wrap"><a class="sg-logo" href="/">${esc(SITE_NAME.replace(' GO', ''))} <span>GO</span></a>
<nav aria-label="Main"><a class="sg-hide" href="/studios">All studio guides</a><a class="sg-hide" href="/how-to-create">How to create</a><a class="sg-btn primary" href="/sign-up">Get started</a></nav></div></header>`;

const footer = (total: number) => `<footer class="sg-foot"><div class="sg-wrap"><span>© ${esc(SITE_NAME)} · ${total} studio guides</span>
<nav aria-label="Footer"><a href="/studios">All guides</a><a href="/how-to-create">How to create</a><a href="/">Home</a><a href="/sign-in">Sign in</a></nav></div></footer>`;

const list = (items: string[], cls = 'sg-ul') => (items.length ? `<ul class="${cls}">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '');
const section = (id: string, title: string, sub: string, body: string) =>
  body ? `<section class="sg-sec" id="${id}"><h2>${esc(title)}</h2>${sub ? `<p class="sg-sub">${esc(sub)}</p>` : ''}${body}</section>` : '';

function video(g: Guide) {
  if (!g.video) return '';
  const v = g.video;
  return `<div class="sg-tour"><video controls preload="none" playsinline poster="${esc(v.poster)}" aria-label="${esc(g.name)} video guide"><source src="${esc(v.src)}" type="video/mp4"></video>${v.seconds ? `<span class="sg-tour-len">${len(v.seconds)}</span>` : ''}</div>
<p class="sg-note">The clips in this video use sample media: generation is mocked in the recording, so results shown are examples.</p>`;
}

export function renderGuideHtml(g: Guide, total: number = GUIDES.length): string {
  const toc = [
    g.video && ['video', 'Video guide'], ['overview', 'Overview'], g.features.length && ['features', 'Features'],
    (g.steps.length || g.gettingStarted.length) && ['how-to', 'How to use it'], g.inputs.length && ['inputs', 'Inputs'], g.modes.length && ['modes', 'Modes'],
    g.outputs.length && ['outputs', 'Outputs'], g.limitations.length && ['limits', 'Limits'], (g.useCases.length || g.workflows.length) && ['use-cases', 'Use cases'],
    g.problems.length && ['problems', 'Troubleshooting'], g.tips.length && ['tips', 'Tips'], g.faqs.length && ['faq', 'FAQ'], g.glossary.length && ['glossary', 'Glossary'],
  ].filter(Boolean) as [string, string][];
  const rel = relatedGuides(g);
  const openHref = esc(g.route);

  const features = g.features.map((f, i) => `<article class="sg-feature" id="feature-${esc(f.id)}"><span class="sg-num">FEATURE ${String(i + 1).padStart(2, '0')}</span><h3>${esc(f.name)}</h3>
<p class="sg-def">${esc(f.definition)}</p><dl class="sg-dl">${f.whyToUse ? `<div class="why"><dt>Why use it</dt><dd>${esc(f.whyToUse)}</dd></div>` : ''}${f.inputRequired ? `<div class="need"><dt>What you need</dt><dd>${esc(f.inputRequired)}</dd></div>` : ''}${f.restrictions ? `<div class="limit"><dt>Limits</dt><dd>${esc(f.restrictions)}</dd></div>` : ''}</dl></article>`).join('');

  const how = `${g.gettingStarted.length ? `<h3>Getting started</h3><ol class="sg-steps">${g.gettingStarted.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}${g.steps.length ? `<h3 style="margin-top:28px">Step by step</h3><ol class="sg-steps">${g.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}`;

  const inputs = g.inputs.length ? `<div class="sg-scroll"><table class="sg-table"><thead><tr><th>Input</th><th>What it is</th><th>When to use</th><th>Limits</th></tr></thead><tbody>${g.inputs.map((x: any) => `<tr><td><strong>${esc(x.name)}</strong> <span class="${x.required ? 'sg-req' : 'sg-opt'}">${x.required ? 'Required' : 'Optional'}</span></td><td>${esc(x.description)}</td><td>${esc(x.whenToUse)}</td><td>${esc(x.restrictions)}</td></tr>`).join('')}</tbody></table></div>` : '';

  const modes = g.modes.length ? `<div class="sg-grid">${g.modes.map((m: any) => `<div class="sg-card"><h3>${esc(m.mode)}</h3><p>${esc(m.description || m.explanation)}</p>${m.useCase ? `<p class="meta">Use it for: ${esc(m.useCase)}</p>` : ''}</div>`).join('')}</div>` : '';

  const limits = g.limitations.length ? `<div class="sg-grid">${g.limitations.map((l: any) => `<div class="sg-card"><h3>${esc(l.limitation)}</h3>${l.impact ? `<p>${esc(l.impact)}</p>` : ''}${l.workaround ? `<p class="meta">What to do: ${esc(l.workaround)}</p>` : ''}</div>`).join('')}</div>` : '';

  const useCases = `${g.useCases.length ? `<div class="sg-grid">${g.useCases.map((u: any) => `<div class="sg-card"><h3>${esc(u.title)}</h3>${u.description ? `<p>${esc(u.description)}</p>` : ''}${Array.isArray(u.steps) && u.steps.length ? `<ol class="sg-small">${u.steps.map((s: string) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}</div>`).join('')}</div>` : ''}${g.workflows.length ? `<h3 style="margin:32px 0 12px">Example workflows</h3><div class="sg-grid">${g.workflows.map((w: any) => `<div class="sg-card"><h3>${esc(w.title)}</h3>${Array.isArray(w.steps) && w.steps.length ? `<ol class="sg-small">${w.steps.map((s: string) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}</div>`).join('')}</div>` : ''}`;

  const problems = g.problems.length ? `<div class="sg-grid">${g.problems.map((p: any) => `<div class="sg-card"><h3>${esc(p.problem)}</h3>${p.whyItHappens ? `<p>${esc(p.whyItHappens)}</p>` : ''}${p.howToFix ? `<p class="meta">Fix: ${esc(p.howToFix)}</p>` : ''}</div>`).join('')}</div>` : '';

  const faqs = g.faqs.length ? `<div class="sg-faq">${g.faqs.map((q: any) => `<details><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('')}</div>` : '';
  const gloss = g.glossary.length ? `<dl class="sg-gloss">${g.glossary.map((x) => `<div><dt>${esc(x.term)}</dt><dd>${esc(x.definition)}</dd></div>`).join('')}</dl>` : '';
  const related = rel.length ? `<div class="sg-rel">${rel.map((r) => `<a class="sg-tile" href="${guideHref(r.guide.slug)}"><img src="${esc(r.guide.poster)}" alt="" loading="lazy"><div><strong>${esc(r.guide.name)}</strong><p>${esc(r.why || r.guide.tagline)}</p>${r.whenToMove ? `<span class="count">${esc(r.whenToMove)}</span>` : ''}</div></a>`).join('')}</div>` : '';

  const body = `<div class="sg">${header()}<main class="sg-wrap">
<nav class="sg-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/studios">Studio guides</a> / ${esc(g.name)}</nav>
<div class="sg-hero"><div><span class="sg-eyebrow">${esc(g.category)}</span><h1><em>${esc(g.name)}</em> guide</h1>
${g.tagline ? `<p class="sg-tag">${esc(g.tagline)}</p>` : ''}<p class="sg-lead">${esc(g.shortDescription)}</p>${g.bestFor ? `<p class="sg-best"><strong>Best for:</strong> ${esc(g.bestFor)}</p>` : ''}
<div class="sg-cta"><a class="sg-btn primary" href="${openHref}">Open ${esc(g.name)}</a>${g.video ? '<a class="sg-btn ghost" href="#video">Watch the video</a>' : ''}</div></div>
<div class="sg-shot"><img src="${esc(g.poster)}" alt="${esc(g.name)} in SmartVideo GO" width="1280" height="800" fetchpriority="high"></div></div>
<nav class="sg-toc" aria-label="On this page"><strong>On this page</strong><ul>${toc.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ul></nav>
${section('video', `${g.name} video guide`, 'A full screen session that uses every control while explaining it.', video(g))}
<section class="sg-sec sg-overview" id="overview"><h2>What is ${esc(g.name)}?</h2><p>${esc(g.fullDescription || g.description)}</p>
${g.keyFeatures.length ? `<ul class="sg-chips">${g.keyFeatures.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}${g.whenToUse.length ? `<h3 style="margin-top:28px">When to use it</h3>${list(g.whenToUse)}` : ''}</section>
${section('features', `${g.name} features`, `Every feature of ${g.name}, what it is for and what it needs.`, features)}
${section('how-to', `How to use ${g.name}`, '', how)}
${section('inputs', 'Inputs', 'What you give the studio.', inputs)}
${section('modes', 'Modes', '', modes)}
${section('outputs', 'What you get', '', list(g.outputs))}
${section('limits', 'Limits to know about', '', limits)}
${section('use-cases', 'Use cases and workflows', '', useCases)}
${section('problems', 'Troubleshooting', 'Common problems and how to fix them.', problems)}
${section('tips', 'Tips and best practices', '', list(g.tips))}
${section('faq', `${g.name} FAQ`, '', faqs)}
${section('glossary', 'Glossary', '', gloss)}
${section('related', 'Related studios', 'Where to go next.', related)}
<div class="sg-band"><h2>Try ${esc(g.name)}</h2><p>${esc(g.shortDescription)}</p><div class="sg-cta"><a class="sg-btn primary" href="${openHref}">Open ${esc(g.name)}</a><a class="sg-btn ghost" href="/studios">Browse all studio guides</a></div></div>
</main>${footer(total)}</div>`;
  return body;
}

export function renderHubHtml(): string {
  const total = GUIDES.length;
  const cats = GUIDES_BY_CATEGORY.map((c) => `<section class="sg-cat" id="${esc(c.id.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}"><h2>${esc(c.id)}</h2><p class="sg-sub">${esc(c.blurb)}</p><div class="sg-rel">${c.guides
    .map((g) => `<a class="sg-tile" href="${guideHref(g.slug)}"><img src="${esc(g.poster)}" alt="" loading="lazy"><div><strong>${esc(g.name)}</strong><p>${esc(g.tagline || g.shortDescription)}</p><span class="count">${g.features.length} feature${g.features.length === 1 ? '' : 's'}${g.video?.seconds ? ` · ${len(g.video.seconds)} video` : ''}</span></div></a>`)
    .join('')}</div></section>`).join('');
  return `<div class="sg">${header()}<main class="sg-wrap">
<nav class="sg-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / Studio guides</nav>
<div style="padding:28px 0 36px"><span class="sg-eyebrow">${total} studio guides</span><h1><em>${esc(SITE_NAME)}</em> studio guides</h1>
<p class="sg-lead" style="max-width:760px">A guide for every studio: what each feature does, what it needs, how to use it step by step, plus a full video walkthrough.</p>
<div class="sg-cta"><a class="sg-btn primary" href="/sign-up">Get started</a><a class="sg-btn ghost" href="/how-to-create">Watch the how-to videos</a></div></div>
${cats}</main>${footer(total)}</div>`;
}

const ORIGIN = (o: string) => o.replace(/\/$/, '');
export function guideJsonLd(g: Guide | null, origin: string) {
  const o = ORIGIN(origin);
  if (!g) return [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${SITE_NAME} studio guides`, url: `${o}/studios` }];
  const url = `${o}/studios/${g.slug}`;
  const ld: Record<string, unknown>[] = [
    { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: g.name, applicationCategory: 'MultimediaApplication', operatingSystem: 'Web', description: g.seo.description, url },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home', item: `${o}/` }, { name: 'Studio guides', item: `${o}/studios` }, { name: g.name, item: url }].map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) },
  ];
  if (g.faqs.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faqs.map((q: any) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) });
  if (g.video) ld.push({ '@context': 'https://schema.org', '@type': 'VideoObject', name: `${g.name} video guide`, description: g.seo.description, thumbnailUrl: `${o}${g.video.poster}`, contentUrl: `${o}${g.video.src}`, ...(g.video.seconds ? { duration: `PT${Math.floor(g.video.seconds / 60)}M${Math.round(g.video.seconds % 60)}S` } : {}) });
  return ld;
}
// `</` inside JSON-LD would end the script tag early.
export const jsonLdScript = (ld: unknown) => JSON.stringify(ld).replace(/</g, '\\u003c');
