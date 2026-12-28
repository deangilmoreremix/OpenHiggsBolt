// Stand-in for the model behind SmartChat's agent, for recording only: it answers the OpenAI Responses API with a fixed script
// (read the project, make a track, place the clip, add a title, reply), so the real editor does the real edits with no paid call.
//   node e2e/marketing-demos/studios/smart-fake-model.cjs   then run apps/openchatcut with LLM_PROVIDER=openai,
//   LLM_OPENAI_BASE_URL=http://127.0.0.1:3199/v1, LLM_OPENAI_API_KEY=sk-fake (on a machine with an HTTP proxy the editor's
//   server/net.ts sends loopback through it too, so record from a scratch copy with that line skipped).
const http=require('http');let n=0;
const REPLY='Done. I put your clip on the timeline and added the title "Sample product film". Play it back, then adjust either one by hand.';
http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d);q.on('end',async()=>{
let j={};try{j=JSON.parse(b)}catch{}
const input=j.input||[];let lastUser=0;input.forEach((m,i)=>{if(m.role==='user')lastUser=i});
const outs=input.slice(lastUser).filter(m=>m.type==='function_call_output');
const hasTools=(j.tools||[]).length>0;let call=null,text=null;
if(!hasTools)text='Sample product film';
else if(outs.length===0)call=['read_project',{view:'assets'}];
else if(outs.length===1)call=['edit_track',{action:'create',json:JSON.stringify({trackType:'video'})}];
else if(outs.length===2){const m=String(outs[0].output).match(/"assets":\[\{"id":"([^"]+)"/);call=['edit_item',{adds:[{type:'video',assetId:m?m[1]:'',track:'V1',fromFrame:0}]}];}
else if(outs.length===3)call=['edit_item',{adds:[{type:'text',text:'Sample product film',track:'V2',fromFrame:0,durationInFrames:120,fontSize:84,color:'#ffffff',fontWeight:700}]}];
else text=REPLY;
r.writeHead(200,{'content-type':'text/event-stream'});let seq=0;const send=o=>r.write(`event: ${o.type}\ndata: ${JSON.stringify({sequence_number:seq++,...o})}\n\n`);
const id='resp_'+(++n),sleep=ms=>new Promise(s=>setTimeout(s,ms));
send({type:'response.created',response:{id,created_at:1,model:'sample-model'}});
await sleep(900);
if(call){const item={type:'function_call',id:'fc_'+n,call_id:'call_'+n,name:call[0],arguments:''};const a=JSON.stringify(call[1]);
send({type:'response.output_item.added',output_index:0,item});send({type:'response.function_call_arguments.delta',item_id:item.id,output_index:0,delta:a});
send({type:'response.output_item.done',output_index:0,item:{...item,arguments:a,status:'completed'}});}
else{const item={type:'message',id:'msg_'+n,role:'assistant'};send({type:'response.output_item.added',output_index:0,item});
for(const w of text.match(/\S+\s*/g)){send({type:'response.output_text.delta',item_id:item.id,output_index:0,delta:w});await sleep(60);}
send({type:'response.output_item.done',output_index:0,item:{...item,status:'completed',content:[{type:'output_text',text,annotations:[]}]}});}
send({type:'response.completed',response:{id,created_at:1,model:'sample-model',usage:{input_tokens:1200,output_tokens:80}}});r.end();});}).listen(3199,'127.0.0.1');
