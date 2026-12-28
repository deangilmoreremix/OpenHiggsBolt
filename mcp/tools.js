// SmartVideo GO tools beyond the catalog generation tools: skills (recipes), workflows and agents.
// Skill steps are built with the app's own code (packages/studio/src/lib/promptRecipes.js buildParams), so a recipe
// run through the MCP asks for the same models, prompts and references as the Skills panel does.
import { z, createCatalog, extractOutputs, sanitizeDeep } from '../packages/studio-mcp-core/src/index.js';
import { buildParams } from '../packages/studio/src/lib/promptRecipes.js';
import { endpointFixes } from './brand.js';
import { buildMedia } from '../lib/zackdFunction.js';
import { EDIT_TOOLS, getEditToolBySlug, getEditToolModels, getDefaultEditToolModel } from '../packages/studio/src/editTools.js';

import registry from '../packages/studio/src/skills/registry.json' with { type: 'json' };
const skillList = Array.isArray(registry.skills) ? registry.skills : Object.values(registry.skills || {});
// Recipes are published under brand-neutral slugs: the registry's "muapi-" prefix is dropped (names are unique without it).
const publicSlug = (slug) => String(slug).replace(/^muapi-/i, '');
const skills = Object.fromEntries(skillList.map((s) => [publicSlug(s.slug), s]));
const BRAND = 'SmartVideo GO';
import catalogEntries from './catalog.json' with { type: 'json' };
import { DATA_API_DOMAINS, findDataApi, searchDataApis } from './dataApis.js';
const catalog = createCatalog(catalogEntries, { endpointFixes });

const SKIP_TYPES = new Set(['approval', 'script']); // the app pauses or only shows a note for these

/** Turn one step's app-level params into the catalog request the MCP sends. Exported for parity tests. */
export function stepRequest(step, params, { fallbackImages = [] } = {}) {
  const entry = catalog.entries.find((e) => e.id === step.endpoint) || catalog.entries.find((e) => e.endpoint === step.endpoint);
  if (!entry) throw new Error(`This recipe uses a model that is not available through MCP (${step.endpoint}).`);
  const declared = new Set([...Object.keys(entry.inputs || {}), entry.imageField, entry.videoField, 'prompt'].filter(Boolean));
  const inputs = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === 'model' || k === 'references' || k === 'images_list') continue;
    if (v === undefined || v === null || v === '' || !declared.has(k)) continue;
    inputs[k] = v;
  }
  let urls = params.images_list || [];
  // Some registry recipes list no reference for a step whose model needs an image (the Skills panel then sends none).
  // The MCP attaches the recipe's own image inputs instead, so those recipes can run.
  const needsImage = entry.inputs?.[entry.imageField || 'image_url']?.required;
  if (!urls.length && fallbackImages.length && needsImage) urls = fallbackImages;
  if (urls.length) {
    const f = entry.imageField || 'image_url';
    if (f === 'images_list' || entry.inputs?.[f]?.type === 'array') inputs[f] = urls;
    else inputs[f] = urls[0];
  }
  if (params.video_url && declared.has('video_url')) inputs.video_url = params.video_url;
  return { key: entry.key, ...catalog.buildRequest(entry.key, inputs) };
}

export async function runSkillSteps(skill, values, client, { timeoutMs = 900_000, onRequest } = {}) {
  const inputs = { ...Object.fromEntries((skill.inputs || []).filter((i) => i.default).map((i) => [i.name, i.default])), ...values };
  const missing = (skill.inputs || []).filter((i) => i.required && !inputs[i.name]).map((i) => i.name);
  if (missing.length) throw Object.assign(new Error(`Missing required inputs: ${missing.join(', ')}`), { code: 'BAD_INPUT' });
  const outputs = [];
  const log = [];
  for (let i = 0; i < skill.steps.length; i++) {
    const step = skill.steps[i];
    if (SKIP_TYPES.has(step.type)) { log.push({ step: i, type: step.type, status: 'skipped', note: step.note || '' }); continue; }
    if (step.type === 'upload') {
      const token = step.inputName ? `{{${step.inputName}}}` : step.references?.[0] || '';
      const url = token.replace(/\{\{(\w+)\}\}/, (_, n) => inputs[n] || '');
      outputs[i] = { url };
      log.push({ step: i, type: 'upload', status: 'done', url });
      continue;
    }
    const params = buildParams(step, inputs, outputs);
    const fallbackImages = (skill.inputs || []).filter((i) => i.type === 'image_url').map((i) => inputs[i.name]).filter(Boolean);
    const req = stepRequest(step, params, { fallbackImages });
    onRequest?.(i, req);
    const submitted = await client.submit(req.endpoint, req.payload);
    const id = submitted.request_id || submitted.id;
    const done = id ? await client.wait(id, { timeoutMs }) : { status: 'completed', outputs: extractOutputs(submitted) };
    if (done.status !== 'completed') { log.push({ step: i, type: step.type, status: done.status, request_id: id, error: done.error }); return { status: done.status, steps: log, request_id: id }; }
    const url = done.outputs?.[0] || '';
    outputs[i] = { url };
    log.push({ step: i, type: step.type, status: 'done', url });
  }
  const last = [...outputs].reverse().find((o) => o?.url);
  return { status: 'completed', url: last?.url, steps: log };
}

const ID = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const sleep = (client, ms) => client.sleep(ms);

export const customTools = [
  {
    name: 'skills_list',
    risk: 'read',
    description: 'List ready-made recipes (skills): multi-step image and video workflows such as logo animation or product ads, with the inputs each one needs.',
    input: { query: z.string().optional().describe('Filter by name, description or trigger words'), studio: z.string().optional() },
    run: async (a) => {
      const q = String(a.query || '').toLowerCase();
      return sanitizeDeep({ skills: skillList.filter((s) => (!a.studio || s.studio === a.studio) && (!q || `${s.name} ${s.description} ${(s.triggers || []).join(' ')}`.toLowerCase().includes(q)))
        .map((s) => ({ slug: publicSlug(s.slug), name: publicSlug(s.name), description: s.description, studio: s.studio, steps: s.steps.length, inputs: (s.inputs || []).map((i) => ({ name: i.name, type: i.type, required: !!i.required, default: i.default || undefined })) })) }, BRAND);
    },
  },
  {
    name: 'skill_run',
    description: 'Run a recipe from skills_list end to end (each step feeds the next). Image inputs must be public https URLs. Can take several minutes.',
    input: { slug: z.string().min(1).max(120), inputs: z.record(z.string(), z.any()).optional() },
    run: async (a, client) => {
      const skill = skills[publicSlug(a.slug)];
      if (!skill) throw Object.assign(new Error(`Unknown recipe "${a.slug}". Use skills_list.`), { code: 'BAD_INPUT' });
      return runSkillSteps(skill, a.inputs || {}, client);
    },
  },
  {
    name: 'workflows_list',
    risk: 'read',
    description: 'List workflows: your own, published ones, or templates.',
    input: { which: z.enum(['mine', 'published', 'templates']).optional() },
    run: (a, client) => client.raw('GET', { mine: '/workflow/get-workflow-defs', published: '/workflow/get-published-workflows', templates: '/workflow/get-template-workflows' }[a.which || 'mine']),
  },
  {
    name: 'workflow_inputs',
    risk: 'read',
    description: 'Get the inputs a workflow expects before you run it.',
    input: { workflow_id: ID },
    run: (a, client) => client.raw('GET', `/workflow/${a.workflow_id}/api-inputs`),
  },
  {
    name: 'workflow_run',
    description: 'Run a workflow with the given inputs and wait for its outputs (set wait=false to get a run_id for workflow_status).',
    input: { workflow_id: ID, inputs: z.record(z.string(), z.any()).optional(), wait: z.boolean().optional() },
    run: async (a, client) => {
      const sub = await client.raw('POST', `/workflow/${a.workflow_id}/api-execute`, { inputs: a.inputs || {} });
      const runId = sub.run_id || sub.id;
      if (!runId) return sub;
      return a.wait === false ? { status: 'processing', run_id: runId } : workflowWait(client, runId, 900_000);
    },
  },
  {
    name: 'workflow_status',
    risk: 'read',
    description: 'Check a workflow run started with workflow_run.',
    input: { run_id: ID },
    run: (a, client) => workflowWait(client, a.run_id, 0),
  },
  {
    name: 'agents_list',
    risk: 'read',
    description: 'List agents: your own, featured, or templates.',
    input: { which: z.enum(['mine', 'featured', 'templates']).optional() },
    run: (a, client) => client.raw('GET', { mine: '/agents/user/agents', featured: '/agents/featured/agents', templates: '/agents/templates/agents' }[a.which || 'mine']),
  },
  {
    name: 'agent_chat',
    description: 'Send a message to an agent by its slug and return its reply. Pass conversation_id to continue a conversation.',
    input: { slug: ID, message: z.string().min(1).max(8000), conversation_id: z.string().optional() },
    run: async (a, client) => {
      const sent = await client.raw('POST', `/agents/by-slug/${a.slug}/chat`, { message: a.message, conversation_id: a.conversation_id || null, attachments: null, stream: false });
      if (sent.is_complete || !(sent.request_id || sent.id)) return sent;
      const id = sent.request_id || sent.id;
      const deadline = Date.now() + 300_000;
      for (;;) {
        await sleep(client, 2000);
        const r = await client.result(id);
        if (r.is_complete) return r;
        if (Date.now() >= deadline) return { status: 'processing', request_id: id };
      }
    },
  },
];

async function workflowWait(client, runId, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const d = await client.raw('GET', `/workflow/run/${runId}/api-outputs`);
    const st = String(d.status || '').toLowerCase();
    if (['completed', 'succeeded', 'success'].includes(st)) return { status: 'completed', run_id: runId, outputs: d.outputs ?? d };
    if (['failed', 'error'].includes(st)) return { status: 'failed', run_id: runId, error: d.error };
    if (Date.now() >= deadline) return { status: 'processing', run_id: runId };
    await sleep(client, 2000);
  }
}

// ── Studios that run the app's own route handlers as the key owner (lib/mcpStudios.ts) ─────────────────
const studio = (client, name, call) => client.studio(name, call);
const SESSION = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
const JOB = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);

customTools.push(
  // Visual prompt libraries (GO AI Viral): public data, read only.
  {
    name: 'viral_prompts_search',
    risk: 'read',
    description: 'Search the visual prompt feed (ready-made image and video prompts with example media) by keyword, category, model or business niche.',
    input: { search: z.string().optional(), media_type: z.enum(['image', 'video', 'all']).optional(), category: z.string().optional(), model: z.string().optional(), niche: z.string().optional(), sort: z.enum(['newest', 'oldest']).optional(), page: z.number().int().min(1).optional(), page_size: z.number().int().min(1).max(100).optional() },
    run: (a, client) => studio(client, 'go-ai-viral', { route: 'prompts', query: { search: a.search, mediaType: a.media_type, category: a.category, model: a.model, niche: a.niche, sort: a.sort, page: a.page, pageSize: a.page_size } }),
  },
  {
    name: 'viral_seedance_search',
    risk: 'read',
    description: 'Search the Seedance prompt collection by keyword or language.',
    input: { search: z.string().optional(), language: z.string().optional(), has_video: z.boolean().optional(), page: z.number().int().min(1).optional(), page_size: z.number().int().min(1).max(100).optional() },
    run: (a, client) => studio(client, 'go-ai-viral', { route: 'seedance', query: { search: a.search, language: a.language, hasVideo: a.has_video, page: a.page, pageSize: a.page_size } }),
  },

  // Thumbnails (needs your OpenAI key saved in Settings).
  {
    name: 'thumbnail_generate',
    description: 'Generate social thumbnails from a prompt (optionally with reference images, a headline and subheadline). Uses your saved OpenAI key. Returns image URLs or data URLs.',
    input: { prompt: z.string().min(1).max(4000), headline: z.string().max(120).optional(), subheadline: z.string().max(200).optional(), aspect_ratio: z.string().optional().describe('e.g. 16:9, 9:16, 1:1'), n: z.number().int().min(1).max(4).optional(), quality: z.enum(['low', 'medium', 'high']).optional(), reference_urls: z.array(z.string().url()).max(4).optional(), model: z.string().optional() },
    run: (a, client) => studio(client, 'thumbnail', { body: { action: 'generate', prompt: a.prompt, headline: a.headline, subheadline: a.subheadline, aspect_ratio: a.aspect_ratio, n: a.n, quality: a.quality, reference_urls: a.reference_urls, model: a.model } }),
  },
  {
    name: 'thumbnail_refine',
    description: 'Edit an existing thumbnail with a prompt (optionally masked by a PNG data URL). Uses your saved OpenAI key.',
    input: { image_url: z.string().url(), prompt: z.string().min(1).max(4000), mask_url: z.string().startsWith('data:image/png').optional(), aspect_ratio: z.string().optional(), quality: z.enum(['low', 'medium', 'high']).optional(), model: z.string().optional() },
    run: (a, client) => studio(client, 'thumbnail', { body: { action: 'refine', image_url: a.image_url, prompt: a.prompt, mask_url: a.mask_url, aspect_ratio: a.aspect_ratio, quality: a.quality, model: a.model } }),
  },

  // Design Agent: a chat-driven creative agent with sessions, jobs and assets. Ownership is enforced by the app's own routes.
  {
    name: 'design_agent_session',
    description: 'Create a Design Agent session and get its id. Use the id with design_agent_chat.',
    input: { title: z.string().max(200).optional() },
    run: (a, client) => studio(client, 'design-agent', { route: 'sessions', method: 'POST', body: a.title ? { title: a.title } : {} }),
  },
  {
    name: 'design_agent_sessions',
    risk: 'read',
    description: 'List your Design Agent sessions.',
    input: {},
    run: (a, client) => studio(client, 'design-agent', { route: 'sessions' }),
  },
  {
    name: 'design_agent_chat',
    description: 'Send a message to a Design Agent session. Returns a job_id: follow it with design_agent_job.',
    input: { session_id: SESSION, message: z.string().min(1).max(8000), extra: z.record(z.string(), z.any()).optional().describe('Other fields the Design Agent accepts (e.g. mode, references)') },
    run: (a, client) => studio(client, 'design-agent', { route: 'chat', method: 'POST', body: { ...(a.extra || {}), sessionId: a.session_id, message: a.message } }),
  },
  {
    name: 'design_agent_job',
    description: 'Get a Design Agent job\'s events (progress, messages), or with only session_id the session\'s jobs. wait=true polls until the job reports it is done or waiting for approval.',
    input: { job_id: JOB.optional(), session_id: SESSION.optional(), since: z.string().optional(), limit: z.number().int().min(1).max(200).optional(), wait: z.boolean().optional() },
    run: async (a, client) => {
      if (!a.job_id && !a.session_id) throw Object.assign(new Error('Provide job_id or session_id.'), { code: 'BAD_INPUT' });
      const get = () => studio(client, 'design-agent', { route: 'jobs', query: { jobId: a.job_id, sessionId: a.job_id ? undefined : a.session_id, since: a.since, limit: a.limit } });
      let r = await get();
      if (!a.wait || !a.job_id) return r;
      const deadline = Date.now() + 240_000;
      const finished = (x) => /(complete|completed|done|failed|error|awaiting|approval|cancel)/i.test(JSON.stringify(x?.status ?? x?.state ?? (Array.isArray(x?.events) ? x.events.at(-1)?.type : '') ?? ''));
      while (!finished(r) && Date.now() < deadline) { await client.sleep(3000); r = await get(); }
      return r;
    },
  },
  {
    name: 'design_agent_assets',
    risk: 'read',
    description: 'List the assets (images, designs) a Design Agent session has produced.',
    input: { session_id: SESSION },
    run: (a, client) => studio(client, 'design-agent', { route: 'assets', query: { sessionId: a.session_id } }),
  },
  {
    name: 'design_agent_decide',
    description: 'Approve or reject a Design Agent job that is waiting for your decision.',
    input: { job_id: JOB, decision: z.enum(['approve', 'reject']) },
    run: (a, client) => studio(client, 'design-agent', { route: a.decision === 'approve' ? 'approve' : 'reject', method: 'POST', body: { jobId: a.job_id } }),
  },
  {
    name: 'design_agent_run_skill',
    description: 'Run one of the Design Agent\'s expert skills in a session by name, with its inputs.',
    input: { session_id: SESSION, skill_name: z.string().min(1).max(120), inputs: z.record(z.string(), z.any()).optional(), model: z.string().optional() },
    run: (a, client) => studio(client, 'design-agent', { route: 'run-skill', method: 'POST', body: { sessionId: a.session_id, skill_name: a.skill_name, inputs: a.inputs, model: a.model } }),
  },

  // Brand Studio. Brands live in the app's in-memory store (per server instance), so a saved brand can be missing on a later call.
  {
    name: 'brand_analyze',
    risk: 'read',
    description: 'Analyse a website\'s brand (name, voice, colours, audience) from its URL.',
    input: { url: z.string().url() },
    run: (a, client) => studio(client, 'brand', { route: 'analyze', method: 'POST', body: { url: a.url } }),
  },
  {
    name: 'brands_list',
    risk: 'read',
    description: 'List your saved brands (the app keeps these in memory per server instance, so a brand can disappear between calls).',
    input: { page: z.number().int().min(1).optional(), page_size: z.number().int().min(1).max(100).optional() },
    run: (a, client) => studio(client, 'brand', { route: 'brands', query: { page: a.page, pageSize: a.page_size } }),
  },
  {
    name: 'brand_save',
    description: 'Save a brand from its website URL (reads its name and tagline).',
    input: { url: z.string().url() },
    run: (a, client) => studio(client, 'brand', { route: 'brands', method: 'POST', body: { url: a.url } }),
  },
  {
    name: 'campaign_generate',
    description: 'Generate a campaign (concepts and copy) for one of your saved brands. The brand must belong to you.',
    input: { brand_id: z.string().min(1).max(100), goal: z.string().min(1).max(500), direction: z.string().max(1000).optional() },
    run: (a, client) => studio(client, 'campaigns', { route: 'generate', body: { brand_id: a.brand_id, goal: a.goal, direction: a.direction } }),
  },
  {
    name: 'campaigns_list',
    risk: 'read',
    description: 'List campaigns for your brands (only brands you own), optionally for one brand.',
    input: { brand_id: z.string().max(100).optional() },
    run: (a, client) => studio(client, 'campaigns', { route: 'list', query: { brand_id: a.brand_id } }),
  },
);


// ── Zack D (curiosity-loop explainer shorts) ───────────────────────────────────────────────────────────
// Media steps use the studio's own models and payloads (lib/zackdFunction.js buildMedia, from src/apps/zackd/zackdPrompts.js).
// If a model's endpoint rejects the job outright the fallback model is tried once; if the outcome is unknown (timeout, dropped
// connection) it is NOT retried, because the first job may have started and been billed.
customTools.push(
  {
    name: 'zackd_trends',
    description: 'Zack D: suggest trending topics for a curiosity-loop short (uses your saved OpenAI key).',
    input: { query: z.string().max(200).optional().describe('Niche or keyword') },
    run: (a, client) => client.studio('zackd', { action: 'trends', query: a.query }),
  },
  {
    name: 'zackd_script',
    description: 'Zack D: turn a topic into a beat map (a script with the visual and narration of each beat). Uses your saved OpenAI key.',
    input: { topic: z.string().min(1).max(200), max_beats: z.number().int().min(2).max(8).optional() },
    run: (a, client) => client.studio('zackd', { action: 'script', topic: a.topic, maxBeats: a.max_beats }),
  },
  {
    name: 'zackd_submit',
    description: 'Zack D: make one media asset. kind=image (prompt), clip (image_url + prompt), tts (text), music (prompt), captions (video_url). Waits for the result unless wait=false.',
    input: {
      kind: z.enum(['image', 'clip', 'tts', 'music', 'captions']),
      prompt: z.string().optional(), text: z.string().optional(), voice: z.string().optional(), speed: z.number().optional(),
      image_url: z.string().url().optional(), video_url: z.string().url().optional(),
      aspect: z.enum(['9:16', '16:9', '1:1']).optional(), duration: z.number().optional(), language: z.string().optional(), theme: z.string().optional(),
      wait: z.boolean().optional().describe('Wait for the result (default true)'),
    },
    run: async (a, client) => {
      const req = buildMedia({ kind: a.kind, prompt: a.prompt, text: a.text, voice: a.voice, speed: a.speed, imageUrl: a.image_url, videoUrl: a.video_url, aspect: a.aspect, duration: a.duration, language: a.language, theme: a.theme });
      if (req.error) throw Object.assign(new Error(req.error), { code: 'BAD_INPUT' });
      let last;
      for (const model of req.models) {
        try {
          const sub = await client.submit(`/${model}`, req.payload);
          const id = sub.request_id || sub.id;
          if (!id) return { status: 'completed', model, outputs: extractOutputs(sub) };
          return a.wait === false ? { status: 'processing', request_id: id, model } : { model, ...(await client.wait(id, { timeoutMs: 600_000 })) };
        } catch (err) {
          if (err?.status === 401 || err?.status === 403 || err?.code === 'NO_KEY') throw err;
          if (!err?.status) throw Object.assign(new Error('The media service did not answer. The job may still have started: check your balance before trying again.'), { code: 'UNKNOWN_OUTCOME' });
          last = err;
        }
      }
      throw last || new Error('The media service rejected the job.');
    },
  },
);

// ── Video Pages (the app's own owner-scoped page code, run as the key's owner) ──────────────────────
const PAGE_ID = z.string().regex(/^[A-Za-z0-9_-]{8,32}$/).describe('Page id from video_pages_list');
const pg = (client, body) => studio(client, 'pages', body);
customTools.push(
  { name: 'video_pages_list', risk: 'read', description: 'List your Video Pages.', input: {}, run: (a, client) => pg(client, { action: 'list' }) },
  { name: 'video_pages_get', risk: 'read', description: 'One Video Page.', input: { id: PAGE_ID }, run: (a, client) => pg(client, { action: 'get', id: a.id }) },
  {
    name: 'video_pages_create',
    description: 'Create a draft Video Page around a video (permanent https link). It is not public until video_pages_publish.',
    input: { title: z.string().max(200).optional(), video_url: z.string().url(), poster_url: z.string().url().optional(), duration: z.number().optional(), config: z.record(z.string(), z.any()).optional().describe('Page settings (sanitized by the app)') },
    run: (a, client) => pg(client, { action: 'create', ...a }),
  },
  { name: 'video_pages_update', description: 'Change a page title, poster or settings.', input: { id: PAGE_ID, title: z.string().max(200).optional(), poster_url: z.string().url().optional(), config: z.record(z.string(), z.any()).optional() }, run: (a, client) => pg(client, { action: 'update', ...a }) },
  { name: 'video_pages_publish', risk: 'publish', description: 'Make a Video Page public at its link.', input: { id: PAGE_ID }, run: (a, client) => pg(client, { action: 'publish', id: a.id }) },
  { name: 'video_pages_unpublish', description: 'Take a Video Page offline (it stays saved).', input: { id: PAGE_ID }, run: (a, client) => pg(client, { action: 'unpublish', id: a.id }) },
  { name: 'video_pages_delete', risk: 'destructive', description: 'Delete a Video Page and its stats.', input: { id: PAGE_ID }, run: (a, client) => pg(client, { action: 'delete', id: a.id }) },
  { name: 'video_pages_stats', risk: 'read', description: 'Views, plays, completions, clicks and leads for a page, plus per-contact activity.', input: { id: PAGE_ID }, run: (a, client) => pg(client, { action: 'stats', id: a.id }) },
  { name: 'video_pages_contacts', risk: 'read', description: 'Recipients of personalized links for a page.', input: { id: PAGE_ID }, run: (a, client) => pg(client, { action: 'contacts', id: a.id }) },
  { name: 'video_pages_add_contacts', description: 'Add recipients (up to 500 per call). Each contact is an object like { firstname, company, city }.', input: { id: PAGE_ID, contacts: z.array(z.record(z.string(), z.string())).min(1).max(500) }, run: (a, client) => pg(client, { action: 'add_contacts', id: a.id, contacts: a.contacts.map((fields) => ({ fields })) }) },
  { name: 'video_pages_remove_contact', risk: 'destructive', description: 'Remove a recipient.', input: { id: PAGE_ID, contact_id: z.string().min(6).max(40) }, run: (a, client) => pg(client, { action: 'remove_contact', id: a.id, contact_id: a.contact_id }) },
);

// ── Asset library (uploads and generated results, per user) ─────────────────────────────────────────
const lib = (client, method, extra) => studio(client, 'assets', { route: 'library', method, ...extra });
customTools.push(
  { name: 'assets_library_list', risk: 'read', description: 'List your asset library (uploads and saved results).', input: { kind: z.enum(['image', 'video', 'audio']).optional(), limit: z.number().int().min(1).max(200).optional() }, run: (a, client) => lib(client, 'GET', { query: { kind: a.kind, limit: a.limit } }) },
  { name: 'assets_library_add', description: 'Save a public https media URL to your asset library.', input: { url: z.string().url(), kind: z.enum(['image', 'video', 'audio']), name: z.string().max(200).optional() }, run: (a, client) => lib(client, 'POST', { body: { url: a.url, kind: a.kind, name: a.name, source: 'result' } }) },
  { name: 'assets_library_delete', risk: 'destructive', description: 'Remove an item from your asset library.', input: { id: z.string().uuid() }, run: (a, client) => lib(client, 'DELETE', { query: { id: a.id } }) },
);

// ── Generation history ──────────────────────────────────────────────────────────────────────────────
customTools.push(
  { name: 'history_list', risk: 'read', description: 'Your past generations, newest first (pass the returned cursor for the next page).', input: { limit: z.number().int().min(1).max(100).optional(), cursor: z.string().max(200).optional() }, run: (a, client) => client.raw('GET', `/api/v1/history?${new URLSearchParams({ limit: String(a.limit || 50), ...(a.cursor ? { cursor: a.cursor } : {}) })}`) },
  { name: 'history_delete_media', risk: 'destructive', description: 'Delete the stored media of one past generation (the files are removed; this cannot be undone).', input: { request_id: ID }, run: (a, client) => client.raw('DELETE', `/api/v1/predictions/${a.request_id}/media`) },
);

// ── Social publishing (accounts must already be connected in the app; connecting is a person's job) ─
customTools.push(
  { name: 'social_accounts_list', risk: 'read', description: 'Social accounts you connected in the app (use account ids in social_publish).', input: {}, run: (a, client) => studio(client, 'social', { action: 'accounts' }) },
  {
    name: 'social_publish', risk: 'publish',
    description: 'Post a video or image to one of your connected accounts (youtube, instagram, tiktok, facebook, linkedin, pinterest, threads, x). Checked against that platform\'s limits first. Needs confirm: true; costs a small fee.',
    input: { platform: z.enum(['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'pinterest', 'threads', 'x']), account_id: z.union([z.string(), z.number()]), media_url: z.string().url(), media_type: z.enum(['video', 'image']).optional(), title: z.string().max(200).optional(), caption: z.string().max(5000).optional(), tags: z.string().max(500).optional().describe('Comma separated'), settings: z.record(z.string(), z.any()).optional().describe('Platform settings, e.g. { privacy: "public" }') },
    run: (a, client) => studio(client, 'social', { action: 'publish', platform: a.platform, account_id: a.account_id, media_url: a.media_url, media_type: a.media_type, title: a.title, caption: a.caption, tags: a.tags, settings: a.settings }),
  },
  { name: 'social_publish_status', risk: 'read', description: 'Check a post started with social_publish.', input: { request_id: ID }, run: (a, client) => studio(client, 'social', { action: 'status', request_id: a.request_id }) },
);

// ── Edit tools (the Edit studio's tool cards, run through the catalog) ──────────────────────────────
customTools.push(
  {
    name: 'edit_tools_list', risk: 'read',
    description: 'The Edit studio\'s tools (slug, name, what it does) and the models each uses.',
    input: { query: z.string().max(80).optional() },
    run: async (a) => ({ tools: EDIT_TOOLS.filter((t) => !a.query || `${t.slug} ${t.name} ${t.description}`.toLowerCase().includes(a.query.toLowerCase())).map((t) => ({ slug: t.slug, name: t.name, description: t.description, default_model: getDefaultEditToolModel(t)?.model.id, models: getEditToolModels(t).map((m) => ({ id: m.model.id, kind: m.catalog })) })) }),
  },
  {
    name: 'edit_tool_run', timeoutMs: 900_000,
    description: 'Run one of the Edit studio\'s tools by slug (see edit_tools_list) with the model\'s inputs (prompt, image_url / images_list, video_url…). Uses the tool\'s default model unless you name another from its list.',
    input: { tool: z.string().min(1).max(80), model: z.string().max(120).optional(), inputs: z.record(z.string(), z.any()) },
    run: async (a, client) => {
      const tool = getEditToolBySlug(a.tool);
      if (!tool) throw Object.assign(new Error(`Unknown edit tool "${String(a.tool).slice(0, 40)}". Use edit_tools_list.`), { code: 'BAD_INPUT' });
      const models = getEditToolModels(tool);
      const picked = a.model ? models.find((m) => m.model.id === a.model) : getDefaultEditToolModel(tool);
      if (!picked) throw Object.assign(new Error(`That tool does not use "${String(a.model).slice(0, 60)}". Models: ${models.map((m) => m.model.id).join(', ')}`), { code: 'BAD_INPUT' });
      const { endpoint, payload } = catalog.buildRequest(picked.model.id, a.inputs || {});
      const submitted = await client.submit(endpoint, payload);
      const id = submitted.request_id || submitted.id;
      if (!id) return { status: 'completed', outputs: extractOutputs(submitted) };
      return { model: picked.model.id, ...(await client.wait(id, { timeoutMs: 900_000 })) };
    },
  },
);

// ── Workflows and agents: the calls the Workflows and Agents screens make ───────────────────────────
customTools.push(
  { name: 'workflow_get', risk: 'read', description: 'A workflow\'s definition (nodes and edges).', input: { workflow_id: ID }, run: (a, client) => client.raw('GET', `/workflow/get-workflow-def/${a.workflow_id}`) },
  { name: 'workflow_create', description: 'Create an empty workflow (open it in the Workflows studio to build it out).', input: { name: z.string().min(1).max(120).optional() }, run: (a, client) => client.raw('POST', '/workflow/create', { workflow_id: null, name: a.name || 'Untitled Workflow', edges: [], data: { nodes: [] } }) },
  { name: 'workflow_rename', description: 'Rename a workflow.', input: { workflow_id: ID, name: z.string().min(1).max(120) }, run: (a, client) => client.raw('POST', `/workflow/update-name/${a.workflow_id}`, { name: a.name }) },
  { name: 'workflow_delete', risk: 'destructive', description: 'Delete a workflow definition.', input: { workflow_id: ID }, run: (a, client) => client.raw('DELETE', `/workflow/delete-workflow-def/${a.workflow_id}`) },
  { name: 'agent_create', description: 'Create a persona agent (a system-prompt-driven assistant, no extra skills attached).', input: { name: z.string().min(1).max(120), system_prompt: z.string().min(1).max(8000), description: z.string().max(500).optional(), welcome_message: z.string().max(500).optional() }, run: (a, client) => client.raw('POST', '/agents', { name: a.name, description: a.description || null, system_prompt: a.system_prompt, welcome_message: a.welcome_message || null, skill_ids: [] }) },
);

// ── Photo Studio (the app's own route, with your saved generation key) ──────────────────────────────
const ps = (client, method, extra) => studio(client, 'photo-studio', { route: 'studio', method, ...extra });
customTools.push(
  { name: 'photo_studio_generate', description: 'Make a product photo in a style (starts a job; check it with photo_studio_status).', input: { style: z.string().min(1).max(200), brand_id: z.string().max(80).optional(), product_url: z.string().url().optional(), category: z.string().max(120).optional() }, run: (a, client) => ps(client, 'POST', { body: { style: a.style, brand_id: a.brand_id, product_url: a.product_url, category: a.category } }) },
  { name: 'photo_studio_status', risk: 'read', description: 'Check a Photo Studio job.', input: { request_id: ID }, run: (a, client) => ps(client, 'GET', { query: { requestId: a.request_id } }) },
  { name: 'photo_studio_history', risk: 'read', description: 'Your Photo Studio results.', input: { brand_id: z.string().max(80).optional(), page: z.number().int().min(1).optional(), page_size: z.number().int().min(1).max(100).optional() }, run: (a, client) => ps(client, 'GET', { query: { brand_id: a.brand_id, page: a.page, pageSize: a.page_size } }) },
);

// ── Data APIs: read-only lookups (SEO, lead enrichment, scraping/social-read, market data, web research) on your own key ──────
const DATA_API_NAME = z.string().min(2).max(80).describe('api_name from data_api_search');
const badInput = (message) => Object.assign(new Error(message), { code: 'BAD_INPUT' });
const dataApi = (name, input) => {
  const api = findDataApi(name);
  if (!api) throw badInput('Unknown data API. Use data_api_search to find the names.');
  const missing = (api.required_fields || []).filter((f) => input == null || input[f] === undefined || input[f] === '');
  if (missing.length) throw badInput(`Missing required input: ${missing.join(', ')}. Fields: ${(api.input_fields || []).join(', ')}.`);
  return api;
};
customTools.push(
  {
    name: 'data_api_search', risk: 'read',
    description: 'Search the read-only data APIs: SEO (backlinks, rankings), lead enrichment (companies, people, emails), scraping and social reads, market data and web research. Returns each one\'s name, inputs and listed price. Free; nothing is called.',
    input: { query: z.string().max(200).optional().describe('e.g. "backlinks", "company enrichment", "public posts"'), domain: z.enum(DATA_API_DOMAINS).optional(), limit: z.number().int().min(1).max(50).optional() },
    run: async (a) => searchDataApis(a),
  },
  {
    name: 'data_api_estimate', risk: 'read',
    description: 'Get the current price quote for one data API and input before calling it. Free.',
    input: { api_name: DATA_API_NAME, input: z.record(z.string(), z.any()).describe('The JSON input for that API (see its input_fields)') },
    run: async (a, client) => { const api = dataApi(a.api_name, a.input); return { api_name: api.api_name, quote: await client.estimate(api.api_name, a.input) }; },
  },
  {
    name: 'data_api_call', timeoutMs: 300_000,
    description: 'Run one data API lookup on your own credits. max_cost_usd is required: a fresh quote is fetched first and the call is refused, with nothing spent, if the quote is higher. Waits for the result unless wait is false.',
    input: { api_name: DATA_API_NAME, input: z.record(z.string(), z.any()).describe('The JSON input for that API'), max_cost_usd: z.number().min(0).max(1000).describe('The most you accept to spend on this call, in USD'), wait: z.boolean().optional() },
    run: async (a, client) => {
      const api = dataApi(a.api_name, a.input);
      const quote = await client.estimate(api.api_name, a.input);
      const cost = Number(quote?.cost);
      if (!Number.isFinite(cost)) throw badInput('Could not get a price quote for this call, so nothing was run.');
      if (cost > a.max_cost_usd) return { status: 'refused', reason: 'quote_above_limit', quoted_cost_usd: cost, max_cost_usd: a.max_cost_usd, message: 'The current quote is higher than max_cost_usd. Nothing was run or charged.' };
      const submitted = await client.submit(api.api_name, a.input);
      const id = submitted.request_id || submitted.id;
      if (!id) return { status: 'completed', quoted_cost_usd: cost, outputs: submitted.outputs || [], result: submitted };
      if (a.wait === false) return { status: 'processing', request_id: id, quoted_cost_usd: cost };
      return { quoted_cost_usd: cost, ...(await client.wait(id, { timeoutMs: 300_000 })) };
    },
  },
);

// ── VFX Studio (the app's own routes, with your saved generation key) and option lists the studios show ───────────
const vfxCall = (client, route, method, extra) => studio(client, 'vfx', { route, method, ...extra });
customTools.push(
  { name: 'vfx_effects_list', risk: 'read', description: 'The VFX Studio effect presets by category (AI Effects, Motion Controls, VFX). Pass one of these names as `effect` to vfx_generate. Free.', input: {}, run: (a, client) => studio(client, 'builders', { action: 'vfx_effects' }) },
  {
    name: 'vfx_generate',
    description: 'Apply a VFX Studio effect to an image (starts a job; check it with vfx_status). Uses your own generation key.',
    input: { image_url: z.string().url().describe('The picture to apply the effect to'), effect: z.string().min(1).max(100).describe('An effect name from vfx_effects_list'), prompt: z.string().max(1000).optional(), aspect_ratio: z.string().max(10).optional(), resolution: z.string().max(10).optional(), quality: z.string().max(10).optional(), duration: z.number().optional() },
    run: (a, client) => vfxCall(client, 'generate', 'POST', { body: { image_url: a.image_url, effect: a.effect, prompt: a.prompt, aspect_ratio: a.aspect_ratio, resolution: a.resolution, quality: a.quality, duration: a.duration } }),
  },
  { name: 'vfx_status', risk: 'read', description: 'Check a VFX job started with vfx_generate.', input: { request_id: ID }, run: (a, client) => vfxCall(client, 'status', 'GET', { query: { id: a.request_id } }) },
  { name: 'vfx_cancel', description: 'Stop waiting for a VFX job (best effort; the provider may still finish it).', input: { request_id: ID }, run: (a, client) => vfxCall(client, 'cancel', 'POST', { body: { request_id: a.request_id } }) },
  { name: 'photo_studio_styles', risk: 'read', description: 'The Photo Studio categories and the styles each offers. Pass a category and style to photo_studio_generate. Free.', input: {}, run: (a, client) => studio(client, 'builders', { action: 'photo_styles' }) },
);

customTools.push({
  name: 'usage_info', risk: 'read',
  description: 'Your SmartVideo GO account at a glance: generation credit balance.',
  input: {},
  run: async (a, client) => ({ balance: await client.balance() }),
});

// ── Cinema and Image studio prompt helpers (the app's own prompt code; free, nothing is generated) ─────────────────
const builder = (action) => (a, client) => client.studio('builders', { action, ...a });
customTools.push(
  { name: 'cinema_options', risk: 'read', description: 'Cinema Studio\'s camera bodies, lenses, focal lengths (mm) and apertures.', input: {}, run: builder('cinema_options') },
  { name: 'cinema_prompt', risk: 'read', description: 'Cinema Studio\'s camera and lens prompt: turns a scene description plus a camera, lens, focal length and aperture (from cinema_options) into the prompt the studio sends. Free; use the result with image_generate or video_generate.', input: { prompt: z.string().min(1).max(4000), camera: z.string().max(60), lens: z.string().max(60), focal_length: z.union([z.string(), z.number()]), aperture: z.string().max(10) }, run: builder('cinema_prompt') },
  { name: 'prompt_starters', risk: 'read', description: 'The Image studio\'s quick-start prompts and the enhancer tags (quality, lighting, mood, style) you can add to a prompt.', input: {}, run: builder('enhancers') },
);
