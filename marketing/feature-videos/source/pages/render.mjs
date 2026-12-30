// node render.mjs [--stills] [slug...]
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2), stills = args.includes('--stills'), only = args.filter((a) => a !== '--stills');
const features = JSON.parse(fs.readFileSync('/home/user/OpenHiggsBolt/marketing/december-chapters/features.json', 'utf8')).pages;
const serveUrl = await bundle({entryPoint: path.resolve('src/index.jsx')});
const browserExecutable = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const out = '../fv-out2';
fs.mkdirSync(out, {recursive: true});
for (const f of features) {
  if (only.length && !only.includes(f.slug)) continue;
  try {
    const inputProps = {title: f.title, how: f.text};
    const composition = await selectComposition({serveUrl, id: f.slug, inputProps, browserExecutable});
    const d = composition.durationInFrames;
    if (stills) {
      for (const [i, p] of [0.1, 0.25, 0.4, 0.55, 0.75, 0.99].entries())
        await renderStill({serveUrl, composition, inputProps, browserExecutable, frame: Math.round((d - 1) * p), output: `sheets/s_${f.slug}_${i}.png`, scale: 0.5});
    } else {
      await renderMedia({serveUrl, composition, inputProps, browserExecutable, codec: 'h264', crf: 18, scale: 1.5, imageFormat: 'png', concurrency: 1, outputLocation: `${out}/${f.clip}.mp4`});
    }
    console.log('done', f.slug);
  } catch (e) { console.log('FAIL', f.slug, e.message); }
}
