// node render.mjs [stills] [slug...]
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
const args=process.argv.slice(2);const stills=args[0]==='stills';if(stills)args.shift();
const features=JSON.parse(fs.readFileSync('/home/user/OpenHiggsBolt/marketing/december-chapters/features.json','utf8')).thumbs;
const serveUrl=await bundle({entryPoint:new URL('./src/index.jsx',import.meta.url).pathname,publicDir:new URL('./public',import.meta.url).pathname});
const browserExecutable='/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const out='/tmp/claude-0/s/875258060125/scratchpad/fv-out';fs.mkdirSync('stills',{recursive:true});
for(const [i,f] of features.entries()){
 if(args.length&&!args.includes(f.slug))continue;
 const inputProps={slug:f.slug,title:f.title,text:f.text,num:i+1};
 const composition=await selectComposition({serveUrl,id:f.slug,inputProps,browserExecutable});
 if(stills){for(const [k,q] of [.08,.22,.34,.47,.6,.74,.88,.99].entries())
   await renderStill({serveUrl,composition,inputProps,browserExecutable,frame:Math.floor(q*(composition.durationInFrames-1)),output:`stills/${f.slug}-${k}.png`,scale:0.5});}
 else await renderMedia({serveUrl,composition,inputProps,browserExecutable,codec:'h264',crf:21,pixelFormat:'yuv420p',concurrency:1,outputLocation:`${out}/${f.clip}.mp4`});
 console.log('done',f.slug);
}
