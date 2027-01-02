// Voice Studio's server side, for both SmartVideo apps. This file is the same, byte for byte, in
//   OpenHiggsBolt      src/lib/voiceStudio/core.mjs                   (used by app/api/voice/[...path]/route.ts)
//   remix-new-editor   netlify/functions/_shared/voiceStudio.mjs      (used by netlify/functions/voice-studio.mjs)
// Change it in both. Nothing is imported except node:crypto.
//
//   browser -> /api/voice/* -> here -> Supabase (voices, history, jobs, private files)
//                                  \-> Beam queue `smartvideo-voicestudio`: only from POST /generate, and only { job_id, app }
//   Beam worker -> /api/voice/worker (signed) -> here: claim, beat, finish, fail
//
// The host app signs the person in and checks their access, then passes the verified user id. Every query below is limited to that id and this app.
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

export const PREFIX = '/api/voice';
const REFS = 'voice-reference-audio';
const TAKES = 'voice-generated-speech';
const ENGINE = 'voxcpm2';
const LINK_SECONDS = 3600;
const MAX_REF_BYTES = 30 * 1024 * 1024;
const MAX_RECIPE = 20_000; // characters of JSON; a real one is well under 2,000
const UNUSED_MS = 24 * 3_600_000;
const TYPES = { wav: 'audio/wav', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', webm: 'audio/webm', mp4: 'video/mp4' };
const ID = /^[0-9a-f-]{36}$/;
const LIMITS = { characters: 10_000, active: 2, daily: 60_000, queue: 40, voices: 200 };
const BUSY = {
  busy: 'You already have voice jobs running. Wait for one to finish, then try again.',
  daily: 'You have reached today’s Voice Studio limit. Try again tomorrow.',
  full: 'Voice Studio is very busy right now. Try again in a few minutes.',
};

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (status, detail) => json({ detail }, status);
class Refused extends Error { constructor(status, detail) { super(detail); this.status = status; } }
const q = encodeURIComponent;

/** Settings from the environment. `limit()` lets each limit be changed without a release, e.g. VOICE_LIMIT_DAILY=100000. */
export function config(env = process.env) {
  const limit = (name) => { const n = Number(env[`VOICE_LIMIT_${name.toUpperCase()}`]); return Number.isInteger(n) && n > 0 ? n : LIMITS[name]; };
  return {
    url: String(env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
    key: env.SUPABASE_SERVICE_ROLE_KEY || '',
    beamUrl: env.VOICESTUDIO_BEAM_URL || '',
    beamToken: env.VOICESTUDIO_BEAM_TOKEN || '',
    workerSecret: env.VOICESTUDIO_WORKER_SECRET || '',
    limits: Object.fromEntries(Object.keys(LIMITS).map((k) => [k, limit(k)])),
  };
}

function supabase(cfg, fetchImpl) {
  const send = async (path, { method = 'GET', body, headers } = {}) => {
    const res = await fetchImpl(cfg.url + path, {
      method, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000),
      headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}`, 'Content-Type': 'application/json', ...headers },
    });
    if (!res.ok) throw new Error(`${method} ${path.split('?')[0]} failed (HTTP ${res.status})`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };
  const back = { Prefer: 'return=representation' };
  return {
    list: (table, query) => send(`/rest/v1/${table}?${query}`),
    one: async (table, query) => (await send(`/rest/v1/${table}?${query}&limit=1`))[0] || null,
    add: async (table, row) => (await send(`/rest/v1/${table}`, { method: 'POST', body: row, headers: back }))[0],
    addOnce: (table, row) => send(`/rest/v1/${table}`, { method: 'POST', body: row, headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' } }),
    set: (table, query, row) => send(`/rest/v1/${table}?${query}`, { method: 'PATCH', body: row, headers: back }),
    drop: (table, query) => send(`/rest/v1/${table}?${query}`, { method: 'DELETE', headers: back }),
    rpc: (name, args) => send(`/rest/v1/rpc/${name}`, { method: 'POST', body: args }),
    link: async (bucket, path, seconds = LINK_SECONDS) => cfg.url + '/storage/v1' + (await send(`/storage/v1/object/sign/${bucket}/${path}`, { method: 'POST', body: { expiresIn: seconds } })).signedURL,
    slot: async (bucket, path) => cfg.url + '/storage/v1' + (await send(`/storage/v1/object/upload/sign/${bucket}/${path}`, { method: 'POST', body: {} })).url,
    copy: (from, path, to, dest) => send('/storage/v1/object/copy', { method: 'POST', body: { bucketId: from, sourceKey: path, destinationBucket: to, destinationKey: dest } }),
    files: (bucket, prefix) => send(`/storage/v1/object/list/${bucket}`, { method: 'POST', body: { prefix, limit: 1000, sortBy: { column: 'created_at', order: 'asc' } } }),
    remove: (bucket, paths) => (paths.length ? send(`/storage/v1/object/${bucket}`, { method: 'DELETE', body: { prefixes: paths } }) : null),
  };
}

const text = (value, max) => (typeof value === 'string' ? value.normalize('NFC').trim().slice(0, max) : '');
const parsed = (value) => { if (value && typeof value === 'object') return value; try { const v = JSON.parse(value); return v && typeof v === 'object' ? v : null; } catch { return null; } };
/** A design recipe or its details, refused when oversized: the daily limit only counts the script. */
const details = (value) => { const v = parsed(value); if (v && JSON.stringify(v).length > MAX_RECIPE) throw new Refused(413, 'That voice description is too long.'); return v; };
const number = (value, low, high) => { const n = Number(value); return value === undefined || value === null || value === '' || !Number.isFinite(n) ? undefined : Math.min(high, Math.max(low, n)); };
const whole = (value, low, high) => { const n = number(value, low, high); return n === undefined ? undefined : Math.round(n); };
const seconds = (date) => (date ? new Date(date).getTime() / 1000 : null);

/** A voice the way VoiceStudio's GET /profiles gives it. */
export const profileOut = (r) => ({
  id: r.id, name: r.name, kind: r.kind, ref_audio_path: r.reference_path ? `${r.id}.wav` : null, locked_audio_path: '', ref_text: r.ref_text || '',
  instruct: r.instruct || '', language: r.language || 'Auto', seed: r.seed === null || r.seed === undefined ? null : Number(r.seed), personality: r.personality || '',
  vd_states: r.vd_states ? JSON.stringify(r.vd_states) : null, design_recipe: r.design_recipe ? JSON.stringify(r.design_recipe) : null,
  created_at: seconds(r.created_at), is_locked: 0, verified_own_voice: 0, consent_text: '', consent_recorded_at: null,
  consent_basis: r.consent_at ? 'speaker_permission' : '', consent_attested_at: r.consent_at || null, image_url: null,
  audio_url: r.reference_path ? `/profiles/${r.id}/audio?v=${new Date(r.updated_at).getTime()}` : null,
});

/** A take the way VoiceStudio's GET /history gives it. */
export const takeOut = (r, limit) => {
  const cut = limit && (r.text || '').length > limit;
  return {
    id: r.id, text: cut ? r.text.slice(0, limit) : r.text || '', ...(cut ? { text_truncated: true } : {}), transcript: cut ? '' : r.text || '',
    mode: r.mode || 'clone', language: r.language, instruct: r.instruct || '', profile_id: r.profile_id, audio_path: `${r.id}.wav`,
    duration_seconds: r.duration_s === null ? null : Number(r.duration_s), generation_time: r.gen_time_s === null ? null : Number(r.gen_time_s),
    seed: r.seed === null ? null : Number(r.seed), starred: r.starred ? 1 : 0,
    design_recipe: r.design_recipe ? JSON.stringify(r.design_recipe) : null, created_at: seconds(r.created_at),
  };
};

/** What a saved voice is described as. A take may only become the voice's sample while this is still what it was made from. */
const voiceWords = (profile) => (profile ? designWords(profile.design_recipe) || profile.instruct || '' : '');

/** The words that describe a designed voice: what the customer typed plus the details they picked. */
export function designWords(recipe) {
  if (!recipe) return '';
  const picks = Object.values({ ...(recipe.mapped || {}), ...(recipe.picks || {}) }).filter((v) => typeof v === 'string' && v && v !== 'Auto');
  const described = text(recipe.description, 2000);
  return [described, ...picks.filter((p) => !described.toLowerCase().includes(p.toLowerCase()))].filter(Boolean).join(', ');
}

/** True when the first bytes are a sound or video file of a kind we accept (never trust the name or the browser's type). */
export function looksLikeMedia(b) {
  const s = Buffer.from(b).toString('latin1');
  return (s.startsWith('RIFF') && s.slice(8, 12) === 'WAVE') || s.startsWith('ID3') || s.startsWith('fLaC') || s.startsWith('OggS')
    || s.slice(4, 8) === 'ftyp' || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
}

export function signature(secret, stamp, body) { return createHmac('sha256', secret).update(`${stamp}.${body}`).digest('hex'); }

/**
 * @param {{ app: 'go' | 'smartvid', env?: object, fetchImpl?: typeof fetch, now?: () => number }} options
 * @returns {{ worker: (req: Request) => Promise<Response>, customer: (req: Request, userId: string) => Promise<Response>, isWorker: (req: Request) => boolean }}
 */
export function createVoiceStudio({ app, env = process.env, fetchImpl = fetch, now = Date.now }) {
  const cfg = config(env);
  const db = supabase(cfg, fetchImpl);
  const mine = (user) => `app=eq.${app}&clerk_user_id=eq.${q(user)}`;
  const folder = (user) => `${app}/${user}`;
  const safeUser = (user) => /^[A-Za-z0-9_-]{3,80}$/.test(user);
  const routeOf = (req) => new URL(req.url).pathname.slice(PREFIX.length) || '/';
  const ready = () => cfg.url && cfg.key;

  async function checkedRef(user, ref, consent) {
    if (consent !== true) throw new Refused(400, 'Confirm that you may use this voice to continue.');
    const path = String(ref?.path || '');
    if (!path.startsWith(`${folder(user)}/`) || !/^[\w./-]+$/.test(path) || path.includes('..')) throw new Refused(400, 'Upload the recording again.');
    const res = await fetchImpl(await db.link(REFS, path, 60), { headers: { Range: 'bytes=0-31' }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Refused(400, 'The recording did not finish uploading. Try again.');
    const head = new Uint8Array(await res.arrayBuffer()).slice(0, 32);
    if (!looksLikeMedia(head)) { await db.remove(REFS, [path]); throw new Refused(415, 'Choose an audio or video file.'); }
    return path;
  }

  /** Deletes this customer's recordings that no saved voice uses after a day: uploads they never saved, or a delete that failed. */
  async function sweep(user) {
    try {
      const old = (await db.files(REFS, folder(user))).filter((f) => f.created_at && now() - new Date(f.created_at) > UNUSED_MS).map((f) => `${folder(user)}/${f.name}`);
      if (!old.length) return;
      const used = new Set((await db.list('voice_profiles', `${mine(user)}&select=reference_path&limit=1000`)).map((r) => r.reference_path));
      await db.remove(REFS, old.filter((p) => !used.has(p)));
    } catch (e) { console.error('[voice-studio] cleanup:', e?.message); } // tried again at the next upload
  }

  async function upload(user, body) {
    const ext = (/\.([a-z0-9]{2,4})$/i.exec(String(body.name || ''))?.[1] || 'wav').toLowerCase();
    if (!TYPES[ext]) throw new Refused(415, 'Use a WAV, MP3, M4A, AAC, OGG, FLAC, WebM or MP4 recording.');
    if (!(Number(body.size) > 0) || Number(body.size) > MAX_REF_BYTES) throw new Refused(413, 'Recordings can be up to 30 MB.');
    await sweep(user);
    const path = `${folder(user)}/${randomUUID()}.${ext}`;
    return json({ path, url: await db.slot(REFS, path), content_type: TYPES[ext] });
  }

  async function profiles(user, method, id, sub, body, link) {
    if (!id) {
      if (method === 'GET') return json((await db.list('voice_profiles', `${mine(user)}&order=created_at.desc&limit=${cfg.limits.voices}`)).map(profileOut));
      if (method !== 'POST') return fail(405, 'Not allowed.');
      const name = text(body.name, 120);
      if (!name) throw new Refused(400, 'A voice profile needs a name.');
      if ((await db.list('voice_profiles', `${mine(user)}&select=id&limit=${cfg.limits.voices}`)).length >= cfg.limits.voices) throw new Refused(409, `You can save up to ${cfg.limits.voices} voices. Delete one to add another.`);
      const design = body.kind === 'design';
      const row = { app, clerk_user_id: user, name, kind: design ? 'design' : 'clone', language: text(body.language, 60) || 'Auto', ref_text: text(body.ref_text, 2000), instruct: text(body.instruct, 2000), personality: text(body.personality, 200), seed: whole(body.seed, 0, 2 ** 31 - 1) ?? (design ? 42 : null) };
      if (design) Object.assign(row, { design_recipe: details(body.design_recipe), vd_states: details(body.vd_states) || {} });
      else Object.assign(row, { reference_path: await checkedRef(user, body.ref_audio, body.consent), reference_name: text(body.ref_audio?.name, 200), consent_at: new Date(now()).toISOString() });
      return json(profileOut(await db.add('voice_profiles', row)));
    }
    const where = `${mine(user)}&id=eq.${id}`;
    const row = ID.test(id) ? await db.one('voice_profiles', where) : null;
    if (!row) throw new Refused(404, 'That voice profile doesn’t exist. It may have been deleted from another tab.');
    if (sub === 'audio' && method === 'GET') {
      if (!row.reference_path) throw new Refused(404, 'Generate something with this voice first; that becomes its sample.');
      return link(REFS, row.reference_path);
    }
    if (sub === 'usage' && method === 'GET') return json({ generations: 0, dub_projects: [] });
    const patch = {};
    for (const [key, max] of [['name', 120], ['ref_text', 2000], ['instruct', 2000], ['language', 60], ['personality', 200]]) if (typeof body?.[key] === 'string') patch[key] = text(body[key], max);
    if ('name' in patch && !patch.name) throw new Refused(400, 'A voice profile needs a name.');
    if (sub === 'audio' && method === 'PUT') {
      if (row.kind !== 'clone') throw new Refused(409, 'Only cloned voices have a recording to replace.');
      patch.reference_path = await checkedRef(user, body.ref_audio, body.consent);
      patch.reference_name = text(body.ref_audio?.name, 200);
      patch.consent_at = new Date(now()).toISOString();
    } else if (sub) return fail(501, 'This part of Voice Studio is coming soon.');
    else if (method === 'GET') return json(profileOut(row));
    else if (method === 'DELETE') {
      if (row.reference_path) await db.remove(REFS, [row.reference_path]); // the recording goes first: a failure here keeps the voice visible
      await db.drop('voice_profiles', where);
      return json({ deleted: true });
    } else if (method !== 'PUT') return fail(405, 'Not allowed.');
    if (!Object.keys(patch).length) throw new Refused(400, 'Nothing to change.');
    if (row.kind === 'design' && 'instruct' in patch && patch.instruct !== (row.instruct || '')) Object.assign(patch, { design_recipe: patch.instruct ? { description: patch.instruct, picks: {} } : null, vd_states: {}, reference_path: null });
    const [saved] = await db.set('voice_profiles', where, { ...patch, updated_at: new Date(now()).toISOString() });
    if (row.reference_path && 'reference_path' in patch && patch.reference_path !== row.reference_path) await db.remove(REFS, [row.reference_path]);
    return json(profileOut(saved));
  }

  async function history(user, method, id, sub, body, params) {
    if (!id) {
      if (method === 'GET') {
        const [recent, starred] = await Promise.all([
          db.list('voice_generations', `${mine(user)}&order=created_at.desc&limit=50`),
          db.list('voice_generations', `${mine(user)}&starred=eq.true&order=created_at.desc&limit=200`)]);
        const seen = new Map([...recent, ...starred].map((r) => [r.id, r]));
        return json([...seen.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map((r) => takeOut(r, whole(params.get('text_limit'), 1, 100_000))));
      }
      if (method !== 'DELETE') return fail(405, 'Not allowed.');
      for (;;) { // the audio goes first, in batches the storage service accepts
        const rows = await db.list('voice_generations', `${mine(user)}&select=id,storage_path&limit=200`);
        if (!rows.length) return json({ cleared: true });
        await db.remove(TAKES, rows.map((r) => r.storage_path).filter(Boolean));
        await db.drop('voice_generations', `${mine(user)}&id=in.(${rows.map((r) => r.id).join(',')})`);
      }
    }
    const where = `${mine(user)}&id=eq.${id}`;
    const row = ID.test(id) ? await db.one('voice_generations', where) : null;
    if (!row) throw new Refused(404, 'That take no longer exists.');
    if (sub === 'starred' && method === 'PUT') { await db.set('voice_generations', where, { starred: body?.starred === true }); return json({ id, starred: body?.starred === true }); }
    if (sub) return fail(404, 'Not found.');
    if (method === 'GET') return json(takeOut(row));
    if (method !== 'DELETE') return fail(405, 'Not allowed.');
    if (row.storage_path) await db.remove(TAKES, [row.storage_path]);
    await db.drop('voice_generations', where);
    return json({ deleted: true });
  }

  async function generate(user, body) {
    const script = text(body.text, cfg.limits.characters + 1);
    if (!script) throw new Refused(400, 'Write something to say first.');
    if (script.length > cfg.limits.characters) throw new Refused(413, `Scripts can be up to ${cfg.limits.characters.toLocaleString('en-US')} characters. Split this one into parts.`);
    if (body.engine && body.engine !== ENGINE) throw new Refused(422, 'That voice engine is not available.');
    if (!cfg.beamUrl || !cfg.beamToken || !cfg.workerSecret) throw new Refused(503, 'Voice generation is not switched on yet.');

    const recipe = details(body.design_recipe);
    const profile = ID.test(String(body.profile_id || '')) ? await db.one('voice_profiles', `${mine(user)}&id=eq.${body.profile_id}`) : null;
    if (body.profile_id && !profile) throw new Refused(404, 'That voice profile doesn’t exist. It may have been deleted from another tab.');
    // The same rules VoiceStudio uses for a saved voice: what the request says wins, the voice fills the gaps.
    const asked = text(body.instruct, 2000) || designWords(recipe);
    const stored = voiceWords(profile);
    const edited = profile?.kind === 'design' && asked && asked !== stored;
    let ref = profile && !edited ? profile.reference_path : null;
    const uploaded = !profile && body.ref_audio ? await checkedRef(user, body.ref_audio, body.consent) : null;
    ref = ref || uploaded;
    const design = profile ? profile.kind === 'design' : !ref;
    const auto = text(body.language, 60).toLowerCase() === 'auto';
    const language = auto ? null : text(body.language, 60) || (profile?.language !== 'Auto' ? profile?.language : null) || null;
    const fields = {
      text: script, language: language || undefined, instruct: asked || stored || undefined,
      ref_text: ref ? text(body.ref_text, 2000) || profile?.ref_text || undefined : undefined,
      seed: whole(body.seed, 0, 2 ** 31 - 1) ?? (profile?.seed === null || profile?.seed === undefined ? randomInt(2 ** 31 - 1) : Number(profile.seed)),
      num_step: whole(body.num_step, 1, 30), guidance_scale: number(body.guidance_scale, 1, 5), speed: number(body.speed, 0.5, 2),
      effect_preset: /^[a-z0-9_-]{1,40}$/i.test(body.effect_preset || '') ? body.effect_preset : undefined, wav_bits: ['16', '24', '32'].includes(String(body.wav_bits)) ? String(body.wav_bits) : undefined,
      paragraph_gap_ms: whole(body.paragraph_gap_ms, 0, 5000), trim_engine_silence: body.trim_engine_silence === 'true' || undefined,
    };
    const input = { fields, ref_path: ref, uploaded: Boolean(uploaded), profile_id: edited ? null : profile?.id || null, voice_words: stored, mode: design ? 'design' : 'clone', design_recipe: recipe, language: auto ? 'Auto' : language };
    const [made] = await db.rpc('voice_enqueue_job', {
      p_app: app, p_user: user, p_type: 'generate', p_engine: ENGINE, p_input: input, p_characters: script.length,
      p_max_active: cfg.limits.active, p_max_daily_characters: cfg.limits.daily, p_max_queue: cfg.limits.queue,
    });
    if (made.refused) { if (uploaded) await db.remove(REFS, [uploaded]); throw new Refused(429, BUSY[made.refused]); }
    try {
      const res = await fetchImpl(cfg.beamUrl, { method: 'POST', headers: { Authorization: `Bearer ${cfg.beamToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ job_id: made.job_id, app }), signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`queue answered ${res.status}`);
    } catch (e) {
      console.error('[voice-studio] could not queue a job:', e?.message);
      // Only a job nobody has claimed: when just the answer was lost, Beam may already be working on it, and it carries on.
      const ended = await close(made.job_id, { status: 'failed', error: 'Voice generation could not be started. Try again in a moment.' }, input, 'pending');
      if (!ended) return json({ job_id: made.job_id }, 202);
      throw new Refused(502, 'Voice generation could not be started. Try again in a moment.');
    }
    return json({ job_id: made.job_id }, 202);
  }

  /** Ends an unfinished job once (a second call changes nothing) and deletes a one-off recording. */
  async function close(id, patch, input, from = 'pending,running') {
    const at = new Date(now()).toISOString();
    const rows = await db.set('voice_jobs', `app=eq.${app}&id=eq.${id}&status=in.(${from})`, { ...patch, finished_at: at, updated_at: at });
    if (rows.length && input?.uploaded && input.ref_path) await db.remove(REFS, [input.ref_path]).catch((e) => console.error('[voice-studio] recording left for the next cleanup:', e?.message));
    return rows[0] || null;
  }

  async function jobs(user, method, id, sub) {
    const row = ID.test(id || '') ? await db.one('voice_jobs', `${mine(user)}&id=eq.${id}`) : null;
    if (!row) throw new Refused(404, 'That job no longer exists.');
    if (sub === 'cancel' && method === 'POST') {
      const ended = await close(id, { status: 'cancelled' }, row.input);
      return json({ status: ended ? 'cancelled' : (await db.one('voice_jobs', `${mine(user)}&id=eq.${id}`))?.status || 'cancelled' });
    }
    if (sub || method !== 'GET') return fail(405, 'Not allowed.');
    const silent = row.status === 'running' ? now() - new Date(row.heartbeat_at) > 300_000 : row.status === 'pending' && now() - new Date(row.created_at) > 2_700_000;
    if (silent) {
      const error = 'This took too long to start or stopped responding. Try again.';
      await close(id, { status: 'failed', error }, row.input);
      return json({ status: 'failed', error });
    }
    const take = row.status === 'done' ? await db.one('voice_generations', `${mine(user)}&job_id=eq.${id}`) : null;
    if (row.status === 'done' && !take) return json({ status: 'failed', error: 'This take was deleted.' });
    return json({ status: row.status, error: row.error || undefined, ...(take ? { take: takeOut(take) } : {}) });
  }

  async function customer(req, user) {
    try {
      if (!ready()) throw new Refused(503, 'Voice Studio is not set up yet.');
      if (!safeUser(user)) throw new Refused(403, 'Your account could not be checked.');
      const method = req.method.toUpperCase();
      const url = new URL(req.url);
      const parts = routeOf(req).split('/').slice(1);
      if (method !== 'GET') {
        const origin = req.headers.get('origin');
        if (req.headers.get('x-requested-with') !== 'voicestudio' || (origin && new URL(origin).host !== url.host)) throw new Refused(403, 'This request did not come from Voice Studio.');
      }
      let body = {};
      if (method === 'POST' || method === 'PUT') {
        const raw = await req.text();
        if (raw.length > 400_000) throw new Refused(413, 'That request is too large.');
        if (raw) { body = parsed(raw); if (!body) throw new Refused(400, 'Invalid request.'); }
      }
      const link = async (bucket, path) => {
        const signed = await db.link(bucket, path);
        return url.searchParams.get('link') ? json({ url: signed }) : new Response(null, { status: 302, headers: { Location: signed, 'Cache-Control': 'no-store' } });
      };
      const [area, id, sub, extra] = parts;
      if (extra) return fail(404, 'Not found.');
      if (area === 'profiles') return await profiles(user, method, id, sub, body, link);
      if (area === 'history') return await history(user, method, id, sub, body, url.searchParams);
      if (area === 'jobs') return await jobs(user, method, id, sub);
      if (area === 'uploads' && !id && method === 'POST') return await upload(user, body);
      if (area === 'generate' && !id && method === 'POST') return await generate(user, body);
      if (area === 'audio' && !sub && method === 'GET') {
        const take = /^([0-9a-f-]{36})\.wav$/.exec(id || '')?.[1];
        const row = take ? await db.one('voice_generations', `${mine(user)}&id=eq.${take}`) : null;
        if (!row?.storage_path) throw new Refused(404, 'That audio no longer exists.');
        return await link(TAKES, row.storage_path);
      }
      return fail(404, 'Not found.');
    } catch (e) {
      if (e instanceof Refused) return fail(e.status, e.message);
      console.error('[voice-studio]', e?.message || e); // never customer text
      return fail(500, 'Voice Studio had a problem. Try again in a moment.');
    }
  }

  async function worker(req) {
    try {
      if (req.method !== 'POST') return fail(405, 'Not allowed.');
      if (!ready() || cfg.workerSecret.length < 32) return fail(503, 'Not set up.');
      const raw = await req.text();
      const stamp = req.headers.get('x-voice-timestamp') || '';
      const given = Buffer.from(req.headers.get('x-voice-signature') || '');
      const want = Buffer.from(signature(cfg.workerSecret, stamp, raw));
      if (!/^\d{10}$/.test(stamp) || Math.abs(now() / 1000 - Number(stamp)) > 300 || given.length !== want.length || !timingSafeEqual(given, want)) return fail(401, 'Bad signature.');
      const msg = JSON.parse(raw);
      const id = String(msg.job_id || '');
      if (!ID.test(id)) return fail(400, 'Bad job.');
      const at = new Date(now()).toISOString();
      const live = `app=eq.${app}&id=eq.${id}`;

      if (msg.action === 'claim') {
        const job = await db.one('voice_jobs', `${live}&status=eq.pending`);
        if (!job) return json({ state: 'stop' });
        // The links come first: if one fails, the job is still waiting and the worker can ask again.
        const { fields, ref_path: ref, profile_id: voiceId } = job.input;
        const put = await db.slot(TAKES, `${folder(job.clerk_user_id)}/${id}.wav`);
        let refUrl = null;
        try { if (ref) refUrl = await db.link(REFS, ref); } catch (e) {
          const voice = voiceId ? await db.one('voice_profiles', `${mine(job.clerk_user_id)}&id=eq.${voiceId}`) : null;
          if (!voiceId || voice?.reference_path === ref) throw e;
          await close(id, { status: 'failed', error: 'This voice was changed or deleted before the audio was made. Try again.' }, job.input);
          return json({ state: 'stop' });
        }
        if (!(await db.set('voice_jobs', `${live}&status=eq.pending`, { status: 'running', started_at: at, heartbeat_at: at, updated_at: at })).length) return json({ state: 'stop' });
        return json({ state: 'run', engine: job.engine, fields, put_url: put, ref_url: refUrl, ref_name: ref || null });
      }
      if (msg.action === 'beat') return json({ state: (await db.set('voice_jobs', `${live}&status=eq.running`, { heartbeat_at: at })).length ? 'run' : 'stop' });

      const job = await db.one('voice_jobs', live);
      if (!job) return json({ ok: true });
      const gpu = number(msg.gpu_seconds, 0, 86_400) ?? null;
      const path = `${folder(job.clerk_user_id)}/${id}.wav`;
      if (msg.action === 'fail') {
        await close(id, { status: msg.cancelled ? 'cancelled' : 'failed', error: text(msg.error, 400) || null, gpu_seconds: gpu }, job.input);
        if (job.status === 'cancelled') await db.set('voice_jobs', live, { gpu_seconds: gpu }); // cancelled by the customer: still record what it cost
        return json({ ok: true });
      }
      if (msg.action !== 'finish') return fail(400, 'Unknown action.');
      if (job.status === 'done') return json({ ok: true }); // a repeated message
      // 'failed' here means the worker was silent too long and then finished after all: the customer still gets the audio.
      if (!['running', 'failed'].includes(job.status)) { await db.remove(TAKES, [path]); await db.set('voice_jobs', live, { gpu_seconds: gpu }); return json({ ok: true }); }
      const { fields, mode, profile_id: profileId, design_recipe: recipe, language } = job.input;
      const length = number(msg.duration, 0, 86_400) ?? null;
      const voiceNow = async () => (profileId ? await db.one('voice_profiles', `${mine(job.clerk_user_id)}&id=eq.${profileId}`) : null);
      const before = await voiceNow();
      // The take is saved under the job's own id, so a repeated message cannot save it twice.
      await db.addOnce('voice_generations', { id, app, clerk_user_id: job.clerk_user_id, job_id: id, profile_id: before?.id || null, model: job.engine, text: fields.text, language, instruct: fields.instruct || null, mode, design_recipe: recipe || null, storage_path: path, duration_s: length, duration_ms: length === null ? null : Math.round(length * 1000), gen_time_s: number(msg.gen_time, 0, 86_400) ?? gpu, seed: whole(msg.seed, 0, 2 ** 31 - 1) ?? fields.seed });
      if (!(await close(id, { status: 'done', error: null, progress: 100, audio_seconds: length, gpu_seconds: gpu }, job.input, 'pending,running,failed'))) {
        if ((await db.one('voice_jobs', live))?.status !== 'cancelled') return json({ ok: true }); // the same message, twice at once
        await db.remove(TAKES, [path]); // cancelled while this was being saved
        await db.drop('voice_generations', `app=eq.${app}&id=eq.${id}`);
        await db.set('voice_jobs', live, { gpu_seconds: gpu });
        return json({ ok: true });
      }
      // A designed voice keeps its first short take as its sample, so it sounds the same every time after that.
      const voice = before?.kind === 'design' ? await voiceNow() : null;
      if (voice && voiceWords(voice) === job.input.voice_words && !voice.reference_path && length && length <= 30) {
        const sample = `${folder(job.clerk_user_id)}/${randomUUID()}.wav`;
        await db.copy(TAKES, path, REFS, sample);
        const saved = await db.set('voice_profiles', `${mine(job.clerk_user_id)}&id=eq.${voice.id}&reference_path=is.null`, { reference_path: sample, ref_text: fields.text.slice(0, 2000), updated_at: at });
        if (!saved.length) await db.remove(REFS, [sample]);
      }
      return json({ ok: true });
    } catch (e) {
      console.error('[voice-studio worker]', e?.message || e);
      return fail(500, 'Try again.');
    }
  }

  return { customer, worker, isWorker: (req) => routeOf(req) === '/worker' };
}
