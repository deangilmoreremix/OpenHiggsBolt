// hbverify harness config: same as vite.hb.config.mjs, plus a stub for DemoPersonalizeProvider (the real one needs next/navigation, auth and the API)
// so the production OverlayEditor can be mounted on its own. Everything else is the production source.
import base from './vite.hb.config.mjs'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../../..')
// tsconfig "@/*" -> ["./src/*", "./*"]: these specifiers live at the repo root, everything else under src/.
export default {
  ...base,
  resolve: { ...base.resolve, alias: [
    { find: /^@\/packages\//, replacement: `${repo}/packages/` },
    { find: /^@\/src\//, replacement: `${repo}/src/` },
    { find: /^@\/components\/SocialPublishProvider/, replacement: `${repo}/components/SocialPublishProvider` },
    ...base.resolve.alias,
  ] },
  plugins: [...base.plugins, {
    name: 'hbv-stub-provider',
    enforce: 'pre',
    resolveId(source, importer) {
      if (/\/DemoPersonalizeProvider$/.test(source) && importer && !importer.includes('/hbv/')) return path.join(here, 'hbv/DemoStub.tsx')
      return null
    },
  }],
}
