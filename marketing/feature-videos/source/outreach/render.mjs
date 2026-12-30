import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, getCompositions} from '@remotion/renderer';
import path from 'node:path';
const args = process.argv.slice(2), stills = args.includes('--stills'), only = args.filter((a) => a !== '--stills');
const serveUrl = await bundle({entryPoint: path.resolve('src/index.jsx')});
const browserExecutable = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
for (const composition of await getCompositions(serveUrl, {browserExecutable})) {
  if (only.length && !only.includes(composition.id)) continue;
  try {
    const d = composition.durationInFrames;
    if (stills) {
      for (const [i, p] of [0.3, 0.55, 0.97].entries()) await renderStill({serveUrl, composition, browserExecutable, frame: Math.round((d - 1) * p), output: `sheets/${composition.id}_${i}.png`, scale: 0.4});
    } else await renderMedia({serveUrl, composition, browserExecutable, codec: 'h264', crf: 18, concurrency: 1, enforceAudioTrack: true, outputLocation: `silent/outreach-${composition.id}.mp4`});
    console.log('done', composition.id);
  } catch (e) { console.log('FAIL', composition.id, e.message.slice(0, 600)); }
}
