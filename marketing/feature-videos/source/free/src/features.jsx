import React from 'react';
import {AbsoluteFill, Img, staticFile, interpolate, spring, Easing, useCurrentFrame, useVideoConfig} from 'remotion';
import {INK,PAPER,RED,YELLOW,CL,tw,Sfx,Footer,Fade} from './common';
const img=(n,style)=><Img src={staticFile(n)} style={style}/>;

/* 1. type-rhythm-sync B: karaoke-fill-sync, word table from the transcript in the recording */
const LINES=[[['HELLO',20,38],['THERE,',42,60],['WE',66,81]],[['BRING',90,108],['LOCAL',113,134],['BAKERIES',140,172]]];
export const Transcribe=()=>{const f=useCurrentFrame(); return <Fade bg={INK}>
  {img('tframe.png',{position:'absolute',left:320,top:100,width:1280,height:720,borderRadius:24,filter:'brightness(.42)'})}
  <div style={{position:'absolute',left:320,top:18,width:1280,textAlign:'center',fontFamily:'Caveat',fontSize:58,color:YELLOW}}>the words from the video, written on your device</div>
  <div style={{position:'absolute',left:320,width:1280,top:430,fontSize:88,fontWeight:800,letterSpacing:1,lineHeight:1.7,color:PAPER}}>
  {LINES.map((ws,i)=><div key={i} style={{display:'flex',gap:34,justifyContent:'center'}}>{ws.map(([t,a,b])=>{const p=tw(f,a,b);return <span key={t} style={{position:'relative',display:'inline-block'}}>
    <span style={{color:'rgba(250,246,238,.34)'}}>{t}</span>
    <span style={{position:'absolute',inset:0,color:YELLOW,clipPath:`inset(0 ${(1-p)*100}% 0 0)`}}>{t}</span>
    {f>=a&&f<b?<span style={{position:'absolute',left:0,bottom:14,width:`${p*100}%`,height:8,background:YELLOW}}/>:null}</span>})}</div>)}
  </div>
  <Footer title="Captions written on your device" how="Upload a video and press Generate captions. A one-time model download comes first."/>
  {[20,42,66,90,113,140].map(a=><Sfx key={a} at={a} src="pop" v={0.18}/>)}
</Fade>};

/* 2. avatar-grid-radial-build-colorize: 32 tiles from the picker, ring growth, then a scatter of picks */
const rand=(s)=>{const x=Math.sin(s*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const CELLS=[];for(let r=0;r<5;r++)for(let c=0;c<8;c++){if((r===1||r===2)&&c>=2&&c<=5)continue;CELLS.push({r,c,i:r*8+c})}
const T=168;
export const Restyle=()=>{const f=useCurrentFrame(),t=f/T; return <Fade>
  {CELLS.map(({r,c,i},n)=>{const ring=Math.round(Math.hypot(c-3.5,(r-2)/0.85));const s=0.09+(ring*4+rand(i+40)*3)/T;
    const o=tw(t,s,s+0.018),sc=tw(t,s,s+0.03,0.8,1,Easing.out(Easing.quad));
    const flag=[1,6,16,23,35,38].includes(i);const at=0.42+rand(i+1600)*0.3;const k=flag?tw(t,at,at+0.036,0,1,Easing.out(Easing.quad)):0;
    return <div key={i} style={{position:'absolute',left:44+c*232,top:36+r*168,width:212,height:146,opacity:o,transform:`scale(${sc*(1+.06*k)})`,borderRadius:18,overflow:'hidden',boxSizing:'border-box',border:`${2+6*k}px solid ${k>0.5?YELLOW:INK}`,boxShadow:`${8*k}px ${8*k}px 0 ${INK}`,background:INK}}>
      {img(`look${n}.png`,{position:'absolute',width:335,left:-63,top:-39,maxWidth:'none'})}</div>})}
  <div style={{position:'absolute',left:508,width:904,top:214,height:280,textAlign:'center',color:INK,opacity:tw(t,0.02,0.1),transform:`scale(${tw(t,0.02,0.1,0.98,1)})`}}>
    <div style={{fontSize:124,fontWeight:800,letterSpacing:-4,lineHeight:1.2}}>32 looks</div>
    <div style={{fontFamily:'Caveat',fontSize:58,color:RED,opacity:tw(t,0.26,0.36)}}>pick one and the captions change</div>
  </div>
  <Footer title="32 caption looks" how="Open Motion & Style and click a look."/>
  <Sfx at={15} src="whoosh-fast" v={0.4}/>{[1,6,16,23,35,38].map(i=><Sfx key={i} at={Math.round((0.42+rand(i+1600)*0.3)*T)} src="ui-select-click" v={0.3}/>)}
</Fade>};

/* 3. before-after-slider-scrub */
const pos=(f)=>f<26?tw(f,14,26,8,76,Easing.out(Easing.cubic)):f<38?tw(f,26,38,76,70,Easing.inOut(Easing.cubic)):f<56?70:f<104?tw(f,56,104,70,40,Easing.inOut(Easing.quad)):f<122?40:tw(f,122,146,40,84,Easing.inOut(Easing.cubic));
export const Burn=()=>{const f=useCurrentFrame();const W=1280,H=720,X=320,Y=80;const p=pos(f),x=p/100*W;const sq=1+Math.min(Math.abs(p-pos(f-1))/8,1)*0.18;
  const tag=(l,bg,c,side)=><div style={{position:'absolute',top:22,[side]:22,background:bg,color:c,fontSize:40,fontWeight:800,padding:'6px 24px',borderRadius:12}}>{l}</div>;
  return <Fade>
  <div style={{position:'absolute',left:X,top:Y,width:W,height:H,borderRadius:20,overflow:'hidden',boxShadow:`14px 14px 0 ${YELLOW}`,background:INK}}>
    {img('before.png',{position:'absolute',width:W,height:H})}{tag('ORIGINAL',PAPER,INK,'right')}
    <div style={{position:'absolute',inset:0,clipPath:`inset(0 ${W-x}px 0 0)`}}>{img('after.png',{position:'absolute',width:W,height:H})}{tag('CAPTIONED',RED,'#fff','left')}</div>
    <div style={{position:'absolute',left:x-3,top:0,width:6,height:H,background:'#fff',boxShadow:'0 0 14px rgba(0,0,0,.4)'}}/>
    <div style={{position:'absolute',left:x-44,top:H/2-44,width:88,height:88,borderRadius:44,background:'#fff',transform:`scaleX(${sq})`,color:INK,fontSize:40,fontWeight:800,display:'flex',alignItems:'center',justifyContent:'center'}}>◀▶</div>
  </div>
  <Footer title="Burn in and download" how="Press Render video, compare the two versions and download."/>
  <Sfx at={14} src="whoosh-fast" v={0.55}/><Sfx at={34} src="switch-click-quick" v={0.4}/><Sfx at={122} src="transition-snap" v={0.4}/>
</Fade>};

/* 4. split-flap-title */
const CS='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const garble=(i,k)=>CS[Math.floor(rand(i*7.13+k*3.71+1)*CS.length)];
const CW=118,CH=156,FL=5,N=3;
const Half=({ch,part})=><div style={{position:'absolute',left:0,top:part==='top'?0:CH/2,width:CW,height:CH/2,overflow:'hidden',background:'#262624',borderRadius:part==='top'?'10px 10px 0 0':'0 0 10px 10px'}}>
  <div style={{position:'absolute',top:part==='top'?0:-CH/2,width:CW,height:CH,display:'flex',alignItems:'center',justifyContent:'center',fontWeight:800,fontSize:100,color:'#f4f4f2'}}>{ch}</div></div>;
const Cell=({target,i,f,start})=>{const seq=[garble(i,0),garble(i,1),garble(i,2),target];const l=f-start;const done=l>=N*FL;
  const cy=done?interpolate(l,[15,17,19,22],[0,6,-1.5,0],{...CL,easing:Easing.out(Easing.quad)}):0;let top=seq[0],bot=seq[0],flap=null;
  if(done){top=bot=target}else if(l>0){const k=Math.min(N-1,Math.floor(l/FL));const from=seq[k],to=seq[k+1];const p=Easing.in(Easing.quad)((l-k*FL)/FL);top=to;bot=from;
    const a=p<0.5;const deg=a?-p*180:90-(p-0.5)*180;flap=<div style={{position:'absolute',inset:0,transform:`rotateX(${deg}deg)`,transformOrigin:`center ${CH/2}px`,backfaceVisibility:'hidden',filter:`brightness(${a?1-p*0.9:0.55+(p-0.5)*0.9})`,zIndex:2}}><Half ch={a?from:to} part={a?'top':'bottom'}/></div>}
  return <div style={{position:'relative',width:CW,height:CH,transform:`translateY(${cy}px)`,perspective:420,borderRadius:10,boxShadow:'0 6px 18px rgba(0,0,0,.3)'}}><Half ch={top} part="top"/><Half ch={bot} part="bottom"/>{flap}<div style={{position:'absolute',top:CH/2-2,width:CW,height:4,background:'#141412',zIndex:3}}/></div>};
const Row=({text,start,f,y})=>{let n=0;return <div style={{position:'absolute',top:y,width:1920,display:'flex',gap:12,justifyContent:'center'}}>{text.split('').map((c,j)=>{if(c===' ')return <div key={j} style={{width:52}}/>;const i=n++;return <Cell key={j} target={c} i={i+start} f={f} start={start+i*4}/>})}</div>};
const ROWS=[['MP4 OR GIF',22],['1080P 720P',66]];
export const Formats=()=>{const f=useCurrentFrame(); return <Fade bg="#111318">
  {img('formats.png',{position:'absolute',width:1920,top:0,opacity:0.34,filter:'saturate(.8)'})}
  <Row text="MP4 OR GIF" start={22} f={f} y={230}/><Row text="1080P 720P" start={66} f={f} y={470}/>
  <Footer title="Render MP4 or GIF" how="Choose the size and format, then render the branded video."/>
  {ROWS.flatMap(([t,s])=>t.replace(/ /g,'').split('').map((_,i)=><Sfx key={s+'-'+i} at={s+i*4+15} src="switch-click-quick" v={0.35}/>))}
</Fade>};

/* 5. typing-code-block: character typing that keeps token colours, then the real preview */
const K='#c792ea',ID='#e8eaf0',ST='#c3e88d',PU='#89ddff';
const q=(k,v)=>[['  ',ID],[`"${k}"`,K],[': ',PU],[`"${v}"`,ST],[',',PU]];
const CODE=[[['{',PU]],q('businessName','Harbor Street Bakery'),q('tagline','Fresh bread, baked every morning'),[['  ',ID],['"offerings"',K],[': [',PU]],[['    ',ID],['"Sourdough loaves"',ST],[',',PU]],[['    ',ID],['"Custom cakes"',ST],[',',PU]],[['    ',ID],['"Catering trays"',ST]],[['  ],',PU]],q('location','Portland, OR'),[['  ',ID],['"cta"',K],[': ',PU],['"Order online today"',ST]],[['}',PU]]];
const FLAT=[];CODE.forEach((l,row)=>l.forEach(([t,color])=>[...t].forEach(ch=>FLAT.push({ch,color,row}))));
export const Business=()=>{const f=useCurrentFrame();const typed=Math.floor(tw(f,14,220)*FLAT.length);const k=tw(f,224,248,0,1,Easing.out(Easing.cubic));
  const panel={position:'absolute',top:60,height:760,borderRadius:28,boxSizing:'border-box',background:'#10121a',border:'4px solid #1c2030'};
  return <Fade bg="#0a0b10">
  <div style={{...panel,left:70,width:1000,padding:'34px 40px',fontFamily:'"SF Mono",Menlo,"DejaVu Sans Mono",monospace',fontSize:31,lineHeight:1.85,whiteSpace:'pre'}}>
    <div style={{fontSize:24,letterSpacing:6,color:'#7b86ad',marginBottom:14}}>YOUR DETAILS</div>
    {CODE.map((_,row)=><div key={row} style={{minHeight:'1.85em'}}>{FLAT.map((c,i)=>c.row===row?<span key={i} style={{color:c.color,opacity:i<=typed?1:0,background:i===typed&&typed<FLAT.length?'#3a4468':'transparent'}}>{c.ch}</span>:null)}</div>)}
  </div>
  <div style={{...panel,left:1120,width:730,padding:30}}>
    <div style={{fontSize:24,letterSpacing:6,color:'#7b86ad',marginBottom:30}}>YOUR VIDEO</div>
    <div style={{opacity:k,transform:`translateY(${(1-k)*32}px)`}}>
      <div style={{position:'relative',width:662,height:372,overflow:'hidden',borderRadius:16}}>{img('bizvid.png',{position:'absolute',width:1060,left:-199,top:-112,maxWidth:'none'})}</div>
      <div style={{display:'flex',gap:24,marginTop:44}}>{['Export MP4','Export GIF for email'].map(b=><div key={b} style={{border:'3px solid #22d3ee',color:'#22d3ee',borderRadius:14,padding:'14px 30px',fontSize:34,fontWeight:800}}>{b}</div>)}</div>
    </div>
  </div>
  <Footer title="Business videos from a template" how="Pick a template, paste your details and export an MP4 or an email GIF."/>
  <Sfx at={14} src="keyboard" v={0.35}/><Sfx at={224} src="sparkle" v={0.35}/>
</Fade>};

/* 6. ring-diagram-annotation-reveal (480x270 design space x4) */
const e=(f,a,b)=>tw(f,a,b,0,1,Easing.bezier(0.16,1,0.3,1));
const SW=[['#867ad9','primary'],['#0b0a12','secondary'],['#976938','accent'],['#f8fafc','light · default'],['#0b0a12','dark']];
export const Colours=()=>{const f=useCurrentFrame();const ap=e(f,11,50),ring=e(f,18,60),coil=e(f,30,50),ar=e(f,35,50),lay=e(f,90,134),lab=e(f,114,160),def=e(f,137,143);
  const cx=240-118*lay,s=1-0.16*lay,rot=tw(f,29,187,0,44.2),R=540-(540-61)*ap,CY=115;
  const circ=(d,x)=>({position:'absolute',left:(220-d)/2,top:(220-d)/2,width:d,height:d,borderRadius:'50%',boxSizing:'border-box',...x});
  return <Fade>
  <div style={{position:'absolute',width:480,height:270,transform:'scale(4)',transformOrigin:'0 0'}}>
    <div style={{position:'absolute',inset:0,background:'#e7dfcf',clipPath:`circle(${R*s}px at ${cx}px ${CY}px)`}}/>
    <div style={{position:'absolute',left:cx,top:CY,width:220,height:220,transform:`translate(-50%,-50%) scale(${s})`}}>
      <div style={circ(148,{border:`1px solid ${INK}`,opacity:ring,transform:`scale(${3.8-2.8*ring})`})}/>
      <div style={circ(204,{border:`7px dashed ${INK}55`,opacity:coil,transform:`rotate(${rot}deg) scale(${1.08-0.08*coil})`})}/>
      <svg width="220" height="220" style={{position:'absolute',inset:0,overflow:'visible'}}><g opacity={ar}>{Array.from({length:12},(_,i)=>{const a=(-90+i*30)*Math.PI/180;const head=97-25*ar;const P=(r,d=0)=>`${110+Math.cos(a+d)*r},${110+Math.sin(a+d)*r}`;return <g key={i}><path d={`M${P(97)}L${P(head)}`} stroke={SW[i%3][0]} strokeWidth="1.6"/><path d={`M${P(head-4)}L${P(head+2,0.035)}L${P(head+2,-0.035)}Z`} fill={SW[i%3][0]}/></g>})}</g></svg>
      <div style={circ(106,{background:'#fff',display:'grid',placeItems:'center'})}>{img('logo.png',{width:66,borderRadius:12})}</div>
    </div>
    <div style={{position:'absolute',left:250,top:20,width:214}}>
      <div style={{fontFamily:'Caveat',fontSize:19,color:RED,opacity:lab,marginBottom:6}}>colours read from your images</div>
      {SW.map(([c,n],i)=>{const k=e(f,112+i*3,120+i*3);return <div key={i} style={{display:'flex',alignItems:'center',gap:9,height:28,opacity:k,clipPath:`inset(${(1-k)*100}% 0 0 0)`,transform:`translateY(${(1-k)*9}px)`}}>
        <div style={{width:52,height:23,borderRadius:5,background:c,border:`1px solid ${INK}`}}/><div style={{fontSize:13,fontWeight:800,color:INK,width:56}}>{c}</div><div style={{fontSize:12,fontWeight:500,color:INK}}>{n}</div></div>})}
      <div style={{marginTop:6,fontSize:10,color:INK,opacity:def}}>Estimates from pixels: check your brand guide.</div>
    </div>
  </div>
  <Footer title="Colours from your logo" how="Upload a logo and press Extract colours."/>
  <Sfx at={11} src="whoosh-big" v={0.4}/><Sfx at={40} src="transition-snap" v={0.35}/><Sfx at={112} src="sparkle" v={0.3}/>
</Fade>};

/* 7. odometer-digit-roll */
const ROW=210,DW=126,DIG=[9,0,9];
const pAt=(f,i)=>{const d=DIG[i],s=20+i*7,p0=0.85*s,Tg=Math.ceil((p0+6-d)/10)*10+d;if(f<s)return 0.85*Math.max(f,0);if(f<s+16)return tw(f,s,s+16,p0,Tg+0.5,Easing.out(Easing.cubic));if(f<s+22)return tw(f,s+16,s+22,Tg+0.5,Tg,Easing.out(Easing.cubic));return Tg};
const G1={width:DW,height:ROW,lineHeight:`${ROW}px`,textAlign:'center',fontSize:190,fontWeight:800,fontVariantNumeric:'tabular-nums'};
const Strip=({p,o=1,dy=0,c})=><div style={{position:'absolute',left:0,top:0,transform:`translateY(${-(p%10)*ROW+dy}px)`,opacity:o}}>{Array.from({length:20},(_,k)=><div key={k} style={{...G1,color:c}}>{k%10}</div>)}</div>;
const Reel=({f,i,c})=>{const p=pAt(f,i),g=tw(Math.abs(p-pAt(f-1,i)),0.06,0.5);return <div style={{position:'relative',width:DW,height:ROW,overflow:'hidden'}}>{g>0.001?<><Strip p={p} c={c} o={0.25*g} dy={ROW*.5}/><Strip p={p} c={c} o={0.12*g} dy={-ROW*.5}/></>:null}<Strip p={p} c={c}/></div>};
export const Shrink=()=>{const f=useCurrentFrame();const c=f>=60&&f<68?RED:INK;const sc=interpolate(f,[56,60,66],[1,1.035,1],CL);const l=tw(f,62,80,0,1,Easing.out(Easing.quad));
  return <Fade>
  <div style={{position:'absolute',top:90,width:1920,textAlign:'center',fontFamily:'Caveat',fontSize:76,color:RED}}>hero.png, re-encoded</div>
  <div style={{position:'absolute',top:230,width:1920,display:'flex',justifyContent:'center',transform:`scale(${1.35*sc})`,transformOrigin:'960px 105px'}}>
    <Reel f={f} i={0} c={c}/><Reel f={f} i={1} c={c}/><div style={{...G1,width:70,color:c}}>.</div><Reel f={f} i={2} c={c}/><div style={{...G1,width:190,color:c}}>%</div>
  </div>
  <div style={{position:'absolute',top:565,width:1920,textAlign:'center',opacity:l,color:INK}}>
    <div style={{fontSize:84,fontWeight:800}}>smaller</div>
    <div style={{display:'inline-block',marginTop:14,fontSize:62,fontWeight:800,background:YELLOW,borderRadius:18,padding:'4px 40px'}}>1.08 MB → 100.4 KB</div>
    <div style={{fontSize:30,marginTop:14}}>The measured result for this picture. Yours will differ.</div>
  </div>
  <Footer title="Shrink heavy images" how="Upload a picture and re-encode it smaller."/>
  {[42,49,56].map(a=><Sfx key={a} at={a} src="typewriter-hit-single" v={0.55}/>)}<Sfx at={60} src="bass-hit-short" v={0.45}/>
</Fade>};

/* 8. ui-strip-away-outro: editor evaporates layer by layer, the clicked button survives, then the lock-up */
const CLICK=34,DUR=14;
const K0=0.86,OX=225,OY=18; /* 1710x1000 crop of the 2x editor capture, drawn below its own size */
export const Cutout=()=>{const f=useCurrentFrame();const {fps}=useVideoConfig();
  const layer=(x,y,w,h,start,dx,dy)=>{const p=tw(f,start,start+DUR,0,1,Easing.in(Easing.quad));return <div style={{position:'absolute',left:OX+x*K0,top:OY+y*K0,width:w*K0,height:h*K0,overflow:'hidden',opacity:1-p,transform:`translate(${dx*p}px,${dy*p}px)`}}>{img(f<CLICK+2?'cutbefore.png':'cutafter.png',{position:'absolute',left:-x*K0,top:-y*K0,width:1710*K0,height:1000*K0})}</div>};
  const bc=tw(f,CLICK+24,CLICK+42,0,1,Easing.inOut(Easing.cubic));const press=spring({frame:f-CLICK,fps,config:{damping:12,stiffness:220}});
  const ps=f<CLICK?1:1-0.12*Math.sin(Math.min(1,press)*Math.PI);const bop=tw(f,CLICK+52,CLICK+64,1,0);
  const bx=OX+1357*K0,by=OY+804*K0;const x=bx+(960-bx)*bc,y=by+(460-by)*bc,s=1+0.5*bc;
  const logo=spring({frame:f-(CLICK+62),fps,config:{damping:14,stiffness:90}});
  const cur=(a,b)=>tw(f,4,CLICK-2,a,b,Easing.inOut(Easing.quad));
  return <Fade bg="#111110">
  {layer(1018,0,692,225,CLICK+4,140,0)}
  {layer(1018,225,692,400,CLICK+8,120,20)}
  {layer(0,575,1018,425,CLICK+12,-90,60)}
  {layer(0,0,1018,575,CLICK+16,-140,0)}
  {layer(1018,625,692,375,CLICK+20,70,60)}
  <div style={{position:'absolute',left:x-270,top:y-29,width:540,height:58,borderRadius:14,opacity:bop,transform:`scale(${s*ps})`,background:'#15170d',border:'3px solid #d9f238',color:'#d9f238',display:'flex',alignItems:'center',justifyContent:'center',fontSize:27,fontWeight:800,boxShadow:`0 0 ${30+40*bc}px rgba(217,242,56,${0.2+0.35*bc})`,zIndex:30}}>✂ Cut out a person</div>
  {f>=CLICK+62?<AbsoluteFill style={{alignItems:'center'}}>
    <div style={{opacity:logo,transform:`scale(${0.86+0.14*logo})`,marginTop:20}}>{img('person.png',{height:692})}</div>
    <div style={{opacity:logo,color:PAPER,fontFamily:'Caveat',fontSize:72,marginTop:20}}>background gone</div></AbsoluteFill>:null}
  <svg width={50} height={55} viewBox="0 0 20 22" style={{position:'absolute',left:cur(500,bx+60),top:cur(300,by+8),opacity:tw(f,CLICK+6,CLICK+16,1,0),zIndex:40}}><path d="M2 1L2 17L6.5 13.2L9.4 20L12.4 18.7L9.5 12L15 11.6Z" fill="#fff" stroke={INK} strokeWidth="1.4"/></svg>
  <Footer title="Free background removal" how="Upload a picture and press Cut out a person in the free picture tools."/>
  <Sfx at={CLICK} src="ui-select-click" v={0.6}/><Sfx at={CLICK+6} src="whoosh-fast" v={0.45}/><Sfx at={CLICK+62} src="sparkle" v={0.35}/>
</Fade>};
