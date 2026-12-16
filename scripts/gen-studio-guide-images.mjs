// Writes src/studioGuides/publicImages.json: every file under public/studio-guides, as site paths.
// The studio guide loader checks image names against this list instead of reading public/ at build time, because any fs
// read of public/ makes the Next.js file tracer copy those files into the Netlify server handler (which is near its size limit).
// Run after adding or removing a file in public/studio-guides: node scripts/gen-studio-guide-images.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(root, 'public', 'studio-guides');
const files = fs
  .readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => `/studio-guides/${path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')}`)
  .sort();
fs.writeFileSync(path.join(root, 'src', 'studioGuides', 'publicImages.json'), `${JSON.stringify(files, null, 2)}\n`);
console.log(`wrote ${files.length} paths`);
