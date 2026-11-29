import assert from 'node:assert/strict'
import http from 'node:http'
import { after, before, describe, it } from 'node:test'
import { callWorker, cleanJobBody, isEnabled, planRequest } from './adapter.mjs'

const calls = []
let reply = () => ({ status: 200, json: { ok: true } })
const worker = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    calls.push({ method: req.method, url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : null })
    const { status, json } = reply()
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(json === null ? '' : JSON.stringify(json))
  })
})
let env
before(async () => {
  await new Promise((r) => worker.listen(0, r))
  env = { MEDIA_DOWNLOADER: 'opengrab', MEDIA_WORKER_URL: `http://127.0.0.1:${worker.address().port}`, MEDIA_WORKER_SECRET: 'sekret' }
})
after(() => worker.close())

describe('flag', () => {
  it('is off unless MEDIA_DOWNLOADER=opengrab', () => {
    assert.equal(isEnabled({}), false)
    assert.equal(isEnabled({ MEDIA_DOWNLOADER: 'vidbee' }), false)
    assert.equal(isEnabled({ MEDIA_DOWNLOADER: 'OpenGrab' }), true)
  })
})

describe('cleanJobBody', () => {
  it('keeps only whitelisted, typed fields', () => {
    const { body } = cleanJobBody({ url: ' https://vimeo.com/1 ', quality: '720p', clip_start: 5, clip_end: '65', subs: true, cookies: 'x', format: '--exec rm', incognito_dir: '/etc', user_id: 'bob' })
    assert.deepEqual(body, { url: 'https://vimeo.com/1', quality: '720p', clip_start: 5, clip_end: 65, subs: true, thumb: false })
  })
  it('rejects bad input', () => {
    for (const b of [{}, null, { url: 'https://a.b', quality: '4k' }, { url: 'https://a.b', clip_start: -1 }, { url: 'https://a.b', clip_start: 'abc' }]) {
      assert.ok(cleanJobBody(b).error, JSON.stringify(b))
    }
  })
})

describe('planRequest', () => {
  it('maps each public route and refuses everything else', () => {
    const id = '3eb57a16-12bf-4ebc-9e8b-aaf47def6f2a'
    assert.deepEqual(planRequest('GET', ['config']), { local: 'config' })
    assert.equal(planRequest('POST', ['analyze'], { body: { url: 'https://a.b' } }).path, '/v1/analyze')
    assert.equal(planRequest('POST', ['analyze'], { body: {} }).error, 'url_required')
    assert.equal(planRequest('GET', ['jobs'], { search: '?limit=500' }).path, '/v1/jobs?limit=100')
    assert.equal(planRequest('POST', ['jobs'], { body: { url: 'https://a.b' } }).limit, 'create')
    assert.equal(planRequest('GET', ['jobs', id]).path, `/v1/jobs/${id}`)
    assert.equal(planRequest('DELETE', ['jobs', id]).method, 'DELETE')
    assert.equal(planRequest('POST', ['jobs', id, 'cancel']).path, `/v1/jobs/${id}/cancel`)
    assert.equal(planRequest('GET', ['jobs', id, 'download-url']).path, `/v1/jobs/${id}/download-url`)
    for (const [m, s] of [['GET', ['jobs', '..%2F..']], ['GET', ['jobs', 'x']], ['PUT', ['jobs', id]], ['GET', ['nope']], ['GET', ['jobs', id, 'secret']], ['POST', ['config']]]) {
      assert.equal(planRequest(m, s).error, 'not_found', `${m} ${s}`)
    }
  })
})

describe('callWorker', () => {
  it('sends the app secret and the verified user id', async () => {
    calls.length = 0
    reply = () => ({ status: 200, json: { ok: true } })
    await callWorker({ userId: 'user_abc', method: 'GET', path: '/v1/jobs?limit=50', env })
    assert.equal(calls[0].headers.authorization, 'Bearer sekret')
    assert.equal(calls[0].headers['x-user-id'], 'user_abc')
    assert.equal(calls[0].headers['x-app-id'], 'ohb')
  })
  it('passes stable error codes, hides crashes, maps 204', async () => {
    reply = () => ({ status: 429, json: { error: 'user_job_limit' } })
    assert.deepEqual(await callWorker({ userId: 'u', method: 'POST', path: '/v1/jobs', body: { url: 'x' }, env }), { status: 429, json: { error: 'user_job_limit' } })
    reply = () => ({ status: 500, json: { error: 'secret stack trace' } })
    assert.deepEqual(await callWorker({ userId: 'u', method: 'GET', path: '/v1/jobs', env }), { status: 502, json: { error: 'worker_error' } })
    reply = () => ({ status: 204, json: null })
    assert.equal((await callWorker({ userId: 'u', method: 'DELETE', path: '/v1/jobs/x', env })).status, 204)
  })
  it('reports an unreachable or unconfigured worker as 503', async () => {
    assert.deepEqual(await callWorker({ userId: 'u', method: 'GET', path: '/v1/jobs', env: { ...env, MEDIA_WORKER_URL: 'http://127.0.0.1:1' } }), { status: 503, json: { error: 'worker_unavailable' } })
    assert.deepEqual(await callWorker({ userId: 'u', method: 'GET', path: '/v1/jobs', env: {} }), { status: 503, json: { error: 'worker_not_configured' } })
  })
})
