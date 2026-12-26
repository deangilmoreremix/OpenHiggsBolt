// Regenerates models.json, the gateway's allowlist, from both apps' image-to-video catalogues.
//   node apps/microdrama/gateway/gen_models.mjs [path/to/remix-new-editor]
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const remix = resolve(process.argv[2] || resolve(root, '../remix-new-editor'));
const { build } = createRequire(`${remix}/package.json`)('esbuild'); // installed there with Vite
const bundle = await build({
  stdin: {
    contents: `export { dramaSpecs } from './packages/studio/src/microdramaModels.js';
export { i2vModels as go } from './packages/studio/src/models.js';
export { i2vModels as ai } from '${remix}/src/lib/models.js';`,
    resolveDir: root,
  },
  bundle: true, format: 'esm', write: false, platform: 'node', loader: { '.json': 'json' }, logLevel: 'warning',
});
const { dramaSpecs, go, ai } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const out = dramaSpecs(go);
for (const [id, spec] of Object.entries(dramaSpecs(ai))) {
  const have = out[id];
  if (!have) { out[id] = spec; continue; }
  for (const key of ['endpoint', 'image_field']) {
    if (have[key] !== spec[key]) throw new Error(`${id}: the two apps disagree on ${key}`);
  }
  have.durations = [...new Set([...have.durations, ...spec.durations])].sort((a, b) => a - b);
  have.aspects = [...new Set([...have.aspects, ...spec.aspects])];
  have.send_aspect ||= spec.send_aspect;
}
const lines = Object.keys(out).sort().map((id) => `${JSON.stringify(id)}: ${JSON.stringify(out[id])}`);
writeFileSync(new URL('./models.json', import.meta.url), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} models`);
