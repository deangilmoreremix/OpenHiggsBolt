// QA host server for PM-17 (development only; never part of the app build). Extends the render harness' vite config with:
//   - HTTPS on a throwaway self-signed certificate (the bridge's content guard only lets https URLs through, so the host must be https);
//   - GET  /__pm17/config   the throwaway Ed25519 PUBLIC key + origins;
//   - POST /__pm17/token    the REAL token route logic (src/lib/postmill/bridgeToken.ts), signed with the throwaway PRIVATE key (memory
//                           only, never written or logged), with a FIXED FAKE signed-in session instead of Clerk;
//   - PUT/GET /__sink/<n>   LOCAL upload sink standing in for the production uploader (needs a MuAPI key and live storage);
//   - GET  /assets/*        the generated QA assets (CSV, logos, product pictures, master videos);
//   - POST/GET /__pm17/log  an event log that survives page reloads; GET /__pm17/inject?row=N makes the sink refuse the first PUT
//                           of that row (an INJECTED fault, used to show the dialog's per-row Retry).
// Environment: PM17_HOST_PORT, PM17_POSTMILL_ORIGIN, PM17_ASSETS_DIR, PM17_SINK_DIR, PM17_LOG_FILE, PM17_CERT_DIR.
import { defineConfig, mergeConfig } from 'vite'
import { generateKeyPairSync, createHash } from 'node:crypto'
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, normalize } from 'node:path'
import base from './vite.config.mjs'

const env = process.env
const PORT = Number(env.PM17_HOST_PORT || 5800)
const POSTMILL_ORIGIN = env.PM17_POSTMILL_ORIGIN || 'http://localhost:4400'
const ASSETS = env.PM17_ASSETS_DIR || '/tmp/pm17-ohb/assets'
const SINK = env.PM17_SINK_DIR || '/tmp/pm17-ohb/out/sink'
const LOG = env.PM17_LOG_FILE || '/tmp/pm17-ohb/out/host-log.jsonl'
const CERTS = env.PM17_CERT_DIR || '/tmp/pm17-ohb/cert'
mkdirSync(SINK, { recursive: true })

// Throwaway signing key: generated here, held in memory only.
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const PUBLIC_PEM = publicKey.export({ type: 'spki', format: 'pem' })
const PRIVATE_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' })

const failRows = new Map() // row number -> remaining refusals
const readBody = (req) => new Promise((resolve, reject) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => resolve(Buffer.concat(c))); req.on('error', reject) })
const send = (res, status, body, type = 'application/json') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)) }
const logLine = (kind, data) => appendFileSync(LOG, JSON.stringify({ t: Date.now(), kind, data }) + '\n')
const MIME = { '.csv': 'text/csv', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.json': 'application/json' }

function serveFile(req, res, file, type) {
  const st = statSync(file)
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : st.size - Number(range[2])
    const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1
    res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1, 'cache-control': 'no-store' })
    createReadStream(file, { start, end }).pipe(res)
  } else {
    res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': st.size, 'cache-control': 'no-store' })
    createReadStream(file).pipe(res)
  }
}

const pm17 = () => ({
  name: 'pm17-qa-host',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url, `https://localhost:${PORT}`)
      try {
        if (url.pathname === '/__pm17/config') return send(res, 200, { publicKeyPem: PUBLIC_PEM, postmillOrigin: POSTMILL_ORIGIN, assetBase: `https://localhost:${PORT}/assets` })
        if (url.pathname === '/__pm17/token' && req.method === 'POST') {
          const { handleBridgeTokenRequest } = await server.ssrLoadModule('/src/lib/postmill/bridgeToken.ts')
          const body = await readBody(req)
          const request = new Request(`https://localhost:${PORT}/__pm17/token`, { method: 'POST', headers: Object.fromEntries(Object.entries(req.headers).filter(([k, v]) => !k.startsWith(':') && typeof v === 'string')), body })
          const r = await handleBridgeTokenRequest(request, {
            // FAKE signed-in customer (QA): the real route logic still applies its entitlement, origin, app id and batch id rules.
            auth: async () => ({ userId: 'pm17-qa-fake-session', sessionClaims: {} }),
            getPublicMetadata: async () => ({ legacy_access: true }),
            env: { POSTMILL_BRIDGE_PRIVATE_KEY: PRIVATE_PEM, POSTMILL_BRIDGE_ORIGINS: POSTMILL_ORIGIN, NODE_ENV: 'development' },
          })
          logLine('token-route', { status: r.status })
          return send(res, r.status, await r.text())
        }
        if (url.pathname === '/__pm17/log') {
          if (req.method === 'POST') { appendFileSync(LOG, (await readBody(req)).toString('utf8') + '\n'); return send(res, 204, '') }
          return send(res, 200, existsSync(LOG) ? readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
        }
        if (url.pathname === '/__pm17/inject') { failRows.set(Number(url.searchParams.get('row')), Number(url.searchParams.get('count') || 1)); logLine('inject-sink-fault', { row: Number(url.searchParams.get('row')) }); return send(res, 200, { ok: true }) }
        if (url.pathname === '/__pm17/sink') {
          return send(res, 200, readdirSync(SINK).map((n) => { const b = readFileSync(join(SINK, n)); return { name: n, bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') } }))
        }
        if (url.pathname.startsWith('/__sink/')) {
          const name = decodeURIComponent(url.pathname.slice('/__sink/'.length))
          if (!/^[A-Za-z0-9_.-]+$/.test(name) || name.includes('..')) return send(res, 400, { error: 'bad name' })
          if (req.method === 'PUT') {
            const row = Number(/-row(\d+)-/.exec(name)?.[1])
            const left = failRows.get(row) ?? 0
            if (left > 0) { failRows.set(row, left - 1); logLine('sink-refused-put (INJECTED)', { name }); return send(res, 500, { error: 'injected QA sink fault' }) }
            const bytes = await readBody(req)
            writeFileSync(join(SINK, name), bytes)
            logLine('sink-put', { name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
            return send(res, 200, { ok: true })
          }
          const file = join(SINK, name)
          return existsSync(file) ? serveFile(req, res, file, 'video/mp4') : send(res, 404, { error: 'not found' })
        }
        if (url.pathname.startsWith('/assets/')) {
          const rel = normalize(decodeURIComponent(url.pathname.slice('/assets/'.length)))
          const file = join(ASSETS, rel)
          if (rel.startsWith('..') || !existsSync(file) || !statSync(file).isFile()) return send(res, 404, { error: 'not found' })
          const ext = file.slice(file.lastIndexOf('.'))
          res.setHeader('access-control-allow-origin', '*')
          return serveFile(req, res, file, MIME[ext] || 'application/octet-stream')
        }
      } catch (e) {
        logLine('qa-server-error', String(e && e.stack || e))
        return send(res, 500, { error: String(e && e.message || e) })
      }
      next()
    })
  },
})

export default defineConfig(mergeConfig(base, {
  esbuild: { jsx: 'automatic' },
  // The base config defines `process.env` as `({})`, which esbuild refuses when the dev server also transforms the token route for
  // server-side loading; `{}` means the same to the page and is accepted by both.
  define: { 'process.env': '{}' },
  plugins: [pm17()],
  optimizeDeps: { entries: ['tools/postmill-render-harness/pm17.html'] },
  server: {
    host: '127.0.0.1', port: PORT, strictPort: true, hmr: false,
    https: { key: readFileSync(join(CERTS, 'key.pem')), cert: readFileSync(join(CERTS, 'cert.pem')) },
    proxy: undefined,
  },
}))
