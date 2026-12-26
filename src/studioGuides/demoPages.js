// Page model for the studio demo pages (/demos and /demos/<id>). Pure JS, no browser or build-only APIs.
//
// A demo (src/data/studioDemos.ts) is a short screen recording plus three lines of copy. The page grows it into
// a full write-up using the studio's own guide (src/data/askKb/<studio>.json), so every statement on a demo page
// comes from the same source as the guide and cannot drift from it.

export const DEMO_SITE_PATH = '/demos';

// Demo id -> studio guide id, where they differ.
const GUIDE_ID_FOR_DEMO = { skills: 'recipes', 'caption-studio': 'clipping', personalization: 'video-outreach' };

const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const first = (list, n) => arr(list).slice(0, n);

/** Split a long text on its blank lines into paragraphs. */
export function paragraphs(s) {
  return text(s).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

export const demoHref = (id) => `${DEMO_SITE_PATH}/${encodeURIComponent(id)}/`;

export const demoLength = (sec) => `${Math.floor((sec || 0) / 60)}:${String(Math.round(sec || 0) % 60).padStart(2, '0')}`;

/**
 * Everything one demo page shows.
 * @param demo      a STUDIO_DEMOS entry
 * @param guide     the matching studio guide (from loadGuides), or undefined
 * @param allDemos  every STUDIO_DEMOS entry (for "more demos like this")
 */
export function buildDemoPage(demo, guide, allDemos) {
  const g = guide || null;
  const outputs = g ? [...g.outputs, ...arr(g.outputDetails).map((o) => o && o.description).filter(Boolean)] : [];
  const more = allDemos.filter((d) => d.id !== demo.id);
  const sameCategory = more.filter((d) => d.category === demo.category);
  const others = more.filter((d) => d.category !== demo.category);
  return {
    demo,
    guide: g,
    guideHref: g ? `/studios/${encodeURIComponent(g.slug)}/` : '',
    overview: g ? paragraphs(g.fullDescription || g.description) : [demo.summary],
    bestFor: g ? text(g.bestFor) : '',
    // The three steps shown in the video, then the studio's own fuller steps for going deeper.
    videoSteps: [...demo.steps],
    deeperSteps: g ? first(g.steps, 8) : [],
    // Feature content: every feature the studio has, with its definition, why to use it, what it needs and its limits.
    keyFeatures: g ? arr(g.keyFeatures).filter((k) => k && k.length <= 200) : [],
    features: g ? arr(g.features).filter((f) => f && f.name && f.definition) : [],
    modes: g ? arr(g.modes) : [],
    inputs: g ? arr(g.inputs) : [],
    modelCapabilities: g ? text(g.modelCapabilities) : '',
    glossary: g ? arr(g.glossary).filter((t) => t && t.term && t.definition) : [],
    outputs: [...new Set(outputs)].slice(0, 8),
    useCases: g ? first(g.useCases, 4).map((u) => ({ title: u.title, description: u.description || '', steps: first(u.steps, 5) })) : [],
    workflows: g ? first(g.workflows, 3).map((w) => ({ title: w.title, steps: first(w.steps, 6) })) : [],
    tips: g ? first(g.tips, 6) : [],
    limits: g ? first(g.limitations, 4).map((l) => ({ limitation: l.limitation, impact: l.impact || '', workaround: l.workaround || '' })) : [],
    faqs: g ? first(g.faqs, 5) : [],
    moreDemos: [...sameCategory, ...others].slice(0, 6),
  };
}

/** Demos grouped for the hub, in the order of `categories`. */
export function groupDemos(demos, categories) {
  return categories.map((c) => ({ id: c, title: c, demos: demos.filter((d) => d.category === c) })).filter((c) => c.demos.length);
}

/** Head metadata for a demo page. */
export function demoHead(page, origin) {
  const o = String(origin || '').replace(/\/$/, '');
  const d = page.demo;
  const url = `${o}${demoHref(d.id)}`;
  const description = `${d.summary} Watch a ${demoLength(d.seconds)} demo of ${d.name}, then follow the steps and tips.`.slice(0, 300);
  return {
    title: `${d.name} Demo: ${d.tagline} | SmartVideo GO`,
    description,
    canonical: url,
    image: `${o}${d.posterSrc}`,
    jsonLd: [
      {
        '@context': 'https://schema.org', '@type': 'VideoObject', name: `${d.name} demo`, description: d.summary,
        thumbnailUrl: `${o}${d.posterSrc}`, uploadDate: '2026-12-01', duration: `PT${Math.floor(d.seconds / 60)}M${Math.round(d.seconds) % 60}S`,
        contentUrl: `${o}${d.videoSrc}`, embedUrl: url, inLanguage: 'en',
      },
      ...(page.deepDive ? [{
        '@context': 'https://schema.org', '@type': 'VideoObject', name: `${d.name} deep dive`, description: `A narrated walkthrough of every control in ${d.name}.`,
        thumbnailUrl: `${o}${page.deepDive.posterSrc}`, uploadDate: '2026-12-17', duration: `PT${Math.floor(page.deepDive.seconds / 60)}M${Math.round(page.deepDive.seconds) % 60}S`,
        contentUrl: `${o}${page.deepDive.videoSrc}`, embedUrl: `${url}#deep-dive`, inLanguage: 'en',
      }] : []),
      ...(page.faqs.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: page.faqs.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }] : []),
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${o}/` },
        { '@type': 'ListItem', position: 2, name: 'Studio demos', item: `${o}${DEMO_SITE_PATH}/` },
        { '@type': 'ListItem', position: 3, name: `${d.name} demo`, item: url }] },
    ],
  };
}

export { GUIDE_ID_FOR_DEMO };
