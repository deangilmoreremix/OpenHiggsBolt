import React,{useEffect,useRef,useState} from 'react';
import {Alert,Button,Checkbox,Collapse,Drawer,Select,Space,Table,Tag,message} from 'antd';
import {request} from '@/utils/request';
import {getToken} from '@/utils/auth';
import {sharedReadRequest,invalidateSharedReads} from '@/utils/sharedReadRequest';
import Auth from '@/components/Auth';
import BusinessStoragePolicyPanel from './BusinessStoragePolicyPanel';
type Ref={kind:'AGENT'|'SKILL';code:string;versionId:string};
type Descriptor={reference:Ref;name:string;packageDigest:string;defaultModelCode:string;selectableModelCodes:string[];dependencies:Ref[]};
type Binding=Ref&{providerCode:string;packageDigest:string;defaultEntry:boolean;sortOrder:number};
type Option={providerCode:string;entrypoint:Descriptor};
type View={sceneCode:string;revision:string;bindings:{binding:Binding;entrypoint?:Descriptor;available:boolean;unavailableReason?:string}[];models:any[]};
type ComputeView={sceneCode:string;poolCode:string;revision:string;pools:{code:string;enabledNodes:number;engines:string[]}[]};
const flights=new Map<string,Promise<any>>(),keyOf=(provider:string,r:Ref)=>JSON.stringify([provider,r.kind,r.code,r.versionId]);
function saveBinding(data:{sceneCode:string;expectedRevision:string;bindings:Binding[]}){
 const key=JSON.stringify([getToken(),data]),active=flights.get(key);if(active)return active;
 const promise=request({url:'/aid/funcconfig/entrypoints',method:'post',data,headers:{repeatSubmit:false}}).then(result=>{invalidateSharedReads('/aid/funcconfig/entrypoints');return result;}).finally(()=>flights.delete(key));flights.set(key,promise);return promise;
}
function saveComputePool(data:{sceneCode:string;poolCode:string;expectedRevision:string}){
 const key=JSON.stringify(['compute-pool',getToken(),data]),active=flights.get(key);if(active)return active;
 const promise=request({url:'/aid/funcconfig/entrypoints/compute-pool',method:'post',data,headers:{repeatSubmit:false}}).then(result=>{invalidateSharedReads('/aid/funcconfig/entrypoints');return result;}).finally(()=>flights.delete(key));flights.set(key,promise);return promise;
}
export default function BusinessEntrypointDrawer({scene,onClose}:{scene:{funcCode:string;funcName:string}|null;onClose:()=>void}){
 const [view,setView]=useState<View|null>(null),[options,setOptions]=useState<Option[]>([]),[bindings,setBindings]=useState<Binding[]>([]);
 const [compute,setCompute]=useState<ComputeView|null>(null),[pool,setPool]=useState(''),[poolBusy,setPoolBusy]=useState(false),[storageBusy,setStorageBusy]=useState(false);const poolPending=useRef(false);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[failure,setFailure]=useState('');const pending=useRef(false);
 useEffect(()=>{let live=true;setView(null);setCompute(null);setPool('');setFailure('');if(!scene)return;setLoading(true);
  const base='/aid/funcconfig/entrypoints/'+encodeURIComponent(scene.funcCode);
  Promise.all([sharedReadRequest(base,undefined,true),sharedReadRequest(base+'/options',undefined,true),sharedReadRequest(base+'/compute-pool',undefined,true)]).then(([data,choices,resources]:any[])=>{if(live){setView(data.data);setBindings(data.data.bindings.map((item:any)=>item.binding));setOptions(choices.data||[]);setCompute(resources.data);setPool(resources.data.poolCode||'');}})
   .catch((error:any)=>{if(live)setFailure(error?.msg||error?.message||'Failed to read scene entry points');}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};
 },[scene?.funcCode]);
 const save=async()=>{if(pending.current||!scene||!view)return;pending.current=true;setBusy(true);setFailure('');
  try{const result:any=await saveBinding({sceneCode:scene.funcCode,expectedRevision:view.revision,bindings});setView(result.data);setBindings(result.data.bindings.map((item:any)=>item.binding));message.success('Fixed entry point of business scene saved');}
  catch(error:any){setFailure(error?.msg||error?.message||'Save unconfirmed; current selection kept');}finally{pending.current=false;setBusy(false);}};
 const known=new Map(options.map(option=>[keyOf(option.providerCode,option.entrypoint.reference),option]));
 const savePool=async()=>{if(poolPending.current||!scene||!compute)return;poolPending.current=true;setPoolBusy(true);setFailure('');
  try{const result:any=await saveComputePool({sceneCode:scene.funcCode,poolCode:pool,expectedRevision:compute.revision});setCompute(result.data);setPool(result.data.poolCode||'');message.success('Compute pool binding saved; running tasks keep their original machine');}
  catch(error:any){setFailure(error?.msg||error?.message||'Pool save unconfirmed; current selection kept');}finally{poolPending.current=false;setPoolBusy(false);}};
 for(const item of view?.bindings||[])if(item.entrypoint)known.set(keyOf(item.binding.providerCode,item.entrypoint.reference),{providerCode:item.binding.providerCode,entrypoint:item.entrypoint});
 return <Drawer title={`${scene?.funcName||''} · Agent / Skill binding`} width={1000} open={!!scene} onClose={()=>{if(!busy&&!poolBusy&&!storageBusy)onClose();}}
  extra={<Auth permission="aid:funcconfig:edit"><Button type="primary" loading={busy} disabled={!view||loading} onClick={()=>void save()}>Save binding</Button></Auth>}>
  <Space direction="vertical" size="middle" style={{width:'100%'}}>
   {failure&&<Alert type="error" showIcon message={failure}/>}
   <Alert type="info" showIcon message="Binds existing pinned versions; running tasks keep their original version. Model capability, parameters and SKUs follow this business’s model configuration."/>
   {scene&&<BusinessStoragePolicyPanel sceneCode={scene.funcCode} onBusyChange={setStorageBusy}/>}
   <Space direction="vertical" style={{width:'100%'}}>
    <label htmlFor="business-compute-pool">Compute pool</label>
    <Space.Compact style={{width:'100%'}}>
     <Select id="business-compute-pool" aria-describedby="business-compute-pool-help" aria-label="Compute pool" style={{flex:1}} value={pool} disabled={poolBusy||loading||!compute} onChange={setPool}
      options={[{value:'',label:'No compute pool bound'},...(compute?.pools||[]).map(item=>({value:item.code,label:`${item.code} · ${item.enabledNodes} enabled · ${item.engines.join(' / ')}`})),...(pool&&!compute?.pools.some(item=>item.code===pool)?[{value:pool,label:`${pool} · currently unavailable`}]:[])]}/>
     <Auth permission="aid:funcconfig:edit"><Button loading={poolBusy} disabled={!compute||loading||busy} onClick={()=>void savePool()}>Save pool</Button></Auth>
    </Space.Compact>
    <div id="business-compute-pool-help">New tasks pick a healthy machine from this pool and atomically reserve a slot; preview and resume use the original machine. Concurrency, per-slot resources and maintenance are configured in compute resource management.</div>
   </Space>
   {!loading&&options.length===0&&<Alert type="warning" message="This business has no usable execution entry. Check the module adapter, published versions and business model configuration."/>}
   <Select mode="multiple" aria-label="Select scene Agent and Skill" placeholder="Select published pinned Agent / Skill versions" loading={loading} style={{width:'100%'}} disabled={busy||!view}
    value={bindings.map(b=>keyOf(b.providerCode,b))} options={[...known.entries()].map(([value,option])=>({value,label:`${option.entrypoint.reference.kind} · ${option.entrypoint.name} · v${option.entrypoint.reference.versionId}`}))}
    onChange={keys=>setBindings(keys.map((key,index)=>{const option=known.get(key)!;const prior=bindings.find(b=>keyOf(b.providerCode,b)===key);return prior?{...prior,sortOrder:index}:{providerCode:option.providerCode,...option.entrypoint.reference,packageDigest:option.entrypoint.packageDigest,defaultEntry:false,sortOrder:index};}))}/>
   <Table rowKey={b=>keyOf(b.providerCode,b)} dataSource={bindings} pagination={false} loading={loading} columns={[
    {title:'Type',dataIndex:'kind',render:kind=><Tag>{kind}</Tag>},{title:'Fixed entry',render:(_,b)=>known.get(keyOf(b.providerCode,b))?.entrypoint.name||b.code},{title:'Version',dataIndex:'versionId'},
    {title:'Default entry',render:(_,b)=><Checkbox checked={b.defaultEntry} disabled={busy} onChange={e=>setBindings(items=>items.map(item=>item.kind===b.kind?{...item,defaultEntry:keyOf(item.providerCode,item)===keyOf(b.providerCode,b)&&e.target.checked}:item))}>Set as default</Checkbox>},
    {title:'Availability',render:(_,b)=>{const item=view?.bindings.find(item=>keyOf(item.binding.providerCode,item.binding)===keyOf(b.providerCode,b));return item&&!item.available?<Tag color="red">{item.unavailableReason}</Tag>:<Tag>Verified on save</Tag>;}}
   ]}/>
   <Collapse items={(view?.models||[]).map(model=>({key:model.modelCode+':'+model.capabilityCode,label:`${model.modelName} · ${model.capabilityCode||'Default capability'}`,children:<Space direction="vertical" style={{width:'100%'}}>
    <Table rowKey={(r:any,index)=>r.name||r.key||String(index)} pagination={false} size="small" dataSource={model.parameterSchema||[]} columns={[{title:'Parameter',render:(_,r:any)=>r.label||r.name||r.key},{title:'Fields',render:(_,r:any)=>r.name||r.key},{title:'Type',dataIndex:'type'},{title:'Description',dataIndex:'description'}]}/>
    {model.billing?.rules?.length?<><div>{model.billing.billingDesc}</div><Table rowKey={(r:any,index)=>r.skuCode||String(index)} size="small" pagination={false} scroll={{x:true}} dataSource={model.billing.rules}
     columns={(model.billing.columns||[]).map((column:any)=>({title:(column.label||column.title||column.key)+(column.unit?` (${column.unit})`:''),dataIndex:column.key,render:(value:any)=>value==null?'—':typeof value==='object'?JSON.stringify(value):String(value)}))}/></>:<Alert type="warning" message="No authoritative pricing details to show yet; this does not mean it is free."/>}
   </Space>}))}/>
  </Space>
 </Drawer>;
}
