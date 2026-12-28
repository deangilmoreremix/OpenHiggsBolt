const http=require('http'),fs=require('fs'),path=require('path');
const ROOTS={'/video-outreach-app/':process.env.BUILD||'/tmp/claude-0/vo06c/studio','/harness.html':'/tmp/claude-0/ohb-vo06-c/scripts/e2e-outreach-vo06/studio-harness.html','/h/':process.env.H||'/tmp/claude-0/vo06c/h','/media/':'/tmp/claude-0/vo06c/media','/core/':'/tmp/claude-0/vo06c/core'};
const T={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.mp4':'video/mp4','.webm':'video/webm','.png':'image/png','.wav':'audio/wav'};
http.createServer((q,s)=>{const u=new URL(q.url,'http://x');const p=decodeURIComponent(u.pathname);
 let pp=p; if(p==='/h/export-runner.html'){ROOTS['/h/']=ROOTS['/h/'];}
 const k=Object.keys(ROOTS).find(r=>p.startsWith(r)); if(!k){s.writeHead(404);return s.end('nf')}
 const f=p==='/harness.html'?ROOTS['/harness.html']:p==='/h/export-runner.html'?path.join(ROOTS['/video-outreach-app/'],'export-runner.html'):path.join(ROOTS[k],p.slice(k.length)); fs.stat(f,(e,st)=>{ if(e||!st.isFile()){s.writeHead(404);return s.end('nf')}
  const h={'content-type':T[path.extname(f)]||'application/octet-stream','access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin','accept-ranges':'bytes'};
  const r=q.headers.range; if(r){const m=/bytes=(\d*)-(\d*)/.exec(r);const a=m[1]?+m[1]:0,b=m[2]?+m[2]:st.size-1;s.writeHead(206,{...h,'content-range':`bytes ${a}-${b}/${st.size}`,'content-length':b-a+1});return fs.createReadStream(f,{start:a,end:b}).pipe(s)}
  s.writeHead(200,{...h,'content-length':st.size});fs.createReadStream(f).pipe(s)});
}).listen(+process.env.PORT||3611,'127.0.0.1',()=>console.log('up'));
