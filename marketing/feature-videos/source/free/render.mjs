import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';
const only=process.argv.slice(2);
const ids=['free-captions-transcribe','free-captions-restyle','free-captions-render','free-render-formats','free-business-video','free-brand-colours','free-image-check','free-cut-out','opener-modal','opener-free','opener-thumbs','opener-pages'];
const serveUrl=await bundle({entryPoint:path.resolve('src/index.jsx')});
const browserExecutable='/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const out='../fv-out';fs.mkdirSync(out,{recursive:true});
for(const id of ids){if(only.length&&!only.includes(id))continue;
  const composition=await selectComposition({serveUrl,id,browserExecutable});
  await renderMedia({serveUrl,composition,browserExecutable,codec:'h264',crf:22,scale:2/3,concurrency:1,outputLocation:`${out}/${id}.mp4`});
  console.log('done',id);}
