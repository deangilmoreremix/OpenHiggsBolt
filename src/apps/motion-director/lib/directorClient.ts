/**
 * Browser side of the Motion Studio director: calls the capture / director
 * routes, re-validates what comes back, and applies edits to the store through
 * its existing mutators (prop/timing edits share one undo step; adding or
 * removing a clip pushes its own, as in `agentApply.ts`).
 */
import { DEMO_TEXTS } from '../demosrc/_generated/demoTexts';
import { parseTextMap } from './textOverrides';
import { findClip, useStore } from '../store';
import { CARDS } from '../cards/registry';
import type { ProjectData } from '../types';
import { motionCardId, motionTemplateTitle, resolveMotionTemplate } from '@/data/motionRecipeCatalog';
import {
  validateBrief,
  validateDirections,
  validateEditOps,
  validateMapping,
  validatePlan,
  type DirectionOptions,
  type DirectorBrief,
  type DirectorEditOp,
  type DirectorPlan,
  type MappingRow,
} from './directorPlan';
import type { SiteContent } from './filmChat';

export interface SiteCapture {
  url: string;
  title: string;
  /** True when the host ran out of time before a picture was taken: only the site's words and colours came back. */
  partial?: boolean;
  page: { url: string; width: number; height: number };
  crops: string[];
  /** What each crop shows, same order as `crops` (src/server/browserDiscovery CropInfo). */
  cropInfo?: Array<{ route: string; cut: 'card' | 'band'; width: number; height: number; text: string; imageShare: number; portraits: number; map: boolean }>;
  /** The site's own images (product shots, hero art), largest first. */
  images?: string[];
  /** The site's logo (transparent PNG), when one was found. */
  logo?: string | null;
  brand: { background: string | null; text: string | null; accent: string | null; fontFamily: string | null; surface?: string | null; field?: string | null; muted?: string | null; border?: string | null; bodyFont?: string | null; radius?: number | null };
  /** The site's pages found in its links (captured or not), for a targeted capture after the storyboard. */
  links?: Array<{ name: string; path: string; url: string }>;
  /** Every route captured, the page asked for first (upstream captures several routes of the site). */
  pages?: Array<{ name: string; path: string; url: string; width: number; height: number; layout?: CaptureLayout | null }>;
  /** Pictures of the site found by the asset finder (people, team, products…), with what each one shows. */
  assets?: Array<{ url: string; category: string; alt: string }>;
  /** Floating UI cutouts: the nav bar, and transparent PNGs of the search pill and main button. */
  cutouts?: { nav: string | null; search: string | null; button: string | null };
  /** The page with its cards hidden, for fly-in shots. */
  emptyPlate?: string | null;
  /** What the site says about itself: headline, section headings, calls to action. */
  content?: SiteContent | null;
  transient: boolean;
}

interface CaptureRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Element positions on a captured page, in page CSS px (upstream's layout.json). */
export interface CaptureLayout {
  pageH: number;
  sections: CaptureRect[];
  cards: CaptureRect[];
}

export class DirectorError extends Error {
  constructor(message: string, readonly code: string, readonly status: number, /** What the server says to wait before trying again (a rate limit), in ms. */ readonly retryAfterMs?: number) {
    super(message);
  }
}

/** A request that never answers must not leave the chat waiting: give up after `timeoutMs`. */
async function post<T>(path: string, body: unknown, timeoutMs = 0): Promise<T> {
  const controller = timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  const timedOut = () => new DirectorError(`it took longer than ${Math.round(timeoutMs / 1000)} seconds`, 'TIMEOUT', 408);
  let res: Response;
  let data: any;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller?.signal });
    // The timer keeps running while the body is read: headers can arrive and the body still stall.
    data = await res.json().catch((error) => {
      if (controller?.signal.aborted) throw error;
      return {};
    });
  } catch (error) {
    if (controller?.signal.aborted) throw timedOut();
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!res.ok) {
    const hdr = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(data?.retryAfterMs) ? Number(data.retryAfterMs) : Number.isFinite(hdr) && hdr > 0 ? hdr * 1000 : undefined;
    throw new DirectorError(String(data?.message || data?.error || `Request failed (${res.status})`), String(data?.code || data?.error || 'FAILED'), res.status, wait);
  }
  return data as T;
}

export { findSiteUrl } from './filmChat';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** How long one capture status request may take, body included. */
export const CAPTURE_POLL_TIMEOUT_MS = 15_000;

/**
 * Capture a site. On the host the server starts a background capture (a web request lasts only ~30 s, too
 * little to photograph a heavy page) and answers with a job id; this polls the job until it is done. Where the
 * capture runs inside the request (local development) the answer is the capture itself.
 */
export async function captureSite(
  url: string,
  opts: { onProgress?: (elapsedSec: number) => void; cancelled?: () => boolean; signal?: AbortSignal; pollMs?: number; maxWaitMs?: number; targeted?: boolean } = {},
): Promise<SiteCapture> {
  const start = () => post<SiteCapture & { jobId?: string }>('/api/motion-studio/capture', { url, ...(opts.targeted ? { targeted: true } : {}) }, 32_000);
  // A bare gateway error (no code of the app's own) is the host, not the capture: the first request after a deploy can
  // run past the host's time limit while the server starts. One more try, two seconds later.
  const first = await start().catch(async (error) => {
    if (!(error instanceof DirectorError) || ![502, 503, 504].includes(error.status) || error.code !== 'FAILED') throw error;
    await sleep(opts.pollMs ?? 2_000);
    if (opts.cancelled?.() || opts.signal?.aborted) throw new DirectorError('Stopped', 'CANCELLED', 0);
    return start();
  });
  if (!first.jobId) return first;
  const started = Date.now();
  // The quick capture takes about 2 minutes; the worker's watchdog ends a job at 4 (WORKER_WATCHDOG_MS, 240 s),
  // so the app waits just past it to read that last record, then the film goes on without the capture.
  const maxWait = opts.maxWaitMs ?? 245_000;
  let failures = 0;
  while (Date.now() - started < maxWait) {
    await sleep(opts.pollMs ?? 2_000);
    if (opts.cancelled?.() || opts.signal?.aborted) throw new DirectorError('Stopped', 'CANCELLED', 0);
    opts.onProgress?.(Math.round((Date.now() - started) / 1000));
    // Each poll has its own limit, body included: a status request that stalls is dropped and the next one goes out,
    // and a stopped build aborts the one in flight.
    const poll = new AbortController();
    const timer = setTimeout(() => poll.abort(), CAPTURE_POLL_TIMEOUT_MS);
    const onStop = () => poll.abort();
    opts.signal?.addEventListener('abort', onStop);
    try {
      let res: Response;
      let job: { state?: string; capture?: SiteCapture; code?: string; error?: string; timing?: Record<string, number> };
      try {
        res = await fetch(`/api/motion-studio/capture/status?jobId=${encodeURIComponent(first.jobId)}`, { cache: 'no-store', signal: poll.signal });
        job = (await res.json().catch((error) => {
          if (poll.signal.aborted) throw error;
          return {};
        })) as typeof job;
      } catch (error) {
        if (opts.signal?.aborted) throw new DirectorError('Stopped', 'CANCELLED', 0);
        if (poll.signal.aborted) throw new DirectorError('The capture status did not answer', 'POLL_TIMEOUT', 0);
        throw error;
      }
      if (!res.ok) throw new DirectorError(String(job.error || `Request failed (${res.status})`), String(job.code || 'FAILED'), res.status);
      if (job.state === 'done' && job.capture) return job.capture;
      if (job.state === 'error') {
        // Say where the time went, so a failure explains itself.
        const steps = Object.entries(job.timing ?? {}).filter(([, ms]) => typeof ms === 'number').map(([k, ms]) => `${k} ${(ms / 1000).toFixed(1)}s`).join(', ');
        throw new DirectorError(`${job.error || 'The page could not be captured'}${steps ? ` (${steps})` : ''}`, job.code || 'CAPTURE_FAILED', 422);
      }
      failures = 0;
    } catch (error) {
      // A poll that fails (network blip, record not visible yet) is tried again a few times; the capture goes on without it.
      if (error instanceof DirectorError && error.code === 'CANCELLED') throw error;
      if (error instanceof DirectorError && error.code !== 'NOT_FOUND' && error.status !== 0 && error.status < 500) throw error;
      if (++failures > 5) throw error;
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onStop);
    }
  }
  throw new DirectorError(`it took longer than ${Math.round(maxWait / 60_000 * 2) / 2} minutes`, 'TIMEOUT', 408);
}

/**
 * A director request. On the host the slow steps (the storyboard, shot adaptation, the reviews) run as a background job:
 * the server answers `202 { jobId }` (a web request is cut off after about 30 s there) and this polls the job until it
 * is done, then returns or throws exactly what the request itself would have. Elsewhere the answer comes at once.
 */
export async function directorPost<T>(body: unknown, timeoutMs = 0, opts: { pollMs?: number; maxWaitMs?: number } = {}): Promise<T> {
  const first = await post<T & { jobId?: string; state?: string }>('/api/motion-studio/director', body, timeoutMs);
  if (!first || typeof first !== 'object' || typeof first.jobId !== 'string' || first.state !== 'running') return first;
  const jobId = first.jobId;
  const started = Date.now();
  // The worker records a timeout after 5 minutes, so the app never waits longer than just past that.
  const maxWait = opts.maxWaitMs ?? Math.min(Math.max(timeoutMs, 60_000) + 120_000, 330_000);
  let failures = 0;
  let answer: DirectorError | null = null;
  while (Date.now() - started < maxWait) {
    await sleep(opts.pollMs ?? 2_000);
    const poll = new AbortController();
    const timer = setTimeout(() => poll.abort(), CAPTURE_POLL_TIMEOUT_MS);
    try {
      let res: Response;
      let job: { state?: string; status?: number; body?: any; code?: string; error?: string };
      try {
        res = await fetch(`/api/motion-studio/director/status?jobId=${encodeURIComponent(jobId)}`, { cache: 'no-store', signal: poll.signal });
        job = (await res.json().catch((error) => {
          if (poll.signal.aborted) throw error;
          return {};
        })) as typeof job;
      } catch (error) {
        if (poll.signal.aborted) throw new DirectorError('The director status did not answer', 'POLL_TIMEOUT', 0);
        throw error;
      }
      if (!res.ok) throw new DirectorError(String(job.error || `Request failed (${res.status})`), String(job.code || 'FAILED'), res.status);
      if (job.state === 'done') {
        const status = Number(job.status) || 200;
        const data = job.body ?? {};
        if (status >= 400) {
          const wait = Number.isFinite(data?.retryAfterMs) ? Number(data.retryAfterMs) : undefined;
          throw (answer = new DirectorError(String(data?.message || data?.error || `Request failed (${status})`), String(data?.code || data?.error || 'FAILED'), status, wait));
        }
        return data as T;
      }
      failures = 0;
    } catch (error) {
      // The job's own answer is final; a poll that fails (network blip, record not visible yet, storage down) is tried again.
      if (error === answer) throw error;
      if (error instanceof DirectorError && error.status > 0 && error.status < 500 && error.code !== 'NOT_FOUND') throw error;
      if (++failures > 5) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new DirectorError(`it took longer than ${Math.round(maxWait / 60_000)} minutes`, 'TIMEOUT', 408);
}

export async function requestPlan(body: {
  prompt: string;
  durationSec: number;
  aspectRatio: string;
  capture?: SiteCapture | null;
  brandKit?: Record<string, unknown> | null;
  /** Catalog shot ids the film must use, in this order (named in chat or picked in Templates). */
  requiredRecipes?: string[];
  /** 'inkpress': follow the Ink Press template structure. */
  template?: 'inkpress' | null;
  /** The feature → shot map (stage 2) the storyboard is written from. */
  mapping?: MappingRow[];
  /** The chosen shots' cards, in full (stage 2: "read the chosen cards in full"). */
  cards?: Array<{ id: string; text: string }>;
  /** The product's ground: cards of the other look family are ruled out. */
  siteGround?: 'dark' | 'light' | null;
}): Promise<DirectorPlan> {
  const { plan } = await directorPost<{ plan: unknown }>({
    mode: 'plan',
    prompt: body.prompt,
    durationSec: body.durationSec,
    aspectRatio: body.aspectRatio,
    capture: body.capture
      ? {
          title: body.capture.title,
          url: body.capture.url,
          brand: body.capture.brand,
          cropCount: body.capture.crops.length,
          pages: (body.capture.pages ?? []).map((p) => p.path),
          content: body.capture.content ?? null,
        }
      : null,
    brandKit: body.brandKit ?? null,
    requiredRecipes: body.requiredRecipes ?? [],
    template: body.template ?? null,
    mapping: body.mapping ?? [],
    cards: body.cards ?? [],
    siteGround: body.siteGround ?? null,
  }, 60_000);
  return validatePlan(plan, { targetSec: body.durationSec });
}

/** What the co-creation steps are asked with: the request, the site, and what the person has confirmed so far. */
export interface GuidedContext {
  prompt: string;
  durationSec: number;
  aspectRatio: string;
  capture?: SiteCapture | null;
  brandKit?: Record<string, unknown> | null;
  /** The person's answers and corrections, in order. */
  notes?: string[];
  /** The confirmed brief and chosen direction, as plain text. */
  brief?: string;
  direction?: string;
  /** Shots that must lead the mapping (named in chat or picked in Templates). */
  requiredRecipes?: string[];
  /** The product's ground ('dark' / 'light'): cards of the other look family are ruled out of the film. */
  siteGround?: 'dark' | 'light' | null;
}

const guidedBody = (mode: 'brief' | 'direction' | 'mapping', c: GuidedContext) => ({
  mode,
  prompt: c.prompt,
  durationSec: c.durationSec,
  aspectRatio: c.aspectRatio,
  capture: c.capture
    ? { title: c.capture.title, url: c.capture.url, brand: c.capture.brand, pages: (c.capture.pages ?? []).map((p) => p.path), content: c.capture.content ?? null }
    : null,
  brandKit: c.brandKit ?? null,
  notes: c.notes ?? [],
  siteGround: c.siteGround ?? null,
  brief: c.brief ?? '',
  direction: c.direction ?? '',
  requiredRecipes: c.requiredRecipes ?? [],
});

export const requestBrief = async (c: GuidedContext): Promise<DirectorBrief> =>
  validateBrief((await directorPost<{ brief: unknown }>(guidedBody('brief', c), 45_000)).brief);
export const requestDirections = async (c: GuidedContext): Promise<DirectionOptions> =>
  validateDirections((await directorPost<{ options: unknown }>(guidedBody('direction', c), 45_000)).options);
export const requestMapping = async (c: GuidedContext): Promise<MappingRow[]> =>
  validateMapping({ rows: (await directorPost<{ mapping: unknown }>(guidedBody('mapping', c), 45_000)).mapping });

/** Ask the director about the storyboard on the table. `revise` is true when the message asks for a change. */
export async function askDirector(body: { message: string; plan: DirectorPlan; capture?: SiteCapture | null }): Promise<{ reply: string; revise: boolean }> {
  const res = await directorPost<{ reply?: unknown; revise?: unknown }>({
    mode: 'chat',
    message: body.message,
    plan: body.plan,
    capture: body.capture ? { title: body.capture.title, url: body.capture.url, content: body.capture.content ?? null } : null,
  }, 30_000);
  return { reply: typeof res.reply === 'string' ? res.reply : '', revise: res.revise === true };
}

/** Ask the director to rewrite the template words of each shot scene from the site and the storyboard. */
export async function requestRetext(body: { plan: DirectorPlan; product: string; capture?: SiteCapture | null }): Promise<Record<number, Record<string, string>>> {
  const scenes = body.plan.scenes.map((sc, index) => ({ index, recipeId: sc.kind === 'shot' ? sc.recipeId : '', headline: sc.headline, feature: sc.feature ?? sc.caption }));
  const res = await directorPost<{ texts?: Record<string, Record<string, unknown>> }>({
    mode: 'retext',
    product: body.product,
    title: body.plan.title,
    scenes,
    capture: body.capture ? { title: body.capture.title, url: body.capture.url, content: body.capture.content ?? null } : null,
  }, 45_000);
  const out: Record<number, Record<string, string>> = {};
  for (const [k, pairs] of Object.entries(res.texts ?? {})) {
    for (const [from, to] of Object.entries(pairs ?? {})) if (typeof to === 'string' && to) (out[Number(k)] ??= {})[from] = to;
  }
  return out;
}

export interface FrameFinding {
  second: number;
  severity: 'fix' | 'check';
  text: string;
}

/** An independent model review of a few rendered frames against the design spec (needs the person's key). */
export async function requestFrameReview(body: { frames: Array<{ second: number; image: string }>; spec: unknown }): Promise<{ findings: FrameFinding[]; summary: string }> {
  const res = await directorPost<{ findings?: FrameFinding[]; summary?: string }>({ mode: 'review', frames: body.frames, spec: body.spec }, 50_000);
  return { findings: Array.isArray(res.findings) ? res.findings : [], summary: typeof res.summary === 'string' ? res.summary : '' };
}

/** One part of the stage 7 review (a group of shots, or the whole film): checklist answers ✓ / ✗ with seconds. */
export async function requestFinalReview(body: Record<string, unknown>): Promise<{ items: import('./finalReview').FinalReviewItem[]; summary: string }> {
  const res = await directorPost<{ items?: unknown[]; summary?: string }>({ mode: 'final-review', ...body }, 70_000);
  const items = (Array.isArray(res.items) ? res.items : []).filter((i): i is import('./finalReview').FinalReviewItem => Boolean(i && typeof i === 'object' && typeof (i as { id?: unknown }).id === 'string'));
  return { items, summary: typeof res.summary === 'string' ? res.summary : '' };
}

export interface AdaptRequest {
  recipe: string;
  source: string;
  layout?: unknown;
  /** The page's geometry in the shape the repaired recipes read (cards, rows, main): lib/customerLayout. */
  liveLayout?: unknown;
  screens?: number;
  crops?: number;
  brand?: { name?: string; accent?: string; background?: string; text?: string; font?: string };
  content?: unknown;
  /** What was wrong with the previous try (render errors, reviewer findings). */
  problems?: string[];
  /** The recipe's shot card in full (upstream's agent reads it before editing). */
  card?: string;
  /** The recipe as designed: entering / peak / settled frames (data URLs). */
  reference?: string[];
  /** The previous try as rendered, same three moments (data URLs), to compare with the reference. */
  stills?: string[];
}

/** The agent's rewrite of one recipe for the person's site (needs their key). The caller must still check the code. */
export async function requestAdapt(body: AdaptRequest): Promise<{ code: string; notes: string }> {
  const res = await directorPost<{ code?: string; notes?: string }>({ mode: 'adapt', ...body }, 55_000);
  if (typeof res.code !== 'string' || !res.code) throw new DirectorError('The agent returned no code', 'BAD_OUTPUT', 502);
  return { code: res.code, notes: typeof res.notes === 'string' ? res.notes : '' };
}

/** A recipe's shot card (markdown), as published by scripts/gen-demo-sources.mjs. */
export async function fetchRecipeCard(stem: string): Promise<string | null> {
  try {
    const res = await fetch(`/motion-studio/sources/${encodeURIComponent(stem)}.card.md`);
    return res.ok ? (await res.text()).slice(0, 30_000) : null;
  } catch {
    return null;
  }
}

/** The recipe's reference frames as designed (public/motion-studio/previews, entering / peak / settled), as data URLs. */
export async function fetchReferenceFrames(stem: string): Promise<string[]> {
  const out: string[] = [];
  for (const k of ['a', 'b', 'c']) {
    try {
      const res = await fetch(`/motion-studio/previews/${encodeURIComponent(stem)}-${k}.jpg`);
      if (!res.ok) continue;
      const blob = await res.blob();
      out.push(await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      }));
    } catch {
      /* a missing frame is fine */
    }
  }
  return out;
}

/** A recipe's source text, as published by scripts/gen-demo-sources.mjs. */
export async function fetchRecipeSource(stem: string): Promise<string | null> {
  try {
    const res = await fetch(`/motion-studio/sources/${encodeURIComponent(stem)}.tsx.txt`);
    if (res.status === 404) throw new SourcesUnavailableError(stem);
    return res.ok ? await res.text() : null;
  } catch (error) {
    if (error instanceof SourcesUnavailableError) throw error;
    return null;
  }
}

/**
 * The recipe sources the adapter reads (public/motion-studio/sources, written by scripts/gen-demo-sources.mjs during the
 * build) are not served. That is a deployment problem, not the model's: say so instead of "did not pass its checks".
 */
export class SourcesUnavailableError extends Error {
  constructor(readonly stem: string) {
    super(`The recipe sources are not deployed (/motion-studio/sources/${stem}.tsx.txt returned 404). Shots keep their plain recipes; this is a build problem, not a model failure.`);
  }
}

/** The editable text prop of a card, if it has one. */
const textKey = (cardId: string): string | null => {
  if (cardId === 'inkpress-title-card' || cardId === 'inkpress-caption') return 'text';
  if (cardId === 'text-basic') return 'content';
  if (cardId.startsWith('demo:')) return 'title';
  return null;
};

/** Compact clip list sent to the director for an edit. */
export function clipsForDirector(project: ProjectData) {
  return project.tracks.flatMap((track) =>
    track.clips.map((c) => {
      const key = textKey(c.cardId);
      const card = CARDS[c.cardId];
      return {
        id: c.id,
        recipe: `${c.cardId}${card?.nameEn ? ` (${card.nameEn})` : ''} on ${track.name}`,
        label: c.label ?? '',
        text: key ? String(c.props?.[key] ?? '') : '',
        seconds: Math.round((c.duration / project.fps) * 10) / 10,
        // The words this shot draws, so the director can rewrite them with set_texts.
        strings: c.cardId.startsWith('demo:') ? (DEMO_TEXTS[c.cardId.slice(5)] ?? []).slice(0, 40) : [],
      };
    }),
  );
}

export async function requestEdit(instruction: string, project: ProjectData): Promise<{ reply: string; ops: DirectorEditOp[] }> {
  const clips = clipsForDirector(project);
  const raw = await directorPost<unknown>({ mode: 'edit', instruction, clips });
  return validateEditOps(raw, new Set(clips.map((c) => c.id)));
}

/** Apply validated director ops to the store. Returns the number applied. */
export function applyDirectorOps(ops: DirectorEditOp[]): number {
  if (!ops.length) return 0;
  const store = useStore.getState();
  store.commit();
  let applied = 0;
  for (const op of ops) {
    const s = useStore.getState();
    const fps = s.project.fps;
    if (op.op === 'set_palette') {
      if (op.background) s.setBackground(op.background);
      for (const track of s.project.tracks) {
        for (const c of track.clips) {
          if (c.cardId === 'inkpress-title-card') s.updateClipProps(c.id, { ...(op.background && { bg: op.background }), ...(op.text && { ink: op.text }), ...(op.accent && { accent: op.accent }) });
          else if (c.cardId === 'bg-paper' && op.background) s.updateClipProps(c.id, { color: op.background });
          else if ((c.cardId.startsWith('demo:') || c.cardId === 'inkpress-caption') && op.accent) s.updateClipProps(c.id, { accent: op.accent });
        }
      }
      applied++;
      continue;
    }
    if (op.op === 'add_shot') {
      const template = resolveMotionTemplate(op.recipeId);
      const cardId = template ? motionCardId(template) : '';
      if (!CARDS[cardId]) continue;
      const after = op.afterClipId ? findClip(s.project, op.afterClipId) : null;
      const shotsTrack = after?.track ?? s.project.tracks.find((t) => t.clips.some((c) => c.cardId.startsWith('demo:'))) ?? s.project.tracks[0];
      const at = after ? after.clip.start + after.clip.duration : shotsTrack ? Math.max(0, ...shotsTrack.clips.map((c) => c.start + c.duration)) : 0;
      // Ripple later clips on that track so the new shot does not overlap them.
      const frames = Math.round(op.seconds * fps);
      if (shotsTrack) for (const c of shotsTrack.clips) if (c.start >= at) s.updateClip(c.id, { start: c.start + frames });
      s.addClip(cardId, shotsTrack?.id, at, { props: { title: op.text }, label: template ? motionTemplateTitle(template).slice(0, 24) : undefined });
      const added = useStore.getState().selectedClipId;
      if (added) useStore.getState().updateClip(added, { duration: frames });
      applied++;
      continue;
    }
    const hit = findClip(s.project, op.clipId);
    if (!hit) continue;
    if (op.op === 'set_text') {
      const key = textKey(hit.clip.cardId);
      if (!key) continue;
      s.updateClipProps(op.clipId, { [key]: op.text });
    } else if (op.op === 'set_texts') {
      if (!hit.clip.cardId.startsWith('demo:')) continue;
      s.updateClipProps(op.clipId, { texts: { ...parseTextMap(hit.clip.props.texts), [op.from]: op.to } });
    } else if (op.op === 'set_duration') {
      s.updateClip(op.clipId, { duration: Math.max(2, Math.round(op.seconds * fps)) });
    } else if (op.op === 'remove') {
      s.removeClip(op.clipId);
    } else if (op.op === 'replace_recipe') {
      const template = resolveMotionTemplate(op.recipeId);
      const cardId = template ? motionCardId(template) : '';
      if (!CARDS[cardId]) continue;
      s.updateClip(op.clipId, { cardId, inOffset: 0 });
    }
    applied++;
  }
  return applied;
}

/**
 * A stock B-roll clip for these search words (POST /api/motion-studio/broll): the `pick`-th suitable
 * Pexels result, copied into storage. `null` when the search finds no suitable clip.
 */
export async function fetchBroll(query: string, pick = 0, orientation: 'landscape' | 'portrait' | 'square' = 'landscape'): Promise<import('./broll').BrollClip | null> {
  const res = await post<{ clip?: unknown }>('/api/motion-studio/broll', { query, pick, orientation }, 30_000);
  const { cleanBrollClip } = await import('./broll');
  return cleanBrollClip(res.clip) ?? null;
}

/** One sound effect from Freesound for a film cue (CC0, or CC BY with `license: 'by'`), copied into the caller's media folder. */
export async function fetchSfx(query: string, maxDuration: number, pick = 0, license: 'cc0' | 'by' = 'cc0'): Promise<import('./freesound').FreesoundSound | null> {
  const res = await post<{ sound?: unknown }>('/api/motion-studio/sfx', { query, maxDuration, pick, license }, 40_000);
  const s = res.sound as Record<string, unknown> | null | undefined;
  if (!s || typeof s !== 'object') return null;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const url = str(s.url);
  if (!/^https:\/\//.test(url) || !/^fs:[0-9]+$/.test(str(s.id))) return null;
  const page = str(s.pageUrl);
  return {
    id: str(s.id),
    title: str(s.title).slice(0, 120),
    author: str(s.author).slice(0, 80),
    pageUrl: /^https:\/\/freesound\.org\//.test(page) ? page : 'https://freesound.org',
    license: typeof s.license === 'string' ? s.license : null,
    licenseUrl: str(s.licenseUrl),
    url,
    durationSec: Number(s.durationSec) || 0,
    query: str(s.query),
    pick: Number.isInteger(s.pick) ? (s.pick as number) : 0,
  };
}
