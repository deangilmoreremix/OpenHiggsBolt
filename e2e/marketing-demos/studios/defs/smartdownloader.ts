import type { DemoStudio } from '../studios';

const P = 'public/media/promptfeed/previews';
const THUMBS = [
  `${P}/1521_luxury-diamond-ring-commercial-storyboard.jpg`,
  `${P}/3185_colossal-kaiju-vs-fighter-jet-in-coastal-city.jpg`,
  `${P}/1530_cinematic-vertical-beauty-vlog-for-skincare-product.jpg`,
  `${P}/1949_handheld-coffee-vlog-with-mini-dv-aesthetic.jpg`,
];

const LINK = 'https://videos.example.com/watch?v=spring-launch-reel';

// A generic downloader UI stands in for the vendored downloader, which needs external processes.
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Smartvid Downloader</title>
<style>
:root{--bg:#09090b;--card:#111114;--line:rgba(255,255,255,.09);--txt:#f4f4f5;--mut:#8b8b94;--acc:#22d3ee;--ok:#34d399}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font:14px/1.45 Inter,system-ui,sans-serif;height:100vh;overflow:hidden}
.wrap{max-width:980px;margin:0 auto;padding:34px 24px}
h1{font-size:22px;margin:0 0 4px}p.sub{color:var(--mut);margin:0 0 22px}
.bar{display:flex;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px}
.bar input{flex:1;background:transparent;border:0;outline:0;color:var(--txt);font-size:15px;padding:10px 12px}
.bar select{background:#18181c;color:var(--txt);border:1px solid var(--line);border-radius:10px;padding:0 12px}
button.go{background:var(--acc);color:#04222a;border:0;border-radius:12px;padding:0 22px;font-weight:700;font-size:14px;cursor:pointer}
.tabs{display:flex;gap:8px;margin:26px 0 12px}.tab{padding:6px 14px;border-radius:99px;border:1px solid var(--line);color:var(--mut);font-size:12px;font-weight:600}
.tab.on{color:var(--acc);border-color:rgba(34,211,238,.5);background:rgba(34,211,238,.08)}
.row{display:flex;gap:14px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:10px}
.row img{width:120px;height:68px;border-radius:9px;object-fit:cover;background:#1c1c20}
.meta{flex:1;min-width:0}.title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.line{color:var(--mut);font-size:12px;margin-top:2px}
.prog{height:6px;border-radius:9px;background:rgba(255,255,255,.08);margin-top:9px;overflow:hidden}
.prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#22d3ee,#a855f7);transition:width .4s}
.badge{font-size:11px;font-weight:700;padding:4px 10px;border-radius:99px;white-space:nowrap}
.b-ok{color:var(--ok);background:rgba(52,211,153,.12)}.b-run{color:var(--acc);background:rgba(34,211,238,.12)}
</style></head><body><div class="wrap">
<h1>Smartvid Downloader</h1><p class="sub">Paste a video link, pick a format and save it to your library.</p>
<div class="bar"><input id="url" placeholder="Paste a video or playlist link (https://)" autocomplete="off">
<select><option>Best quality MP4</option><option>1080p</option><option>Audio only</option></select>
<button class="go" id="go">Download</button></div>
<div class="tabs"><span class="tab on" id="t-all">Queue</span><span class="tab">Completed</span><span class="tab">Subscriptions</span></div>
<div id="list"></div></div>
<script>
const thumbs=${JSON.stringify(THUMBS.map((_, i) => `/__demo_media__/image/${i}`))};
const list=document.getElementById('list');
function row(i,title,site,state,pct){const d=document.createElement('div');d.className='row';
d.innerHTML='<img src="'+thumbs[i]+'"><div class="meta"><div class="title"></div><div class="line"></div><div class="prog"><i></i></div></div><span class="badge"></span>';
d.querySelector('.title').textContent=title;d.querySelector('.line').textContent=site;set(d,state,pct,site);return d}
function set(d,state,pct,site){d.querySelector('.prog i').style.width=pct+'%';const b=d.querySelector('.badge');
b.className='badge '+(state==='done'?'b-ok':'b-run');b.textContent=state==='done'?'Completed':state==='fetch'?'Fetching info':Math.round(pct)+'%'}
list.append(row(1,'Coastal city monster teaser - 4K','videos.example.com  |  1080p  |  48 MB','run',62),row(2,'Skincare morning routine vlog','videos.example.com  |  1080p  |  31 MB','done',100),row(3,'Coffee shop vlog - mini DV look','videos.example.com  |  720p  |  22 MB','done',100));
let busy=false;
function start(){const v=document.getElementById('url').value.trim();if(!/^https?:\\/\\//.test(v)||busy)return;busy=true;
const d=row(0,v,'Reading link...','fetch',3);list.prepend(d);document.getElementById('url').value='';
setTimeout(()=>{d.querySelector('.title').textContent='Luxury diamond ring - spring launch reel';let p=4;
const t=setInterval(()=>{p+=7+Math.random()*9;const site='videos.example.com  |  1080p  |  '+(p*0.6).toFixed(0)+' MB  |  '+(8.4).toFixed(1)+' MB/s';
if(p>=100){clearInterval(t);set(d,'done',100);d.querySelector('.line').textContent='videos.example.com  |  1080p  |  60 MB  |  Saved to library';busy=false}else{set(d,'run',p);d.querySelector('.line').textContent=site}},500)},1200)}
document.getElementById('go').onclick=start;document.getElementById('url').onkeydown=e=>{if(e.key==='Enter')start()};
</script></body></html>`;

const studio: DemoStudio = {
  id: 'smartdownloader',
  route: '/studio/smartdownloader',
  label: 'Smartvid Downloader',
  result: 'image',
  files: { image: THUMBS },
  steps: [
    { do: 'type', target: { selector: 'iframe >> internal:control=enter-frame >> #url' }, text: LINK },
    { do: 'click', target: { selector: 'iframe >> internal:control=enter-frame >> #go' }, pause: 1200 },
    { do: 'wait', ms: 9000 },
  ],
  done: null,
  // page.getByText cannot see inside the iframe; the steps themselves fail unless the fake downloader rendered (they type into and click it).
  expectVisible: [/smartvid downloader/i],
  holdMs: 2500,
  setup: async (page) => {
    const serve = (route: import('@playwright/test').Route) =>
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE });
    await page.route(/\/vidbee(\?.*)?$/, serve);
    await page.route(/\/vidbee\/(\?.*)?$/, serve);
  },
};

export default studio;
