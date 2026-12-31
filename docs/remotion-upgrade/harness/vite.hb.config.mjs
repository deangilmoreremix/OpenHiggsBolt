import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../..')
const vo = path.join(repo, 'apps/video-outreach')
// Round 18 harness for OpenHiggsBolt: serves the PRODUCTION src/shared/personalization (what the app imports) with the repo's own path aliases,
// plus the sandboxed export runner / code-preview frames from apps/video-outreach (the library-animation second pass and preview).
export default defineConfig({
  root: here,
  plugins: [react(), {
    name: 'hb-sandbox-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const page = ['/export-runner.html', '/code-preview.html'].find((p) => req.url && req.url.startsWith(p))
        if (!page) return next()
        const dir = page === '/export-runner.html' ? '/src/export-runner/' : '/src/code-preview/'
        const html = fs.readFileSync(path.join(vo, page.slice(1)), 'utf8').replace(dir, `/@fs${vo}${dir}`)
        res.setHeader('content-type', 'text/html')
        res.end(await server.transformIndexHtml(page, html))
      })
    },
  }],
  publicDir: path.join(repo, 'public'),
  // The app is built by Next, which inlines process.env.NEXT_PUBLIC_*; a plain vite page has no process.
  define: { 'process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY': JSON.stringify(''), 'process.env.NEXT_PUBLIC_PERSONALIZED_VIDEO_BASE_URL': JSON.stringify('') },
  server: { cors: true, port: Number(process.env.PORT ?? 5524), strictPort: true, fs: { allow: [repo] } },
  resolve: {
    dedupe: ['react', 'react-dom', 'remotion'],
    alias: [
      { find: /^@vo\//, replacement: `${vo}/src/` },
      { find: /^@cinegen\//, replacement: `${vo}/src/cinegen/` },
      { find: /^@\/api\//, replacement: `${repo}/src/shared/api/` },
      { find: /^@\//, replacement: `${repo}/src/` },
    ],
  },
  cacheDir: path.join(process.env.PZ_VITE_CACHE ?? '/tmp', 'pz-harness-vite-hb'),
})
