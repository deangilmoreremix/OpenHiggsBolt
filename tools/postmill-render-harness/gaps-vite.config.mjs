// QA host server for the dialog-gaps run (OpenHiggsBolt; development only). pm17-vite.config.mjs plus:
//   GET /__gaps/cors?on=1|0    adds/removes `Access-Control-Allow-Origin: *` on GET /__sink/<file> (a storage server that allows CORS or not)
//   GET /storage/v1/object/public/personalization-assets/<file>   serves the sink file shaped like a Supabase public object: no CORS
//        headers; with ?download=<name> it answers `Content-Disposition: attachment; filename="<name>"`, as Supabase storage does.
// Defaults: port 5601 (override PM17_HOST_PORT), host name `localhost` so the origin is https://localhost:<port>.
import { mergeConfig } from 'vite'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import base from './pm17-vite.config.mjs'

const SINK = process.env.PM17_SINK_DIR || '/tmp/pm17-ohb/out/sink'
let corsOn = false
const gaps = () => ({
  name: 'gaps-qa-host',
  enforce: 'pre',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = new URL(req.url, 'https://localhost')
      if (url.pathname === '/__gaps/cors') { corsOn = url.searchParams.get('on') === '1'; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ corsOn })) }
      if (url.pathname.startsWith('/__sink/') && req.method === 'GET' && corsOn) res.setHeader('access-control-allow-origin', '*')
      const m = /^\/storage\/v1\/object\/public\/personalization-assets\/([A-Za-z0-9_.-]+)$/.exec(url.pathname)
      if (m && (req.method === 'GET' || req.method === 'HEAD')) {
        const file = join(SINK, m[1])
        if (!existsSync(file)) { res.statusCode = 404; return res.end('not found') }
        const dl = url.searchParams.get('download')
        res.setHeader('content-type', 'video/mp4'); res.setHeader('content-length', statSync(file).size); res.setHeader('cache-control', 'no-store')
        if (dl && /^[A-Za-z0-9._-]+$/.test(dl)) res.setHeader('content-disposition', `attachment; filename="${dl}"`)
        return req.method === 'HEAD' ? res.end() : createReadStream(file).pipe(res)
      }
      next()
    })
  },
})

export default mergeConfig(base, {
  plugins: [gaps()],
  server: { host: 'localhost', port: Number(process.env.PM17_HOST_PORT || 5601) },
})
