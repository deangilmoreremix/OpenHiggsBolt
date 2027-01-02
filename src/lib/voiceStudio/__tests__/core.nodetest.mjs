// npm run test:voice-studio
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createVoiceStudio, designWords, looksLikeMedia, signature } from '../core.mjs';
import { fakeSupabase } from './fakeSupabase.mjs';

const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite').catch((e) => { if (process.env.PGLITE) throw e; return {}; });
const skip = PGlite ? false : 'PGlite is not installed';
const SECRET = 'w'.repeat(40);
const WAV = Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt '), Buffer.alloc(64)]);
let supa; let beam; let queue; let beamStatus = 200; let env;

before(async () => {
  if (skip) return;
  supa = await fakeSupabase(PGlite, fileURLToPath(new URL('../../../../supabase/migrations', import.meta.url)));
  beam = createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; queue.push({ auth: req.headers.authorization, ...JSON.parse(b) }); res.writeHead(beamStatus, { 'content-type': 'application/json' }); res.end('{"task_id":"t"}'); });
  await new Promise((r) => beam.listen(0, '127.0.0.1', r));
  env = { SUPABASE_URL: supa.url, SUPABASE_SERVICE_ROLE_KEY: 'service', VOICESTUDIO_BEAM_URL: `http://127.0.0.1:${beam.address().port}`, VOICESTUDIO_BEAM_TOKEN: 'beam', VOICESTUDIO_WORKER_SECRET: SECRET };
});
after(async () => { if (!skip) { beam.close(); await supa.close(); } });
beforeEach(async () => { queue = []; beamStatus = 200; if (!skip) { await supa.db.exec('truncate voice_jobs, voice_profiles, voice_generations cascade'); supa.files.clear(); supa.ages.clear(); supa.broken.clear(); } });

const studio = (app = 'go', extra = {}) => createVoiceStudio({ app, env: { ...env, ...extra } });
async function call(user, method, path, body, { app = 'go', headers = {}, extra } = {}) {
  const res = await studio(app, extra).customer(new Request(`https://site.test/api/voice${path}`, { method, headers: { 'x-requested-with': 'voicestudio', ...headers }, body: body && JSON.stringify(body) }), user);
  return { status: res.status, location: res.headers.get('location'), body: res.status === 302 ? null : await res.json() };
}
async function work(action, job_id, more = {}, { app = 'go', secret = SECRET, at = Date.now() } = {}) {
  const body = JSON.stringify({ action, job_id, ...more }); const stamp = String(Math.floor(at / 1000));
  const res = await studio(app).worker(new Request('https://site.test/api/voice/worker', { method: 'POST', body, headers: { 'x-voice-timestamp': stamp, 'x-voice-signature': signature(secret, stamp, body) } }));
  return { status: res.status, body: await res.json() };
}
async function record(user, data = WAV, opts) {
  const { body } = await call(user, 'POST', '/uploads', { name: 'me.wav', size: data.length }, opts);
  await fetch(body.url, { method: 'PUT', body: data });
  return { path: body.path, name: 'me.wav' };
}
const voice = async (user, name = 'Mine', opts) => (await call(user, 'POST', '/profiles', { name, kind: 'clone', consent: true, ref_audio: await record(user, WAV, opts), ref_text: 'hello' }, opts)).body;
async function render(user, body, more = { duration: '3.5', gen_time: '1.2' }) {
  const { body: { job_id } } = await call(user, 'POST', '/generate', body);
  const claim = (await work('claim', job_id)).body;
  await fetch(claim.put_url, { method: 'PUT', body: WAV });
  await work('finish', job_id, { gpu_seconds: 4, ...more });
  return { job_id, claim };
}

test('a cloned voice: upload, save, speak, listen, delete everything', { skip }, async () => {
  const mine = await voice('user_ann');
  assert.equal(mine.kind, 'clone'); assert.ok(mine.audio_url.startsWith(`/profiles/${mine.id}/audio?v=`)); assert.equal(mine.consent_basis, 'speaker_permission');
  const { job_id, claim } = await render('user_ann', { text: 'Good morning', profile_id: mine.id, language: 'English' });
  assert.deepEqual(queue, [{ auth: 'Bearer beam', job_id, app: 'go' }]); // nothing personal in the queue
  assert.equal(claim.fields.text, 'Good morning'); assert.equal(claim.fields.ref_text, 'hello'); assert.ok(claim.ref_url);
  const job = (await call('user_ann', 'GET', `/jobs/${job_id}`)).body;
  assert.equal(job.status, 'done'); assert.equal(job.take.duration_seconds, 3.5); assert.equal(job.take.mode, 'clone');
  const audio = await call('user_ann', 'GET', `/audio/${job.take.audio_path}`);
  assert.equal(audio.status, 302); assert.equal(Buffer.from(await (await fetch(audio.location)).arrayBuffer()).compare(WAV), 0);
  assert.deepEqual((await call('user_ann', 'GET', '/history')).body.map((t) => t.text), ['Good morning']);
  assert.deepEqual((await call('user_ann', 'GET', '/history?text_limit=4')).body.map((t) => [t.text, t.text_truncated]), [['Good', true]]);
  await call('user_ann', 'DELETE', `/profiles/${mine.id}`); await call('user_ann', 'DELETE', '/history');
  assert.equal(supa.files.size, 0);
  const row = (await supa.db.query('select gpu_seconds, characters, audio_seconds from voice_jobs')).rows[0];
  assert.deepEqual([Number(row.gpu_seconds), row.characters, Number(row.audio_seconds)], [4, 12, 3.5]);
});

test('nobody reaches another account, or the same id in the other app', { skip }, async () => {
  const mine = await voice('user_ann'); const { job_id } = await render('user_ann', { text: 'Secret', profile_id: mine.id });
  for (const [user, app] of [['user_bob', 'go'], ['user_ann', 'smartvid']]) {
    assert.deepEqual((await call(user, 'GET', '/profiles', null, { app })).body, []); assert.deepEqual((await call(user, 'GET', '/history', null, { app })).body, []);
    for (const [m, p, b] of [['GET', `/profiles/${mine.id}`], ['GET', `/profiles/${mine.id}/audio`], ['PUT', `/profiles/${mine.id}`, { name: 'x' }], ['DELETE', `/profiles/${mine.id}`], ['GET', `/history/${job_id}`], ['DELETE', `/history/${job_id}`], ['PUT', `/history/${job_id}/starred`, { starred: true }], ['GET', `/audio/${job_id}.wav`], ['GET', `/jobs/${job_id}`], ['POST', `/jobs/${job_id}/cancel`], ['POST', '/generate', { text: 'x', profile_id: mine.id }]])
      assert.equal((await call(user, m, p, b, { app })).status, 404, `${app} ${m} ${p}`);
  }
  const stolen = await record('user_ann');
  assert.equal((await call('user_bob', 'POST', '/profiles', { name: 'x', kind: 'clone', consent: true, ref_audio: stolen })).status, 400);
  assert.equal((await work('claim', job_id, {}, { app: 'smartvid' })).body.state, 'stop');
});

test('consent, file type and size are checked on the server', { skip }, async () => {
  const ref_audio = await record('user_ann');
  assert.equal((await call('user_ann', 'POST', '/profiles', { name: 'x', kind: 'clone', ref_audio })).status, 400);
  const fake = await record('user_ann', Buffer.from('<html>not audio at all, really not</html>'));
  assert.equal((await call('user_ann', 'POST', '/profiles', { name: 'x', kind: 'clone', consent: true, ref_audio: fake })).status, 415);
  assert.equal(supa.files.has(`voice-reference-audio/${fake.path}`), false);
  assert.equal((await call('user_ann', 'POST', '/uploads', { name: 'a.exe', size: 5 })).status, 415);
  assert.equal((await call('user_ann', 'POST', '/uploads', { name: 'a.wav', size: 40e6 })).status, 413);
  assert.ok(looksLikeMedia(Buffer.from([0xff, 0xfb, 0x90, 0])) && !looksLikeMedia(Buffer.from('MZ')));
});

test('a designed voice keeps its first take as its sample', { skip }, async () => {
  const recipe = { description: 'calm narrator', picks: { Gender: 'male' }, mapped: {} };
  const made = (await call('user_ann', 'POST', '/profiles', { name: 'Narrator', kind: 'design', design_recipe: JSON.stringify(recipe), vd_states: '{}', seed: '7' })).body;
  const first = await render('user_ann', { text: 'One', profile_id: made.id, design_recipe: JSON.stringify(recipe) });
  assert.equal(first.claim.fields.instruct, 'calm narrator, male'); assert.equal(first.claim.fields.seed, 7); assert.equal(first.claim.ref_url, null);
  const second = await render('user_ann', { text: 'Two', profile_id: made.id });
  assert.ok(second.claim.ref_url); assert.equal(second.claim.fields.ref_text, 'One');
  const edited = await render('user_ann', { text: 'Three', profile_id: made.id, design_recipe: JSON.stringify({ ...recipe, description: 'angry pirate' }) });
  assert.equal(edited.claim.ref_url, null); assert.match(edited.claim.fields.instruct, /angry pirate/);
  assert.equal(designWords({ description: '', picks: { Age: 'Auto' } }), '');
});

test('limits hold, even for clicks at the same moment', { skip }, async () => {
  const many = await Promise.all(Array.from({ length: 6 }, () => call('user_ann', 'POST', '/generate', { text: 'hi' })));
  assert.equal(many.filter((r) => r.status === 202).length, 2); assert.equal(queue.length, 2);
  assert.equal((await call('user_bob', 'POST', '/generate', { text: 'hi' })).status, 202);
  assert.match((await call('user_cat', 'POST', '/generate', { text: 'x'.repeat(40) }, { extra: { VOICE_LIMIT_DAILY: '30' } })).body.detail, /today/);
  assert.equal((await call('user_dan', 'POST', '/generate', { text: 'x'.repeat(10_001) })).status, 413);
});

test('cancelling stops the worker and saves nothing', { skip }, async () => {
  const waiting = (await call('user_ann', 'POST', '/generate', { text: 'a' })).body.job_id;
  await call('user_ann', 'POST', `/jobs/${waiting}/cancel`);
  assert.equal((await work('claim', waiting)).body.state, 'stop');
  const ref_audio = await record('user_ann');
  const running = (await call('user_ann', 'POST', '/generate', { text: 'b', consent: true, ref_audio })).body.job_id;
  const { put_url } = (await work('claim', running)).body;
  assert.equal((await work('claim', running)).body.state, 'stop'); // delivered twice: rendered once
  await call('user_ann', 'POST', `/jobs/${running}/cancel`);
  assert.equal((await work('beat', running)).body.state, 'stop');
  await fetch(put_url, { method: 'PUT', body: WAV }); await work('finish', running, { duration: '1', gpu_seconds: 9 });
  assert.equal(supa.files.size, 0); assert.deepEqual((await call('user_ann', 'GET', '/history')).body, []);
  assert.equal(Number((await supa.db.query(`select gpu_seconds from voice_jobs where id='${running}'`)).rows[0].gpu_seconds), 9);
});

test('a repeated finish saves one take; a dead worker frees the customer; a retry works', { skip }, async () => {
  const { job_id } = await render('user_ann', { text: 'once' }); await work('finish', job_id, { duration: '3' });
  const twin = (await call('user_ann', 'POST', '/generate', { text: 'twin' })).body.job_id; await work('claim', twin);
  assert.deepEqual((await Promise.all([work('finish', twin), work('finish', twin)])).map((r) => r.status), [200, 200]);
  await call('user_ann', 'DELETE', `/history/${twin}`);
  assert.equal((await call('user_ann', 'GET', '/history')).body.length, 1);
  const dead = (await call('user_ann', 'POST', '/generate', { text: 'x' })).body.job_id; await work('claim', dead);
  await supa.db.exec(`update voice_jobs set heartbeat_at = now() - interval '10 minutes' where id='${dead}'`);
  assert.equal((await call('user_ann', 'GET', `/jobs/${dead}`)).body.status, 'failed');
  await render('user_ann', { text: 'x' }); assert.equal((await call('user_ann', 'GET', '/history')).body.length, 2);
});

test('the worker door needs a fresh, correct signature', { skip }, async () => {
  const id = (await call('user_ann', 'POST', '/generate', { text: 'a' })).body.job_id;
  assert.equal((await work('claim', id, {}, { secret: 'x'.repeat(40) })).status, 401);
  assert.equal((await work('claim', id, {}, { at: Date.now() - 3_600_000 })).status, 401);
  assert.equal((await work('claim', id)).body.state, 'run');
});

test('reads never reach Beam; another site cannot write; Beam being down is reported', { skip }, async () => {
  for (const p of ['/profiles', '/history']) await call('user_ann', 'GET', p);
  assert.equal(queue.length, 0);
  assert.equal((await call('user_ann', 'POST', '/generate', { text: 'x' }, { headers: { origin: 'https://evil.test' } })).status, 403);
  assert.equal((await call('user_ann', 'POST', '/generate', { text: 'x' }, { extra: { VOICESTUDIO_BEAM_URL: '' } })).status, 503);
  beamStatus = 500;
  assert.equal((await call('user_ann', 'POST', '/generate', { text: 'x' })).status, 502);
  assert.equal((await supa.db.query('select status from voice_jobs')).rows[0].status, 'failed');
});

test('cancelling after the GPU started still uses the daily allowance', { skip }, async () => {
  const extra = { VOICE_LIMIT_DAILY: '10' };
  const waiting = (await call('user_ann', 'POST', '/generate', { text: 'x'.repeat(8) }, { extra })).body.job_id; await call('user_ann', 'POST', `/jobs/${waiting}/cancel`);
  const started = (await call('user_ann', 'POST', '/generate', { text: 'x'.repeat(8) }, { extra })).body.job_id; // never started: given back
  await work('claim', started); await call('user_ann', 'POST', `/jobs/${started}/cancel`);
  assert.equal((await call('user_ann', 'POST', '/generate', { text: 'x'.repeat(8) }, { extra })).status, 429);
});

test('a take made from an old description never becomes the sample of the new one', { skip }, async () => {
  const made = (await call('user_ann', 'POST', '/profiles', { name: 'N', kind: 'design', instruct: 'calm', design_recipe: { description: 'calm', picks: {} } })).body;
  const id = (await call('user_ann', 'POST', '/generate', { text: 'One', profile_id: made.id })).body.job_id;
  const { put_url } = (await work('claim', id)).body; await fetch(put_url, { method: 'PUT', body: WAV });
  await call('user_ann', 'PUT', `/profiles/${made.id}`, { instruct: 'angry' });
  await work('finish', id, { duration: '2' });
  assert.equal((await call('user_ann', 'GET', `/profiles/${made.id}`)).body.audio_url, null);
  assert.equal((await call('user_ann', 'POST', '/generate', { text: 'x', design_recipe: { description: 'x'.repeat(30_000) } })).status, 413);
});

test('trouble on the way does not lose work', { skip }, async () => {
  const late = (await call('user_ann', 'POST', '/generate', { text: 'late' })).body.job_id;
  supa.broken.add('/upload/sign/'); assert.equal((await work('claim', late)).status, 500);
  const { put_url } = (await work('claim', late)).body; await fetch(put_url, { method: 'PUT', body: WAV }); // the second try works
  await supa.db.exec(`update voice_jobs set heartbeat_at = now() - interval '10 minutes' where id='${late}'`);
  assert.equal((await call('user_ann', 'GET', `/jobs/${late}`)).body.status, 'failed');
  await work('finish', late, { duration: '2' });
  assert.equal((await call('user_ann', 'GET', `/jobs/${late}`)).body.take.text, 'late');
  assert.equal((await call('user_ann', 'POST', `/jobs/${late}/cancel`)).body.status, 'done');
  // Beam took the job, but its answer was lost
  const lost = createVoiceStudio({ app: 'go', env, fetchImpl: async (url, init) => { if (url !== env.VOICESTUDIO_BEAM_URL) return fetch(url, init); await work('claim', JSON.parse(init.body).job_id); throw new Error('timeout'); } });
  const res = await lost.customer(new Request('https://site.test/api/voice/generate', { method: 'POST', headers: { 'x-requested-with': 'voicestudio' }, body: '{"text":"hi"}' }), 'user_ann');
  assert.equal(res.status, 202); assert.equal((await call('user_ann', 'GET', `/jobs/${(await res.json()).job_id}`)).body.status, 'running');
  // the voice is deleted while its job waits
  const mine = await voice('user_bob'); const id = (await call('user_bob', 'POST', '/generate', { text: 'x', profile_id: mine.id })).body.job_id;
  await call('user_bob', 'DELETE', `/profiles/${mine.id}`);
  assert.equal((await work('claim', id)).body.state, 'stop'); assert.match((await call('user_bob', 'GET', `/jobs/${id}`)).body.error, /deleted/);
});

test('recordings nobody saved are deleted after a day; saved and new ones stay', { skip }, async () => {
  const mine = await voice('user_ann'); const [kept] = supa.files.keys(); const old = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const left = `voice-reference-audio/${(await record('user_ann')).path}`; const fresh = `voice-reference-audio/${(await record('user_ann')).path}`; const other = `voice-reference-audio/${(await record('user_bob')).path}`;
  for (const f of [kept, left, other]) supa.ages.set(f, old);
  await call('user_ann', 'POST', '/uploads', { name: 'a.wav', size: 5 });
  assert.deepEqual([...supa.files.keys()].sort(), [kept, fresh, other].sort()); assert.ok(mine.id);
});
