// Same hb harness pages, but the personalization imports are redirected (read-only) to remix-new-editor's copy: reference results for "differs from remix = port defect".
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const remix = '/home/user/remix-new-editor'
export default defineConfig({
  root: here,
  plugins: [react(), {
    name: 'hb-remix-sandbox-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const page = ['/export-runner.html', '/code-preview.html'].find((p) => req.url && req.url.startsWith(p))
        if (!page) return next()
        const dir = page === '/export-runner.html' ? '/src/export-runner/' : '/src/code-preview/'
        const html = fs.readFileSync(path.join(remix, page.slice(1)), 'utf8').replace(dir, `/@fs${remix}${dir}`)
        res.setHeader('content-type', 'text/html')
        res.end(await server.transformIndexHtml(page, html))
      })
    },
  }],
  publicDir: path.join(remix, 'public'),
  define: { 'process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY': JSON.stringify(''), 'process.env.NEXT_PUBLIC_PERSONALIZED_VIDEO_BASE_URL': JSON.stringify('') },
  server: { cors: true, port: Number(process.env.PORT ?? 5524), strictPort: true, fs: { allow: [remix, path.resolve(here, '../../..')] } },
  resolve: {
    dedupe: ['react', 'react-dom', 'remotion'],
    alias: [
      { find: /^(?:\.\.\/)+src\/shared\/personalization\//, replacement: `${remix}/src/features/personalization/shared/personalization/` },
      { find: /^@vo\//, replacement: `${remix}/src/` },
      { find: /^@cinegen\//, replacement: `${remix}/src/cinegen/` },
      { find: /^@\//, replacement: `${remix}/src/` },
    ],
  },
  cacheDir: path.join(process.env.PZ_VITE_CACHE ?? '/tmp', 'pz-harness-vite-hbr'),
})
