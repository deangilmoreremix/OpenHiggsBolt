function e(e){let t=e=>typeof e==`number`&&Number.isFinite(e),n=t(e?.start)?`${e.start.toFixed(1)}s`:null,r=t(e?.end)?`${e.end.toFixed(1)}s`:null;return n&&r?`${n} – ${r}`:n||r||``}function t(e){return e?.refined_text?.trim()||e?.text||``}function n(e){let t=Array.isArray(e?.segments)?e.segments:[];if(!t.some(e=>e?.speaker))return null;let n=[];for(let e of t){let t=(e?.text||``).trim();if(!t)continue;let r=n[n.length-1];r&&r.speaker===e.speaker?r.text+=` ${t}`:n.push({speaker:e.speaker,text:t})}return n.map(e=>e.speaker?`${e.speaker}: ${e.text}`:e.text).join(`
`)}function r(e){if(e?.timestamps_available!==!0||!Array.isArray(e?.segments))return null;let t=[];for(let n of e.segments){if(typeof n?.text!=`string`)return null;let e=n.text.trim().replace(/\r\n?/g,`
`).replace(/\n\s*\n/g,`
`);if(!e)continue;let{start:r,end:i}=n;if(typeof r!=`number`||typeof i!=`number`||!Number.isFinite(r)||!Number.isFinite(i)||r<0||i<=r)return null;let a=Math.round(r*1e3),o=Math.round(i*1e3);if(!Number.isSafeInteger(a)||!Number.isSafeInteger(o)||o<=a)return null;t.push({from:a,to:o,text:e})}return t.length?t:null}function i(e){return r(e)!==null}function a(e){let t=(e,t=2)=>String(e).padStart(t,`0`);return`${t(Math.floor(e/36e5))}:${t(Math.floor(e/6e4)%60)}:${t(Math.floor(e/1e3)%60)},${t(e%1e3,3)}`}function o(e,{format:i=`history`}={}){if(i===`text`)return e.map(t).join(`

`)+`
`;if(i===`srt`){let t=e.length===1?r(e[0]):null;if(!t)throw Error(`transcript_timings_unavailable`);return t.map((e,t)=>`${t+1}\r\n${a(e.from)} --> ${a(e.to)}\r\n${e.text.replaceAll(`
`,`\r
`)}\r\n\r\n`).join(``)}return e.map(e=>{let r=new Date(e.timestamp),i=Number.isFinite(r.getTime())?r.toLocaleString():``,a=n(e),o=a?e.refined_text?.trim()?`${t(e)}\n\n${a}`:a:t(e);return`[${i}] (${e.language||``})\n${o}\n`}).join(`
---

`)}export{e as i,o as n,t as r,i as t};