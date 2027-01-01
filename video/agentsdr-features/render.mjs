// Renders every feature video for both sites: out/<brand>/<id>.mp4 + .jpg. Skips what is already there.
//   node render.mjs [brand] [id]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const features = JSON.parse(fs.readFileSync(here('./src/features.json')));
const [onlyBrand, onlyId] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: here('./src/index.ts'), publicDir: here('./public') });
const browserExecutable = process.env.REMOTION_BROWSER || '/opt/pw-browsers/chromium';
for (const brand of onlyBrand ? [onlyBrand] : ['remix', 'ohb']) {
  fs.mkdirSync(here(`./out/${brand}`), { recursive: true });
  for (const { id } of features) {
    const file = here(`./out/${brand}/${id}.mp4`);
    if ((onlyId && id !== onlyId) || fs.existsSync(file)) continue;
    for (let attempt = 1; ; attempt++) {
      try {
        const inputProps = { id, brand };
        const opts = { serveUrl, inputProps, browserExecutable, chromeMode: 'chrome-for-testing', timeoutInMilliseconds: 180000 };
        const composition = await selectComposition({ ...opts, id: 'Feature' });
        await renderMedia({ ...opts, composition, codec: 'h264', crf: 27, concurrency: 4, imageFormat: 'jpeg', outputLocation: `${file}.part.mp4` });
        await renderStill({ ...opts, composition, frame: 165, imageFormat: 'jpeg', jpegQuality: 78, scale: 0.5, output: here(`./out/${brand}/${id}.jpg`) });
        fs.renameSync(`${file}.part.mp4`, file);
        break;
      } catch (error) {
        console.log('error', brand, id, 'attempt', attempt, String(error.message).slice(0, 120));
        if (attempt === 3) throw error;
      }
    }
    console.log('done', brand, id);
  }
}
