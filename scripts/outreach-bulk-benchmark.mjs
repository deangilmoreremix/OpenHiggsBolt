#!/usr/bin/env node
// Synthetic benchmark of the pure bulk pipeline (Phase 22). SIMULATED: no network, no browser, no Supabase, no real research, video or
// page generation. It times the code in apps/video-outreach/src/lib/outreach (readiness, per-prospect variants, chunked run, engagement,
// CSV export) on generated prospects, so it shows our own overhead and memory shape, not how long real research or rendering takes.
//
//   node scripts/outreach-bulk-benchmark.mjs            print the table
//   node scripts/outreach-bulk-benchmark.mjs --write    also write docs/outreach/BULK_BENCHMARK.md
import { writeFileSync, mkdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createRun, runChunks, runCounts, readinessFor, readinessInputsFromDraft, summarizeReadiness, readinessCsv, planStage, STAGES } from '../apps/video-outreach/src/lib/outreach/bulkCampaign.js';
import { buildProspectVariant, attachPageLink, contactIdFor } from '../apps/video-outreach/src/lib/outreach/prospectPage.js';
import { buildEngagement, rankEngagement, engagementCsv } from '../apps/video-outreach/src/lib/outreach/engagement.js';

const WORKER_MS = 2;      // simulated per-prospect latency of the step being run (a real research or page call takes seconds)
const FAIL_EVERY = 17;    // every 17th prospect fails once, to exercise retry
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

function makeProspects(n) {
  return Array.from({ length: n }, (_, i) => ({ id: `p${String(i).padStart(4, '0')}x`, firstName: `First${i}`, lastName: `Last${i}`, company: `Business ${i}`, website: `https://biz${i}.example`, email: `p${i}@biz${i}.example` }));
}
function makeProfile(p, i) {
  return { website: p.website, approvedFields: ['business.name', 'business.tagline'], business: { name: { value: p.company }, tagline: { value: `Tagline ${i}` } }, brand: { colors: ['#336699'], logoId: 'l' },
    assets: [{ id: 'l', url: `https://biz${i}.example/logo.png`, category: 'logo', approved: true, rights: 'owned' }, ...Array.from({ length: 6 }, (_, k) => ({ id: `a${k}`, url: `https://biz${i}.example/p${k}.jpg`, approved: k < 4, rights: 'owned' }))],
    services: Array.from({ length: 5 }, (_, k) => ({ name: `Service ${k}`, description: 'Describes the service.', approved: k < 3 })), products: [], offers: [] };
}
const mb = (b) => Math.round((b / 1048576) * 10) / 10;
const ms = (v) => Math.round(v * 10) / 10;

async function once(n) {
  if (global.gc) global.gc();
  const heap0 = process.memoryUsage().heapUsed;
  const t = {};
  const clock = (k, f) => { const s = performance.now(); const r = f(); t[k] = (t[k] || 0) + performance.now() - s; return r; };
  const prospects = makeProspects(n);
  const profiles = clock('profiles', () => new Map(prospects.map((p, i) => [p.id, makeProfile(p, i)])));
  const plan = planStage(prospects, STAGES.find((s) => s >= n) || 500);
  let run = createRun({ id: `bench${n}`, campaignId: `bench${n}`, stage: plan.stage, prospectIds: prospects.map((p) => p.id) });
  const failedOnce = new Set();
  const links = {}; let sleeps = 0; let peakRunBytes = 0;
  const s0 = performance.now();
  run = await runChunks(run, async (id, { attempt }) => {
    const i = Number(id.slice(1, 5));
    if (i % FAIL_EVERY === 0 && !failedOnce.has(id)) { failedOnce.add(id); throw new Error('simulated flaky step'); }
    await new Promise((r) => setTimeout(r, WORKER_MS));
    const p = prospects[i];
    const v = buildProspectVariant(p, profiles.get(id), { video: 'https://cdn.example/v.mp4', thumbnail: 'https://cdn.example/t.jpg' });
    if (!v.ok) throw new Error('no variant');
    links[id] = { pageId: `page${String(i).padStart(6, '0')}`, contactId: contactIdFor(id), status: 'draft' };
    return `https://smartvid.example/p/${links[id].pageId}?c=${links[id].contactId}`;
  }, { chunkSize: 10, concurrency: 3, throttleMs: 250, sleep: async () => { sleeps += 1; }, save: (r) => { peakRunBytes = Math.max(peakRunBytes, JSON.stringify(r).length); } });
  const firstPass = performance.now() - s0;
  const failed = runCounts(run).failed;
  const { retryFailed } = await import('../apps/video-outreach/src/lib/outreach/bulkCampaign.js');
  run = await runChunks(retryFailed(run), async (id) => { const i = Number(id.slice(1, 5)); links[id] = { pageId: `page${String(i).padStart(6, '0')}`, contactId: contactIdFor(id), status: 'draft' }; return 'https://smartvid.example/p/retry'; }, { sleep: async () => {} });
  t.run = performance.now() - s0;
  const attached = clock('attach', () => attachPageLink(prospects, links, { origin: 'https://smartvid.example' }));
  const draft = { video: { url: 'https://v/x.mp4' }, greeting: 'Hi', email: { subject: 's', body: 'b' }, campaign: { links: attached.contacts.map((c) => ({ contactId: c.id, link: `https://w/${c.id}`, thumbnailUrl: 'https://t/x.gif' })) } };
  const rows = clock('readiness', () => attached.contacts.map((c) => readinessFor(c, readinessInputsFromDraft(draft, c))));
  const sum = clock('summary', () => summarizeReadiness(rows));
  const csv = clock('csv', () => readinessCsv(rows, { links: Object.fromEntries(attached.contacts.map((c) => [c.id, { link: `https://w/${c.id}`, pageUrl: c.page?.url }])), contacts: attached.contacts }));
  const byContact = Object.fromEntries(prospects.filter((_, i) => i % 3 === 0).map((p) => [p.id, { views: 2, plays: 1, completes: i2(p) ? 1 : 0, ctaClicks: i2(p) ? 1 : 0, progress: 60, watchSeconds: 20, lastSeen: '2026-12-13T00:00:00Z' }]));
  function i2(p) { return Number(p.id.slice(1, 5)) % 2 === 0; }
  const eng = clock('engagement', () => buildEngagement({ videoByContact: byContact }));
  const ranked = clock('rank+csv', () => { const r = rankEngagement(prospects, eng.records); engagementCsv(r); return r; });
  const heap1 = process.memoryUsage().heapUsed;
  return { n, stage: plan.stage, completed: runCounts(run).done, failedFirstPass: failed, retried: failed, sleeps, wallMs: ms(t.run + (t.attach || 0) + t.readiness + t.summary + t.csv + t.engagement + t['rank+csv']), runMs: ms(t.run), computeMs: ms(t.attach + t.readiness + t.summary + t.csv + t.engagement + t['rank+csv']), peakRunKB: Math.round(peakRunBytes / 1024), csvKB: Math.round(csv.length / 1024), heapMB: mb(Math.max(0, heap1 - heap0)), ready: sum.ready, ranked: ranked.length, firstPassMs: ms(firstPass) };
}

const sizes = [30, 100, 250, 500];
const results = [];
for (const n of sizes) results.push(await once(n));
const table = ['| prospects | stage | completed | failed then retried | throttle pauses (simulated, not waited) | run incl. simulated 2 ms steps (ms) | pure compute (ms) | largest saved run (KB) | CSV (KB) | heap growth (MB) |', '|---|---|---|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.n} | ${r.stage} | ${r.completed} | ${r.failedFirstPass} | ${r.sleeps} | ${r.runMs} | ${r.computeMs} | ${r.peakRunKB} | ${r.csvKB} | ${r.heapMB} |`)].join('\n');
console.log(`SIMULATED benchmark (no network, no browser, no real research or rendering)\nnode ${process.version}, ${process.platform}/${process.arch}\n\n${table}`);

if (process.argv.includes('--write')) {
  mkdirSync('docs/outreach', { recursive: true });
  writeFileSync('docs/outreach/BULK_BENCHMARK.md', `# Bulk campaign benchmark (SIMULATED)

**This is a synthetic benchmark. Nothing here was run against a real website, Beam, Supabase, a browser or the Video Pages service.**
It times only our own pure code (\`apps/video-outreach/src/lib/outreach/bulkCampaign.js\`, \`prospectPage.js\`, \`engagement.js\`) on
generated prospects with a simulated 2 ms worker step. Real research, thumbnail rendering, video generation and page creation take
seconds per prospect and are NOT measured, so these numbers say the bookkeeping is not the bottleneck and memory stays flat. They
say nothing about how long a real 500-prospect campaign takes, or whether the live services can take that load.

Reproduce: \`node scripts/outreach-bulk-benchmark.mjs --write\` (about a second, no network).

Environment: node ${process.version}, ${process.platform}/${process.arch}. Settings: chunks of 10, 3 at a time, 250 ms pause between chunks
(the pause is counted, not waited), every 17th prospect fails once and is retried.

${table}

## Reading the table

- **stage**: the staged limit used (30, 100, 250 or 500). The hard maximum is 500, the same as \`MAX_CONTACTS\`.
- **throttle pauses**: how many 250 ms pauses a real run would take. At 500 prospects that is about ${results[3].sleeps} pauses, roughly ${Math.round((results[3].sleeps * 0.25))} s of pure throttling before any real work time.
- **largest saved run**: the run record kept in browser storage after each chunk holds ids and statuses only, so it stays small (${results[3].peakRunKB} KB at 500).
- **heap growth**: process memory difference around the run, rough and noisy (no forced garbage collection unless node is started with \`--expose-gc\`).

## What is not proven

- Real per-prospect research, thumbnail and page-creation time, rate limits and failure rates of the live services.
- Browser behaviour (storage limits, tab throttling, main-thread blocking) at 250 or 500 prospects.
- Whether the Video Pages contacts API accepts 500 contacts for one page in practice (the existing bulk page cap there is 200 per batch).
- The staged limits are a safety choice, not a measured capacity: raise a stage only after a real, supervised run at the stage below it succeeds.
`);
  console.log('Wrote docs/outreach/BULK_BENCHMARK.md');
}
