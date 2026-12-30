import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';
import features from './src/features.json' with {type: 'json'};
const [mode, ...only] = process.argv.slice(2);
const serveUrl = await bundle({entryPoint: path.resolve('src/index.jsx')});
const browserExecutable = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const out = '/tmp/claude-0/s/875258060125/scratchpad/fv-out';
fs.mkdirSync(out, {recursive: true}); fs.mkdirSync('stills', {recursive: true});
for (const {clip: c} of features) {
  const id = c.replace('modal-', '');
  if (only.length && !only.includes(id)) continue;
  try {
    const composition = await selectComposition({serveUrl, id, browserExecutable});
    if (mode === 'stills') {
      const d = composition.durationInFrames;
      let k = 0;
      for (const p of [0.12, 0.3, 0.45, 0.6, 0.78, 0.97]) await renderStill({serveUrl, composition, browserExecutable, frame: Math.floor((d - 1) * p), output: `stills/${id}-${k++}.png`, scale: 0.5});
    } else {
      await renderMedia({serveUrl, composition, browserExecutable, codec: 'h264', crf: 20, concurrency: 2, ...(id === 'layouts' ? {scale: 1.5} : {}), outputLocation: `${out}/${c}.mp4`});
    }
    console.log('done', id);
  } catch (e) { console.log('FAIL', id, e.message.slice(0, 400)); }
}
