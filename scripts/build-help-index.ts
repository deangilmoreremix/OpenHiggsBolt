/**
 * Builds src/data/helpIndex.json — the searchable knowledge for the
 * "Ask GO AI" help agent. Run: npx tsx scripts/build-help-index.ts
 *
 * Sources (all real content already in the repo; nothing is invented here):
 *   - src/data/studioKnowledgeBase.json       -> kind "studio"   (url = real studio route, guideUrl = Academy "Create with" guide)
 *   - src/data/askKb/*.json                   -> kind "studio"   (per-feature and advanced-feature directions: how to use each feature)
 *   - src/content/academy/** /*.md            -> kind "academy"  (url = /academy?track=T&lesson=SLUG deep link)
 *   - src/content/resellerAcademy             -> kind "reseller" (url = /academy/reseller/launch?lesson=ID)
 *   - src/data/resellerAppFacts.json          -> kind "app"      (url = /academy/reseller/apps/ID)
 *   - studio tab directory                    -> kind "studio"   (so every studio can be pointed to)
 *
 * Secrets are never indexed: app facts hold variable NAMES only, and any chunk
 * text matching a credential pattern fails the build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULES } from '../src/content/resellerAcademy';
import { STUDIO_INTENTS, TRACK_INTENTS, RESELLER_MODULE_INTENTS } from '../src/data/helpIntents';
import { deepDiveForStudio } from '../src/data/studioDeepDives';
import { buildGuides } from '../src/studioGuides/studioGuides.core.js';
import { ACADEMY_STUDIO_GUIDES, academyStudioUrl, academyTrackUrl, getStudioGuide } from '../src/data/academyStudioGuides';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

export interface HelpChunk {
  id: string;
  kind: 'studio' | 'academy' | 'reseller' | 'app';
  studioId: string | null;
  title: string;
  url: string;
  /** For studio chunks: the Academy "Create with <studio>" guide. */
  guideUrl?: string;
  phrases?: string[];
  text: string;
}

const MAX_CHARS = 1400;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const chunks: HelpChunk[] = [];
const push = (c: Omit<HelpChunk, 'text'> & { text: string }) => {
  const text = c.text.replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
  if (text.length < 40) return;
  chunks.push({ ...c, text });
};

/** Render any JSON value as readable text lines. */
function render(v: unknown, label?: string): string {
  if (v == null) return '';
  if (typeof v === 'string') return label ? `${label}: ${v}` : v;
  if (typeof v === 'number' || typeof v === 'boolean') return label ? `${label}: ${v}` : String(v);
  if (Array.isArray(v)) {
    const items = v.map((x) => render(x)).filter(Boolean);
    return (label ? `${label}:\n` : '') + items.map((i) => `- ${i.replace(/\n/g, '; ')}`).join('\n');
  }
  if (typeof v === 'object') {
    const parts = Object.entries(v as Record<string, unknown>).map(([k, x]) => render(x, k)).filter(Boolean);
    return (label ? `${label}: ` : '') + parts.join(' | ');
  }
  return '';
}

/** Split long text on paragraph boundaries into <= MAX_CHARS pieces. */
function split(text: string): string[] {
  if (text.length <= MAX_CHARS) return [text];
  const out: string[] = [];
  let cur = '';
  for (const para of text.split(/\n{1,2}/)) {
    if ((cur + '\n' + para).length > MAX_CHARS && cur) { out.push(cur); cur = para; } else cur = cur ? `${cur}\n${para}` : para;
  }
  if (cur) out.push(cur);
  return out;
}

/* ------------------------------ studios ------------------------------ */
const STUDIO_GROUPS: [string, string[]][] = [
  ['Overview', ['description', 'shortDescription', 'fullDescription', 'bestFor', 'whenToUse', 'whenToUseAnother', 'businessValue']],
  ['How to use', ['howToUse', 'howToSteps', 'gettingStarted', 'tips', 'bestPractices']],
  ['Features', ['keyFeatures', 'featureExplanations', 'advancedFeatures', 'advancedFeatureExplanations', 'generationModes', 'modeExplanations', 'modelCapabilities', 'modelExplanations']],
  ['Inputs and outputs', ['inputs', 'requiredInputs', 'optionalInputs', 'inputDetails', 'outputs', 'outputDetails']],
  ['Problems and limits', ['troubleshooting', 'troubleshootingSteps', 'commonProblems', 'limitations', 'limitationDetails', 'faqs']],
  ['Workflows and use cases', ['exampleWorkflows', 'useCases', 'targetCustomers', 'contentTypes', 'relatedStudioGuidance', 'academyGuidance']],
];
const kb = JSON.parse(rd('src/data/studioKnowledgeBase.json')).studios as Record<string, unknown>[];
const GUIDES = ACADEMY_STUDIO_GUIDES;
for (const s of kb) {
  const g = getStudioGuide(String(s.id));
  if (!g) continue; // not a studio the Academy teaches (e.g. an old KB id)
  s.route = g.route; // the manifest holds the real, current route
  s.name = g.label;
  for (const [group, fields] of STUDIO_GROUPS) {
    const body = fields.map((f) => render(s[f], f)).filter(Boolean).join('\n');
    split(body).forEach((t, i, arr) =>
      push({
        id: `studio:${s.id}:${group.toLowerCase().replace(/\W+/g, '-')}${arr.length > 1 ? `-${i + 1}` : ''}`,
        kind: 'studio', studioId: String(s.id),
        title: `${s.name} — ${group}`, url: String(s.route), guideUrl: academyStudioUrl(String(s.id)),
        text: `${s.name} (${s.route}). ${group}.\n${t}`,
      }),
    );
  }
  if (s.glossary) push({ id: `studio:${s.id}:glossary`, kind: 'studio', studioId: String(s.id), title: `${s.name} — Glossary`, url: String(s.route), guideUrl: academyStudioUrl(String(s.id)), text: render(s.glossary, 'Glossary') });
}

// Directory of every studio, plus per-studio "Academy guide" chunks, from the manifest.
const kbIds = new Set(kb.map((x) => String(x.id)));
push({
  id: 'studio:directory', kind: 'studio', studioId: null, title: 'All studios in SmartVideo GO AI', url: '/studio', guideUrl: '/academy?view=studio-reference',
  text: 'Studios available in SmartVideo GO AI (open the studio, or open its step-by-step Academy guide):\n' + GUIDES.map((g) => `- ${g.label}: ${g.route} (Academy guide: ${academyStudioUrl(g.id)})`).join('\n'),
});

/** Track titles come from each track's first lesson heading ("# Track 7 — Title"). */
const academyRootForTitles = path.join(ROOT, 'src/content/academy');
const trackTitle = (slug: string): string => {
  try {
    const dir = path.join(academyRootForTitles, slug, 'lessons');
    const first = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()[0];
    const h1 = fs.readFileSync(path.join(dir, first), 'utf8').match(/^#\s+(.+)$/m)?.[1] ?? slug;
    return h1.replace(/^Track\s+\d+\s*[:—-]\s*/i, '').trim();
  } catch { return slug; }
};

const lessonTitle = (track: string, lesson: string): string => {
  try {
    const md = fs.readFileSync(path.join(academyRootForTitles, track, 'lessons', `${lesson}.md`), 'utf8');
    return (md.match(/^#\s+(.+)$/m)?.[1] ?? lesson).trim();
  } catch { return lesson; }
};

for (const g of GUIDES) {
  const lessonList = [
    ...g.lessons.map((l) => `${lessonTitle(l.track, l.lesson)} — ${l.why} (${academyTrackUrl(l.track, l.lesson)})`),
    ...(g.resellerLessons ?? []).map((l) => `Reseller Setup Walkthrough ${l.id} ${l.title} (/academy/reseller/launch?lesson=${l.id})`),
  ].join('; ');
  const courses = g.tracks.map((t) => `${trackTitle(t)} (${academyTrackUrl(t)})`).join('; ');
  push({
    id: `studio:${g.id}:academy-guide`, kind: 'studio', studioId: g.id, title: `${g.label} — Academy guide`, url: g.route, guideUrl: academyStudioUrl(g.id),
    text: `${g.label}: ${g.tagline} Open it at ${g.route}. Step-by-step "Create with ${g.label}" guide in the Academy: ${academyStudioUrl(g.id)}.${courses ? ` Related Academy courses: ${courses}.` : ''}${lessonList ? ` Recommended Academy lessons for ${g.label}: ${lessonList}.` : ''}`,
  });
  if (!kbIds.has(g.id)) {
    push({
      id: `studio:${g.id}:directory`, kind: 'studio', studioId: g.id, title: g.label, url: g.route, guideUrl: academyStudioUrl(g.id),
      text: `${g.label} is a studio in SmartVideo GO AI, opened at ${g.route}. Detailed how-to documentation for this studio has not been written yet.`,
    });
  }
}

/* ----------------- plain-language "what people ask" chunks ----------------- */
for (const g of GUIDES) {
  const phrases = STUDIO_INTENTS[g.id];
  if (!phrases?.length) continue;
  push({
    id: `studio:${g.id}:ask`, kind: 'studio', studioId: g.id, title: `${g.label} — What you can ask or do here`, url: g.route, guideUrl: academyStudioUrl(g.id), phrases,
    text: `${g.label} (${g.route}). People use ${g.label} when they want to: ${phrases.join('; ')}. ${g.tagline}`,
  });
}
for (const [track, phrases] of Object.entries(TRACK_INTENTS)) {
  push({
    id: `academy:${track}:ask`, kind: 'academy', studioId: null, title: `${trackTitle(track)} — What this course helps you do`, url: academyTrackUrl(track), phrases,
    text: `Academy course ${trackTitle(track)}. Take this course when you want to: ${phrases.join('; ')}.`,
  });
}
for (const m of MODULES) {
  const phrases = RESELLER_MODULE_INTENTS[m.id];
  if (!phrases?.length) continue;
  const first = m.lessons[0].id;
  push({
    id: `reseller:${first}-ask`, kind: 'reseller', studioId: 'apps', title: `Reseller Setup Walkthrough Module ${m.id} — ${m.title}`, url: `/academy/reseller/launch?lesson=${first}`, phrases,
    text: `Reseller Setup Walkthrough, Module ${m.id} (${m.title}). Use this module when you want to: ${phrases.join('; ')}. Lessons: ${m.lessons.map((l) => `${l.id} ${l.title}`).join('; ')}.`,
  });
}

/* ------------------------------ academy ------------------------------ */
const academyRoot = path.join(ROOT, 'src/content/academy');
for (const track of fs.readdirSync(academyRoot).sort()) {
  for (const kind of ['lessons', 'templates']) {
    const dir = path.join(academyRoot, track, kind);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
      const md = fs.readFileSync(path.join(dir, file), 'utf8');
      const h1 = md.match(/^#\s+(.+)$/m)?.[1] ?? file.replace(/\.md$/, '');
      const sections = md.split(/^##\s+/m);
      sections.forEach((sec, si) => {
        const heading = si === 0 ? null : sec.split('\n')[0].trim();
        const body = (si === 0 ? sec : sec.split('\n').slice(1).join('\n'))
          .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[>*_`]/g, '').replace(/\n{3,}/g, '\n\n');
        split(body).forEach((t, i) =>
          push({
            id: `academy:${track}:${kind}:${file.replace(/\.md$/, '')}:${si}-${i}`,
            kind: 'academy', studioId: null,
            title: `${h1}${heading ? ` — ${heading}` : ''}`,
            url: kind === 'lessons' ? academyTrackUrl(track, file.replace(/\.md$/, '')) : academyTrackUrl(track),
            text: `Academy ${kind === 'templates' ? 'template' : 'lesson'}: ${h1}${heading ? ` / ${heading}` : ''}.\n${t}`,
          }),
        );
      });
    }
  }
}

/* ------------------------- reseller walkthrough ------------------------ */
for (const m of MODULES) {
  for (const l of m.lessons) {
    const text = [
      `Reseller Setup Walkthrough, Module ${m.id} (${m.title}), lesson ${l.id}: ${l.title}. Outcome: ${l.outcome}`,
      ...l.learn,
      'Steps: ' + l.follow.map((f, i) => `${i + 1}. ${f.text}${f.copy ? ` [${f.copy.label}: ${f.copy.value}]` : ''}`).join(' '),
      'Check it worked: ' + l.verify.join(' '),
      l.mistakes.length ? 'Common mistakes: ' + l.mistakes.join(' ') : '',
      l.troubleshooting.length ? 'Troubleshooting: ' + l.troubleshooting.map((t) => `${t.problem} -> ${t.fix}`).join(' ') : '',
    ].filter(Boolean).join('\n');
    split(text).forEach((t, i, arr) =>
      push({
        id: `reseller:${l.id}${arr.length > 1 ? `-${i + 1}` : ''}`, kind: 'reseller', studioId: 'apps',
        title: `Reseller Setup Walkthrough ${l.id} — ${l.title}`, url: `/academy/reseller/launch?lesson=${l.id}`, text: t,
      }),
    );
  }
}

/* ------------------------------ app facts ------------------------------ */
const facts = JSON.parse(rd('src/data/resellerAppFacts.json')).apps as Record<string, any>;
for (const [id, a] of Object.entries(facts)) {
  const p = a.payment ?? {};
  const env = (a.envVars ?? []).map((e: any) => e.name).join(', ');
  const plans = (p.plans ?? []).map((x: any) => `${x.name ?? x.key}: ${x.credits ?? '?'} credits for $${(x.amountCents / 100).toFixed(2)}`).join('; ');
  push({
    id: `app:${id}`, kind: 'app', studioId: 'apps', title: `${a.name} — launch workshop`, url: `/academy/reseller/apps/${id}`,
    text: [
      `${a.name} (${a.category}) reseller app. Kind: ${a.appKind}. Facts source: ${a.factSource}.`,
      env ? `Environment variables to set in Vercel (names only): ${env}.` : '',
      p.model ? `Payment model: ${p.model}.` : '',
      plans ? `Default credit packs: ${plans}.` : '',
      p.recommendedWebhookPath ? `Stripe webhook path to register: ${p.recommendedWebhookPath} (event checkout.session.completed).` : '',
      (a.notes ?? []).join(' '),
    ].filter(Boolean).join('\n'),
  });
}

/* ------------------- per-feature directions (src/data/askKb) ------------------- */
/**
 * One chunk per feature and per advanced feature, so the assistant can answer
 * "how do I use <feature> in <studio>". Built from the per-studio knowledge
 * files, which hold the directions (steps + tip) checked against the code.
 * `notConfirmed` is left out of the chunk text on purpose: it lists what the
 * writers could not verify, not steps a user should follow.
 */
interface Direction { feature: string; steps?: string[]; tip?: string }
const ASK_KB_DIR = path.join(ROOT, 'src/data/askKb');
for (const file of fs.readdirSync(ASK_KB_DIR).filter((f) => f.endsWith('.json')).sort()) {
  const k = JSON.parse(fs.readFileSync(path.join(ASK_KB_DIR, file), 'utf8')) as {
    id: string; name?: string; route?: string;
    featureDirections?: Direction[]; advancedFeatureDirections?: Direction[];
  };
  const studioId = k.id;
  const label = getStudioGuide(studioId)?.label ?? k.name ?? studioId;
  const route = getStudioGuide(studioId)?.route ?? k.route ?? '/studio';
  const guideUrl = getStudioGuide(studioId) ? academyStudioUrl(studioId) : undefined;
  const groups: [string, Direction[] | undefined][] = [
    ['feature', k.featureDirections],
    ['advanced', k.advancedFeatureDirections],
  ];
  for (const [kind, list] of groups) {
    for (const d of list ?? []) {
      const steps = (d.steps ?? []).map((s, i) => `${i + 1}. ${s}`).join('\n');
      push({
        id: `studio:${studioId}:${kind}:${slugify(d.feature)}`,
        kind: 'studio', studioId, title: `${label} — ${d.feature}`, url: route, guideUrl,
        text: `${label} (${route}), ${kind === 'advanced' ? 'advanced feature' : 'feature'} "${d.feature}". How to use it:\n${steps}${d.tip ? `\nTip: ${d.tip}` : ''}`,
      });
    }
  }
}

/* ------------------------- journeys: end-to-end "Make a video" walkthroughs ------------------------- */
/**
 * src/data/askJourneys/*.json — each chains several studios to finish one video. Indexed so the assistant can answer
 * "walk me through ..." questions; `notConfirmed` stays out of the text, like the directions above.
 */
interface JourneyStep { n: number; studio: string; action: string; buttons?: string[]; details?: string; result?: string; handoff?: string }
interface Journey {
  id: string; title: string; goal: string; bestFor?: string; whatYouNeed?: string[]; studios: string[]; steps: JourneyStep[];
  checkpoints?: string[]; troubleshooting?: { problem: string; fix: string }[]; relatedJourneys?: string[]; sourceFiles?: string[]; notConfirmed?: string[];
}
const JOURNEYS_DIR = path.join(ROOT, 'src/data/askJourneys');
const journeys: Journey[] = fs.existsSync(JOURNEYS_DIR)
  ? fs.readdirSync(JOURNEYS_DIR).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(JOURNEYS_DIR, f), 'utf8')) as Journey)
  : [];
const journeyStudioIds = new Set(kb.map((s) => String(s.id)));
for (const j of journeys) {
  if (!j.id || !j.title || !j.steps?.length || !j.studios?.length) throw new Error(`journey ${j.id}: missing id, title, steps or studios`);
  for (const id of [...j.studios, ...j.steps.map((x) => x.studio)]) if (!journeyStudioIds.has(id)) throw new Error(`journey ${j.id}: unknown studio "${id}"`);
  const first = String(kb.find((s) => s.id === j.studios[0])?.route ?? '/studio');
  const base = { kind: 'studio' as const, studioId: j.studios[0], url: first };
  push({
    ...base, id: `journey:${j.id}:overview`, title: `Walkthrough: ${j.title}`,
    text: `Walkthrough: ${j.title}. Goal: ${j.goal}${j.bestFor ? `\nBest for: ${j.bestFor}` : ''}\nStudios in order: ${j.studios.map((id) => String(kb.find((s) => s.id === id)?.name ?? id)).join(', ')}.${j.whatYouNeed?.length ? `\nWhat you need:\n${j.whatYouNeed.map((x) => `- ${x}`).join('\n')}` : ''}`,
  });
  push({
    ...base, id: `journey:${j.id}:steps`, title: `Walkthrough: ${j.title} — Steps`,
    text: `Walkthrough: ${j.title} (steps).\n${j.steps.map((x) => `${x.n}. ${String(kb.find((s) => s.id === x.studio)?.name ?? x.studio)}: ${x.action}${x.buttons?.length ? ` Buttons: ${x.buttons.join(', ')}.` : ''}${x.details ? ` ${x.details}` : ''}${x.result ? ` Result: ${x.result}` : ''}${x.handoff ? ` Next: ${x.handoff}` : ''}`).join('\n')}`,
  });
  const help = [
    j.checkpoints?.length ? `Check before moving on:\n${j.checkpoints.map((x) => `- ${x}`).join('\n')}` : '',
    j.troubleshooting?.length ? `If something goes wrong:\n${j.troubleshooting.map((x) => `- ${x.problem} ${x.fix}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
  if (help) push({ ...base, id: `journey:${j.id}:help`, title: `Walkthrough: ${j.title} — Checkpoints and troubleshooting`, text: `Walkthrough: ${j.title} (help).\n${help}` });
}

/* ------------------------------ safety + output ------------------------------ */
const SECRET = /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{10,}|\bwhsec_[A-Za-z0-9]{10,}|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}|\bghp_[A-Za-z0-9]{20,}/;
const bad = chunks.filter((c) => SECRET.test(c.text));
if (bad.length) { console.error('Secret-looking text in chunks:', bad.map((b) => b.id)); process.exit(1); }
const ids = new Set(chunks.map((c) => c.id));
if (ids.size !== chunks.length) { console.error('Duplicate chunk ids'); process.exit(1); }

const out = { meta: { generatedBy: 'scripts/build-help-index.ts', chunkCount: chunks.length, byKind: Object.fromEntries(['studio', 'academy', 'reseller', 'app'].map((k) => [k, chunks.filter((c) => c.kind === k).length])) }, chunks };
const target = path.join(ROOT, 'src/data/helpIndex.json');
const next = JSON.stringify(out) + '\n';
if (process.argv.includes('--check')) {
  // used by tests/help-index-fresh.vitest.test.ts: fail when the committed index is stale
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (current !== next) { console.error('helpIndex.json is stale. Run: npm run build:help-index'); process.exit(2); }
  console.log('help index is up to date:', JSON.stringify(out.meta));
} else {
  fs.writeFileSync(target, next);
  console.log('help index:', JSON.stringify(out.meta));
}

/* ------------------- step-by-step directions for the panel (no AI call) ------------------- */
// The assistant panel shows each studio's steps directly, from this file. It is loaded on demand.
const stepsTarget = path.join(ROOT, 'src/data/studioSteps.json');
const stepsOut: Record<string, unknown> = {};
// The panel's per-studio guide. Slugs, feature anchors and screenshots come from the same builder as the public
// /studios pages, so "Feature guide" links land on the right section.
const shotsByStudio = JSON.parse(rd('src/studioGuides/shots.json')) as Record<string, { features?: Record<string, { src: string }> }>;
type DirectionIn = { feature: string; steps?: string[]; tip?: string; notConfirmed?: string | string[] };
const askByStudio: Record<string, Record<string, unknown>> = {};
for (const s of kb) {
  const askPath = path.join(ASK_KB_DIR, `${String(s.id)}.json`);
  if (fs.existsSync(askPath)) askByStudio[String(s.id)] = JSON.parse(fs.readFileSync(askPath, 'utf8'));
}
const media = Object.fromEntries(Object.keys(shotsByStudio).map((id) => [id, { featureShots: shotsByStudio[id].features ?? {} }]));
const guidesById = Object.fromEntries(
  (buildGuides(askByStudio, { includeUnlisted: true }, media) as { studioId: string; slug: string; features: { id: string; name: string; definition: string; whyToUse: string; inputRequired: string; restrictions: string; screenshot?: string }[] }[]).map((g) => [g.studioId, g]),
);
const publicImages = new Set(JSON.parse(rd('src/studioGuides/publicImages.json')) as string[]);
// A studio's overview image, for cards with no screenshot of their own: its screenshot, else a frame of its how-to video.
const overviewImage = (id: string): string | undefined => {
  const DIVE_ALIAS: Record<string, string> = { 'caption-studio': 'caption', recipes: 'skills' };
  const shot = (shotsByStudio[id] as { hero?: string } | undefined)?.hero ?? `/studio-guides/shots/${id}.jpg`;
  if (publicImages.has(shot)) return shot;
  const dive = deepDiveForStudio(DIVE_ALIAS[id] ?? id);
  if (dive && publicImages.has(`/studio-guides/${dive.id}.jpg`)) return `/studio-guides/${dive.id}.jpg`;
  return dive?.posterSrc;
};
const text = (v: unknown) => (Array.isArray(v) ? v.join(' ') : v ? String(v) : '');

// The Academy's "Create with <studio>" content for each studio: its example workflows, the lessons to take (with why),
// its related courses and the Academy's own example videos for those courses (src/data/academyMediaManifest.json).
type MediaEntry = { track: string; type: string; src: string; file: string };
const academyMedia = JSON.parse(rd('src/data/academyMediaManifest.json')) as MediaEntry[];
const mediaByTrack = new Map<string, MediaEntry[]>();
for (const m of academyMedia) mediaByTrack.set(m.track, [...(mediaByTrack.get(m.track) ?? []), m]);
const baseName = (src: string) => src.replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '');
const humanize = (name: string) => { const t = name.replace(/[-_]+/g, ' ').replace(/\s+clip$/i, '').replace(/\bai\b/gi, 'AI').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
// What a lesson teaches, read from its markdown: how long it takes, what you finish with, its numbered steps, the
// "Check yourself" items and the common mistakes. Every Academy lesson is written to this shape.
const plain = (t: string) => t.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
const sectionBullets = (md: string, heading: string, max: number): string[] => {
  const m = md.match(new RegExp(`^## ${heading}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm'));
  return m ? m[1].split('\n').map((l) => l.match(/^\s*(?:[-*]\s+(?:\[[ x]\]\s+)?|\d+\.\s+)(.+)$/)?.[1]).filter((x): x is string => !!x).map(plain).slice(0, max) : [];
};
const lessonDetail = (track: string, lesson: string) => {
  try {
    const md = fs.readFileSync(path.join(academyRootForTitles, track, 'lessons', `${lesson}.md`), 'utf8');
    const time = md.match(/\*\*Time:\*\*\s*([^.]+)\./)?.[1];
    const outcome = md.match(/\*\*You will finish with:\*\*\s*([^\n]+?)\s*$/m)?.[1];
    const steps = [...md.matchAll(/^### \d+\.\s+(.+)$/gm)].map((m) => plain(m[1])).slice(0, 8);
    const checks = sectionBullets(md, 'Check yourself', 4);
    const mistakes = sectionBullets(md, 'Common mistakes', 4);
    return {
      ...(time ? { time: plain(time) } : {}), ...(outcome ? { outcome: plain(outcome).replace(/\.$/, '') } : {}),
      ...(steps.length ? { steps } : {}), ...(checks.length ? { checks } : {}), ...(mistakes.length ? { mistakes } : {}),
    };
  } catch { return {}; }
};
const academyVideos = (tracks: string[]) => {
  const perTrack = tracks.map((t) => (mediaByTrack.get(t) ?? []).filter((m) => m.type === 'video'));
  const picked: MediaEntry[] = [];
  for (let i = 0; picked.length < 4 && perTrack.some((l) => i < l.length); i++) for (const l of perTrack) if (i < l.length && picked.length < 4) picked.push(l[i]);
  return picked.map((v) => {
    const sameName = (mediaByTrack.get(v.track) ?? []).filter((m) => m.type !== 'video' && baseName(m.src) === baseName(v.src));
    const poster = sameName.find((m) => /\.jpe?g$|\.png$/i.test(m.src)) ?? sameName.find((m) => /\.gif$/i.test(m.src));
    return { title: humanize(baseName(v.src)), src: v.src, ...(poster ? { poster: poster.src } : {}) };
  });
};
for (const s of kb) {
  const id = String(s.id);
  const ask = askByStudio[id] ?? {};
  const guide = guidesById[id];
  const directions = new Map<string, DirectionIn>();
  for (const d of [...((ask.featureDirections as DirectionIn[]) ?? []), ...((ask.advancedFeatureDirections as DirectionIn[]) ?? [])]) directions.set(d.feature, d);
  const features = (guide?.features ?? []).map((f) => {
    const d = directions.get(f.name);
    return {
      id: f.id, name: f.name, definition: f.definition, whyToUse: f.whyToUse, inputRequired: f.inputRequired, restrictions: f.restrictions,
      ...((f.screenshot ?? overviewImage(id)) ? { screenshot: f.screenshot ?? overviewImage(id) } : {}),
      steps: d?.steps ?? [], ...(d?.tip ? { tip: d.tip } : {}), ...(d?.notConfirmed ? { notConfirmed: text(d.notConfirmed) } : {}),
    };
  });
  // Advanced features are listed after the main ones, in the same card format.
  for (const a of ((ask.advancedFeatureExplanations as { feature: string; explanation?: string; useCase?: string; inputRequired?: string; restrictions?: string }[]) ?? [])) {
    const d = directions.get(a.feature);
    features.push({
      id: `advanced-${a.feature.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name: a.feature, definition: a.explanation ?? '', whyToUse: a.useCase ?? '', inputRequired: a.inputRequired ?? '', restrictions: a.restrictions ?? '',
      ...(overviewImage(id) ? { screenshot: overviewImage(id) } : {}),
      steps: d?.steps ?? [], ...(d?.tip ? { tip: d.tip } : {}), ...(d?.notConfirmed ? { notConfirmed: text(d.notConfirmed) } : {}),
    } as (typeof features)[number]);
  }
  const route = String(s.route ?? '');
  stepsOut[id] = {
    name: String(s.name),
    slug: guide?.slug ?? '',
    shortDescription: String(s.shortDescription ?? ''),
    // Windows (Video Pages, Social Publishing) open from another studio, so they have no screen of their own to open.
    ...(route && s.kind !== 'window' ? { openUrl: route } : {}),
    howToSteps: (s.howToSteps as string[] | undefined) ?? [],
    features,
    ...(() => {
      const ag = getStudioGuide(id);
      if (!ag) return {};
      return {
        academy: {
          tagline: ag.tagline,
          guideUrl: academyStudioUrl(id),
          workflows: ((s.exampleWorkflows as { title: string; steps: string[] }[] | undefined) ?? []).map((w) => ({ title: w.title, steps: w.steps })),
          lessons: [
            ...ag.lessons.map((l) => ({ title: lessonTitle(l.track, l.lesson), why: l.why, url: academyTrackUrl(l.track, l.lesson), ...lessonDetail(l.track, l.lesson) })),
            ...(ag.resellerLessons ?? []).map((l) => ({ title: `${l.id} ${l.title}`, why: 'Reseller Setup Walkthrough', url: `/academy/reseller/launch?lesson=${l.id}` })),
          ],
          courses: ag.tracks.map((t) => ({ title: trackTitle(t), url: academyTrackUrl(t) })),
          videos: academyVideos(ag.tracks),
        },
      };
    })(),
  };
}
const stepsNext = JSON.stringify(stepsOut) + '\n';
if (process.argv.includes('--check')) {
  const current = fs.existsSync(stepsTarget) ? fs.readFileSync(stepsTarget, 'utf8') : '';
  if (current !== stepsNext) { console.error('studioSteps.json is stale. Run: npm run build:help-index'); process.exit(2); }
} else {
  fs.writeFileSync(stepsTarget, stepsNext);
  console.log('studio steps:', Object.keys(stepsOut).length, 'studios');
}

/* ------------------- the journeys for the panel's "Make a video" section (no AI call) ------------------- */
const journeysTarget = path.join(ROOT, 'src/data/studioJourneys.json');
const journeysNext = JSON.stringify(journeys) + '\n';
if (process.argv.includes('--check')) {
  const current = fs.existsSync(journeysTarget) ? fs.readFileSync(journeysTarget, 'utf8') : '';
  if (current !== journeysNext) { console.error('studioJourneys.json is stale. Run: npm run build:help-index'); process.exit(2); }
} else {
  fs.writeFileSync(journeysTarget, journeysNext);
  console.log('journeys:', journeys.length);
}
