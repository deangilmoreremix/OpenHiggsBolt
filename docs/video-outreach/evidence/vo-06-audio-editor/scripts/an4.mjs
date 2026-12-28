import fs from 'node:fs'; import { readWav, db, bestLag } from './dsp.mjs';
const R=48000; const out=readWav(fs.readFileSync('out4_a.wav')), src=readWav(fs.readFileSync('src_a.wav')); const spans=JSON.parse(fs.readFileSync('files/spans.json'));
const lag = bestLag(src.subarray(0, 6*R), out.subarray(0, 6*R+4000), 3000, 4);
const r=(x,a,b)=>{let s=0;for(let i=a;i<b;i++)s+=x[i]*x[i];return Math.sqrt(s/(b-a));};
let pi=0,po=0,n=0; for(const [a,b] of spans.pause){ if(b+lag>=out.length) continue; pi+=db(r(src,a,b)); po+=db(r(out,a+lag,b+lag)); n++; }
console.log('lag ms',(lag/R*1000).toFixed(1),'pause floor in/out dB',(pi/n).toFixed(1),(po/n).toFixed(1),'duration',(out.length/R).toFixed(2));
