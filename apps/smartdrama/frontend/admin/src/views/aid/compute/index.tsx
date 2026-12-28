import NodeCaCertificate from './NodeCaCertificate';
import SceneAssistantSetting from './SceneAssistantSetting';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Col, Descriptions, Drawer, Form, Input, InputNumber, Modal, Row, Select, Space, Steps, Table, Tag, Typography, message } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import Auth from '@/components/Auth';
import SectionTitle from '@/components/SectionTitle';
import { listComputeNodes, readComputeNode, saveComputeNode, probeComputeNode, activateComputeNode, changeComputeHealth, type ComputeNode, type ComputeConfiguration, type ComputeProbeResult } from '@/api/aid/compute';

const MiB = 1048576;
const engineOptions = [{label:'Three.js',value:'threejs'},{label:'Blender',value:'blender'}];
const defaults: ComputeConfiguration = {
  name:'',endpoint:'',poolCode:'default',credentialRef:null,engines:['threejs','blender'],
  limits:{maxConcurrent:1,engineConcurrent:{threejs:1,blender:1},taskConcurrent:{},
    capacity:{cpuMillis:1000,memoryBytes:2048*MiB,scratchBytes:4096*MiB},minimumFreeBytes:2048*MiB},
  executionTimeoutSeconds:600,queueLimit:20,storageAlias:'jobs',
};
type Rule = {code:string; maximum:number};
type SlotValues={engine:string;taskKind:string;cpuCores:number;memoryMiB:number;scratchMiB:number;timeoutSeconds:number};
type Values = {tlsCaPem?:string|null;name:string;endpoint:string;poolCode:string;credentialRef?:string;engines:string[];maxConcurrent:number;
  cpuCores:number;memoryMiB:number;scratchMiB:number;minimumFreeMiB:number;executionTimeoutSeconds:number;queueLimit:number;storageAlias:string;
  engineRules:Rule[];taskRules:Rule[];probeWorkerId?:string;probeSecret?:string;slots:SlotValues[]};
const toValues=(c:ComputeConfiguration):Values=>({...c,maxConcurrent:c.limits.maxConcurrent,cpuCores:c.limits.capacity.cpuMillis/1000,
  memoryMiB:c.limits.capacity.memoryBytes/MiB,scratchMiB:c.limits.capacity.scratchBytes/MiB,minimumFreeMiB:c.limits.minimumFreeBytes/MiB,
  credentialRef:c.credentialRef||undefined,engineRules:Object.entries(c.limits.engineConcurrent).map(([code,maximum])=>({code,maximum})),
  taskRules:Object.entries(c.limits.taskConcurrent).map(([code,maximum])=>({code,maximum})),
  slots:(c.slots||[]).map(slot=>({engine:slot.engine,taskKind:slot.taskKind,cpuCores:slot.resources.cpuMillis/1000,memoryMiB:slot.resources.memoryBytes/MiB,scratchMiB:slot.resources.scratchBytes/MiB,timeoutSeconds:slot.timeoutSeconds}))});
function rules(rows:Rule[],maximum:number,engines?:string[]) {
  const result:Record<string,number>={};
  for(const row of rows||[]){
    if(!row?.code||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(row.code)||Object.prototype.hasOwnProperty.call(result,row.code))throw Error('Category code cannot be empty, duplicated or contain special characters');
    if(!Number.isInteger(row.maximum)||row.maximum<0||row.maximum>maximum)throw Error('Category concurrency cannot exceed per-machine total; 0 means not accepting such tasks');
    if(engines&&!engines.includes(row.code))throw Error('Concurrency rules include unselected engines');result[row.code]=row.maximum;
  }return result;
}
function quantity(value:number,multiplier:number){const result=value*multiplier;if(!Number.isSafeInteger(result)||result<0)throw Error('Resource amounts must convert to valid integer units');return result;}
function configuration(v:Values):ComputeConfiguration {const result:ComputeConfiguration={tlsCaPem:v.tlsCaPem||null,name:v.name.trim(),endpoint:v.endpoint.trim(),poolCode:v.poolCode.trim(),credentialRef:v.credentialRef?.trim()||null,
  engines:v.engines,storageAlias:v.storageAlias.trim(),executionTimeoutSeconds:v.executionTimeoutSeconds,queueLimit:v.queueLimit,
  limits:{maxConcurrent:v.maxConcurrent,engineConcurrent:rules(v.engineRules,v.maxConcurrent,v.engines),taskConcurrent:rules(v.taskRules,v.maxConcurrent),
    capacity:{cpuMillis:quantity(v.cpuCores,1000),memoryBytes:quantity(v.memoryMiB,MiB),scratchBytes:quantity(v.scratchMiB,MiB)},minimumFreeBytes:quantity(v.minimumFreeMiB,MiB)},
  slots:(v.slots||[]).map(slot=>({engine:slot.engine,taskKind:slot.taskKind,resources:{cpuMillis:quantity(slot.cpuCores,1000),memoryBytes:quantity(slot.memoryMiB,MiB),scratchBytes:quantity(slot.scratchMiB,MiB)},timeoutSeconds:slot.timeoutSeconds}))};
  const keys=new Set<string>();for(const slot of result.slots||[]){const key=JSON.stringify([slot.engine,slot.taskKind]);
    if(!v.engines.includes(slot.engine)||!slot.taskKind||keys.has(key))throw Error('Invalid slot engine or task type; the same spec cannot be configured twice');keys.add(key);
    if(slot.resources.cpuMillis<=0||slot.resources.memoryBytes<=0||slot.resources.scratchBytes<=0||slot.resources.cpuMillis>result.limits.capacity.cpuMillis||slot.resources.memoryBytes>result.limits.capacity.memoryBytes||slot.resources.scratchBytes>result.limits.capacity.scratchBytes)throw Error('A single slot’s resources cannot exceed the machine quota');
    if(slot.timeoutSeconds<1||slot.timeoutSeconds>v.executionTimeoutSeconds)throw Error('Slot timeout cannot exceed node execution timeout');
  }return result;}
const required=[{required:true,message:'Fill in this field'}];
const codeRules=[...required,{pattern:/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/,message:'Use letters, digits, dots, underscores or hyphens'}];

function createComputeRequestId(): string {
  const crypto = globalThis.crypto;
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto?.getRandomValues !== 'function') {
    throw new Error('This browser cannot generate a secure save ID. Use HTTPS or update your browser');
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export default function ComputeNodesPage(){
  const [rows,setRows]=useState<ComputeNode[]>([]),[total,setTotal]=useState(0),[loading,setLoading]=useState(false);
  const [query,setQuery]=useState({pageNum:1,pageSize:10,keyword:''}),[keyword,setKeyword]=useState(''),[epoch,setEpoch]=useState(0);
  const [open,setOpen]=useState(false),[editing,setEditing]=useState<ComputeNode|null>(null),[detail,setDetail]=useState<ComputeNode|null>(null);
  const [saving,setSaving]=useState(false),[failure,setFailure]=useState('');const [form]=Form.useForm<Values>();
  const [stage,setStage]=useState(0),[checking,setChecking]=useState(false),[probe,setProbe]=useState<ComputeProbeResult|null>(null);
  const [certificateBusy,setCertificateBusy]=useState(false);
  const probeFlight=useRef(false);
  const [activating,setActivating]=useState<string|null>(null);const activationFlight=useRef(false);
  const [activationTarget,setActivationTarget]=useState<ComputeNode|null>(null),[activationFailure,setActivationFailure]=useState('');
  const [healthBusy,setHealthBusy]=useState<string|null>(null);const healthFlight=useRef(false);
  const healthAction=async(row:ComputeNode,operation:'health'|'maintenance')=>{
    if(healthFlight.current)return;healthFlight.current=true;setHealthBusy(row.nodeKey);
    try{await changeComputeHealth(operation,{nodeKey:row.nodeKey,...(operation==='maintenance'?{enabled:row.state!=='MAINTENANCE'}:{})});
      message.success(operation==='health'?'Node health check passed':row.state==='MAINTENANCE'?'Left maintenance; check health before accepting tasks':'Entered maintenance; running tasks are kept');}
    catch(error:any){message.error(error?.msg||error?.message||'Operation unconfirmed. Refresh and check');}
    finally{healthFlight.current=false;if(alive.current){setHealthBusy(null);setEpoch(n=>n+1);}}
  };
  const activate=(row:ComputeNode)=>{if(activationFlight.current)return;setActivationFailure('');setActivationTarget(row);};
  const confirmActivation=async()=>{const row=activationTarget;if(!row||activationFlight.current)return;
    activationFlight.current=true;setActivating(row.nodeKey);setActivationFailure('');
    try{await activateComputeNode({nodeKey:row.nodeKey,expectedRevision:row.revision});if(alive.current){setActivationTarget(null);setEpoch(n=>n+1);message.success('Compute node confirmed the configuration is effective');}}
    catch(error:any){if(alive.current)setActivationFailure(error?.msg||error?.message||'Enabling unconfirmed; retrying will first check the node version');}
    finally{activationFlight.current=false;if(alive.current)setActivating(null);}
  };
  const flight=useRef(false),requestId=useRef(''),alive=useRef(true),generation=useRef(0);
  const editorGeneration = useRef(0);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{const current=++generation.current;setLoading(true);
    listComputeNodes(query,epoch>0).then((result:any)=>{if(alive.current&&current===generation.current){setRows(result.rows||[]);setTotal(result.total||0);}})
      .catch(()=>{if(alive.current&&current===generation.current)message.error('Failed to read compute nodes. Please retry');})
      .finally(()=>{if(alive.current&&current===generation.current)setLoading(false);});
  },[query,epoch]);
  const initializeEditor = (current: ComputeNode | null) => {
    setEditing(current);
    requestId.current = '';
    setFailure('');
    setStage(0);
    setProbe(null);
    form.setFieldsValue({
      ...toValues(current?.configuration || defaults),
      probeWorkerId: current?.workerId || '',
      probeSecret: '',
    });
    setOpen(true);
  };
  const add = () => {
    editorGeneration.current += 1;
    initializeEditor(null);
  };
  const edit = async (row: ComputeNode) => {
    const currentGeneration = ++editorGeneration.current;
    try {
      const result = await readComputeNode(row.nodeKey) as { data?: ComputeNode };
      if (!alive.current || currentGeneration !== editorGeneration.current) return;
      if (!result.data?.configuration) throw new Error('No node configuration returned');
      initializeEditor(result.data);
    } catch {
      if (alive.current && currentGeneration === editorGeneration.current) {
        message.error({ key: 'compute-node-read', content: 'Failed to read node configuration. Please retry' });
      }
    }
  };
  const checkConnection=async()=>{
    if(probeFlight.current||certificateBusy)return;probeFlight.current=true;setChecking(true);setFailure('');
    try{
      const v=await form.validateFields(['name','endpoint','probeWorkerId','probeSecret','tlsCaPem']);
      const result:any=await probeComputeNode({endpoint:v.endpoint.trim(),workerId:v.probeWorkerId?.trim()||'',secret:v.probeSecret||undefined,nodeKey:editing?.nodeKey,tlsCaPem:v.tlsCaPem||''});
      if(!Array.isArray(result.data?.routes)||!result.data.routes.length)throw Error('Compute node lacks executor info. Update the Worker and test again');
      if(!alive.current)return;setProbe(result.data);form.setFieldValue('probeSecret','');
      if(!editing){form.setFieldValue('engines',result.data.engines);form.setFieldValue('engineRules',result.data.engines.map((code:string)=>({code,maximum:1})));
        form.setFieldValue('slots',result.data.routes.map((route:{engine:string;taskKind:string})=>({...route,cpuCores:1,memoryMiB:1024,scratchMiB:1024,timeoutSeconds:600})));}
      setStage(1);
    }catch(error:any){if(alive.current&&!error?.errorFields)setFailure(error?.msg||error?.message||'Connection check failed. Make sure the compute service is online');}
    finally{probeFlight.current=false;if(alive.current)setChecking(false);}
  };
  const advance=async()=>{if(stage===0){await checkConnection();return;}
    if(stage===1){try{configuration(await form.validateFields());setFailure('');setStage(2);}catch(error:any){if(!error?.errorFields)setFailure(error?.message||'Check the resource configuration');}return;}
    await save();};
  const save=async()=>{if(flight.current)return;flight.current=true;setSaving(true);setFailure('');
    try {
      if (!probe) throw new Error('Test the compute node connection first');
      const values = await form.validateFields();
      const nodeConfiguration = configuration(values);
      requestId.current ||= createComputeRequestId();
      await saveComputeNode({
        nodeKey: editing?.nodeKey || null,
        expectedRevision: editing?.revision || null,
        clientRequestId: requestId.current,
        configuration: nodeConfiguration,
        probeId: probe.proofId,
      });
      if(alive.current){setOpen(false);setEpoch(n=>n+1);message.success('Configuration draft saved; affects new tasks only after verification and enabling');}
    }catch(error:any){if(alive.current&&!error?.errorFields)setFailure(error?.msg||error?.message||'Save unconfirmed. Keep the current content and retry');}
    finally{flight.current=false;if(alive.current)setSaving(false);}};
  const number=(name:keyof Values,label:string,min:number,max:number,unit:string,step=1)=><Col xs={24} md={12} key={name}><Form.Item name={name} label={label} rules={required}><InputNumber min={min} max={max} step={step} addonAfter={unit} style={{width:'100%'}}/></Form.Item></Col>;
  const ruleList=(name:'engineRules'|'taskRules',label:string)=><Form.List name={name}>{(fields,{add,remove})=><Card size="small" title={label} style={{marginBottom:16}}>
    {fields.map(field=><Row gutter={12} key={field.key} align="middle"><Col xs={12} md={13}><Form.Item name={[field.name,'code']} rules={codeRules} label="Category code"><Input placeholder={name==='engineRules'?'threejs':'build'}/></Form.Item></Col>
      <Col xs={9} md={8}><Form.Item name={[field.name,'maximum']} dependencies={['maxConcurrent']} rules={[...required,{validator:(_,value)=>Number.isInteger(value)&&value>=0&&value<=form.getFieldValue('maxConcurrent')?Promise.resolve():Promise.reject(new Error('Category concurrency cannot exceed per-machine total; 0 means not accepting such tasks'))}]} label="Concurrency limit"><InputNumber min={0} max={10000} style={{width:'100%'}}/></Form.Item></Col>
      <Col span={3}><Button aria-label={`Delete${label} No. ${field.name+1} items`} icon={<DeleteOutlined/>} onClick={()=>remove(field.name)}/></Col></Row>)}
    <Button icon={<PlusOutlined/>} onClick={()=>add({code:'',maximum:1})}>Add limit</Button>
  </Card>}</Form.List>;
  return <div className="app-container"><Space direction="vertical" size="middle" style={{width:'100%'}}>
    <SceneAssistantSetting refreshKey={epoch} />
    <Card><Space direction="vertical" size="middle" style={{width:'100%'}}>
    <SectionTitle title="Compute node"/>
    <Typography.Paragraph type="secondary">Manage compute service connections and resource quotas. Configured values are scheduling caps; actual capacity follows node verification and reports.</Typography.Paragraph>
    <Space wrap><Input aria-label="Search compute nodes" placeholder="Node name" value={keyword} maxLength={100} onChange={e=>setKeyword(e.target.value)} onPressEnter={()=>setQuery({...query,pageNum:1,keyword})}/>
      <Button icon={<SearchOutlined/>} onClick={()=>setQuery({...query,pageNum:1,keyword})}>Search</Button><Button icon={<ReloadOutlined/>} loading={loading} onClick={()=>setEpoch(n=>n+1)}>Refresh</Button>
      <Auth permission="aid:compute:edit"><Button type="primary" icon={<PlusOutlined/>} onClick={add}>Add node</Button></Auth></Space>
    <Table rowKey="nodeKey" dataSource={rows} loading={loading} scroll={{x:980}} pagination={{current:query.pageNum,pageSize:query.pageSize,total,showSizeChanger:true,onChange:(pageNum,pageSize)=>setQuery({...query,pageNum,pageSize})}}
      columns={[
        {title:'Node name',dataIndex:['configuration','name'],render:(name:string,row:ComputeNode)=><Button type="link" onClick={()=>setDetail(row)}>{name}</Button>},
        {title:'Resource pool',dataIndex:['configuration','poolCode']},
        {title:'Supported engines',render:(_,row:ComputeNode)=>row.configuration.engines.join(', ')},
        {title:'Total concurrency limit',dataIndex:['configuration','limits','maxConcurrent']},
        {title:'Resource quota',render:(_,row:ComputeNode)=>`${row.configuration.limits.capacity.cpuMillis/1000} cores / ${row.configuration.limits.capacity.memoryBytes/MiB} MiB`},
        {title:'Configuration status',render:(_,row:ComputeNode)=><Space wrap><Tag color={row.state==='ACTIVE'?'green':undefined}>{row.state==='DRAFT'?'Disabled':row.state==='ACTIVE'?'Enabled':row.state==='MAINTENANCE'?'Under maintenance':row.state}</Tag><span>{row.verifiedAt?'Connection verified':'To be tested'}  · draft v{row.revision}{row.activeRevision?` / effective v${row.activeRevision}`:''}</span></Space>},
        {title:'Run health',width:180,render:(_,row:ComputeNode)=><Space direction="vertical" size={0}><Tag color={row.healthStatus==='ONLINE'&&row.healthFresh?'green':row.healthStatus==='UNAVAILABLE'?'red':undefined}>{row.healthStatus==='ONLINE'?(row.healthFresh?'Online':'Needs review'):row.healthStatus==='UNAVAILABLE'?'Unavailable':'To be checked'}</Tag><span>{row.healthCheckedAt?new Date(row.healthCheckedAt).toLocaleString():'No health receipt yet'}</span></Space>},
        {title:'Actions',fixed:'right',width:290,render:(_,row:ComputeNode)=><Auth permission="aid:compute:edit"><Space wrap><Button type="link" icon={<EditOutlined/>} onClick={()=>void edit(row)}>Edit</Button><Button type="link" disabled={!row.verifiedAt||row.activeRevision===row.revision} loading={activating===row.nodeKey} onClick={()=>activate(row)}>Enabled</Button><Button type="link" disabled={!row.activeRevision} loading={healthBusy===row.nodeKey} onClick={()=>void healthAction(row,'health')}>Health check</Button><Button type="link" disabled={!row.activeRevision||healthBusy!==null} onClick={()=>void healthAction(row,'maintenance')}>{row.state==='MAINTENANCE'?'Leave maintenance':'Enter maintenance'}</Button></Space></Auth>},
      ]}/>
    </Space></Card></Space>
  <Modal title="Enable compute node configuration" open={activationTarget!==null} okText="Push and enable" cancelText="Cancel"
    onOk={()=>void confirmActivation()} confirmLoading={activating!==null} maskClosable={activating===null}
    cancelButtonProps={{disabled:activating!==null}} onCancel={()=>{if(!activationFlight.current){setActivationTarget(null);setActivationFailure('');}}}>
    <Typography.Paragraph>Push configuration v{activationTarget?.revision}  to  {activationTarget?.configuration.name}. It is marked effective only after the machine confirms; running tasks keep their original quota.</Typography.Paragraph>
    {activationFailure&&<Alert role="alert" type="error" showIcon message={activationFailure}/>}
  </Modal>
  <Modal title={<div>{editing?'Edit compute node':'Add compute resources'}<Steps current={stage} size="small" items={[{title:'Test connection'},{title:'Resources & concurrency'},{title:'Review configuration'}]} style={{marginTop:16}}/></div>} open={open} width={820} style={{top:24}} styles={{body:{maxHeight:'calc(100dvh - 240px)',overflowY:'auto',paddingRight:8}}} onCancel={()=>{if(!saving&&!checking&&!certificateBusy){form.setFieldValue('probeSecret','');setOpen(false);}}} onOk={()=>void advance()} confirmLoading={saving||checking||certificateBusy} okText={stage===0?'Test connection and continue':stage===1?'Review configuration':'Save configuration draft'} cancelButtonProps={{disabled:saving||checking||certificateBusy}} maskClosable={!saving&&!checking&&!certificateBusy}>
    <Alert type="info" showIcon message="Saving a draft does not start accepting tasks, nor change running tasks’ configuration." style={{marginBottom:16}}/>
    {failure&&<Alert role="alert" type="error" showIcon message={failure} style={{marginBottom:16,position:'sticky',top:0,zIndex:2}}/>}
    <Form form={form} layout="vertical" disabled={saving||checking||certificateBusy} preserve onValuesChange={values=>{if(['endpoint','probeWorkerId','probeSecret','tlsCaPem'].some(key=>key in values)){setProbe(null);setStage(0);}}}>
      <div hidden={stage!==0}>
      <Row gutter={16}><Col xs={24} md={12}><Form.Item name="name" label="Node name" rules={required}><Input maxLength={100}/></Form.Item></Col>
      <Col xs={24} md={12}><Form.Item name="poolCode" label="Pool code" rules={codeRules}><Input maxLength={100}/></Form.Item></Col></Row>
      <Form.Item name="endpoint" label="Compute service URL" rules={required} extra="HTTPS root address with port, e.g. https://compute.example.com:9443; HTTP is fine for local acceptance testing."><Input maxLength={500}/></Form.Item>
      {open&&<Form.Item name="tlsCaPem" label="Node CA certificate (optional)"><NodeCaCertificate onBusyChange={setCertificateBusy} disabled={saving||checking}/></Form.Item>}
      <Form.Item name="probeWorkerId" label="Compute service identity" rules={codeRules} extra="Enter the service identity generated when installing the Worker; detection verifies the machine identity."><Input maxLength={100}/></Form.Item>
      <Form.Item name="probeSecret" label="Auth key" rules={[{validator:(_,value)=>value||editing?.credentialConfigured||probe?Promise.resolve():Promise.reject(new Error('An auth key is required for the first test'))}]} extra={editing?.credentialConfigured?'Credentials saved; leave empty to reuse. A new key triggers re-verification.':'Stored encrypted after a successful test; the admin page does not show the key.'}><Input.Password autoComplete="new-password" maxLength={1024}/></Form.Item>
      </div>
      <div hidden={stage!==1}>
      {probe&&<Descriptions size="small" bordered column={2} title="Actual machine probe results" style={{marginBottom:16}} items={[
        {key:'cpu',label:'Process usable CPU limit',children:`${probe.resources.cpuMillis/1000} cores`},
        {key:'memory',label:'Visible memory limit',children:`${Math.floor(probe.resources.memoryBytes/MiB)} MiB`},
        {key:'disk',label:'Current free disk',children:`${Math.floor(probe.resources.scratchFreeBytes/MiB)} MiB`},
        {key:'running',label:'Running tasks',children:probe.activeJobs},
      ]}/>}
      <Form.Item name="storageAlias" label="Execution storage volume ID" rules={codeRules} extra="The node verifies usable directories; system paths cannot be specified via task content."><Input maxLength={100}/></Form.Item>
      <Form.Item name="engines" label="Supported engines" rules={required}><Select mode="tags" options={engineOptions}/></Form.Item>
      <Typography.Title level={5}>Concurrency and resource quota</Typography.Title>
      <Typography.Paragraph type="secondary">Total concurrency and category limits apply together. A category limit cannot exceed total concurrency; 0 means not accepting such tasks. Categories not set separately are still bound by total concurrency and resource limits.</Typography.Paragraph>
      <Row gutter={16}>{number('maxConcurrent','Max concurrency per machine',1,10000,'')}{number('cpuCores','Schedulable CPU',0.001,100000,'cores',0.5)}
        {number('memoryMiB','Schedulable memory',1,Number.MAX_SAFE_INTEGER/MiB,'MiB',256)}{number('scratchMiB','Task temp space quota',1,Number.MAX_SAFE_INTEGER/MiB,'MiB',1024)}
        {number('minimumFreeMiB','Minimum free disk',0,Number.MAX_SAFE_INTEGER/MiB,'MiB',1024)}{number('queueLimit','Queue limit',0,100000,'')}
        {number('executionTimeoutSeconds','Execution timeout',1,86400,'s')}</Row>
      {ruleList('engineRules','Concurrency per engine')}{ruleList('taskRules','Concurrency per task')}
      <Form.List name="slots">{(fields,{add,remove})=><Card size="small" title="Resource spec per execution slot" extra={<Button icon={<PlusOutlined/>} onClick={()=>add({engine:form.getFieldValue('engines')?.[0],taskKind:'build',cpuCores:1,memoryMiB:1024,scratchMiB:1024,timeoutSeconds:600})}>Add spec</Button>}>
        <Typography.Paragraph type="secondary">One task takes one slot and reserves the CPU, memory and temp space configured here. Engines and tasks can have different specs; the machine is not split evenly.</Typography.Paragraph>
        {fields.map(field=><Card size="small" key={field.key} style={{marginBottom:12}} title={`Slot spec ${field.name+1}`} extra={<Button aria-label={`Delete slot spec${field.name+1}`} icon={<DeleteOutlined/>} onClick={()=>remove(field.name)}/>}>
          <Row gutter={12}><Col xs={24} md={12}><Form.Item name={[field.name,'engine']} label="Engine" rules={required}><Select options={(probe?.engines||[]).map(value=>({value,label:engineOptions.find(item=>item.value===value)?.label||value}))}/></Form.Item></Col>
          <Col xs={24} md={12}><Form.Item name={[field.name,'taskKind']} label="Task type" rules={required}><Select options={(probe?.taskKinds||[]).map(value=>({value,label:({build:'Model build',preview:'Scene preview',resource:'Asset parsing'} as Record<string,string>)[value]||value}))}/></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name={[field.name,'cpuCores']} label="CPU per slot" rules={required}><InputNumber min={0.001} step={0.5} addonAfter="cores" style={{width:'100%'}}/></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name={[field.name,'memoryMiB']} label="Memory per slot" rules={required}><InputNumber min={1} step={256} addonAfter="MiB" style={{width:'100%'}}/></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name={[field.name,'scratchMiB']} label="Temp space per slot" rules={required}><InputNumber min={1} step={256} addonAfter="MiB" style={{width:'100%'}}/></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name={[field.name,'timeoutSeconds']} label="Timeout per task" rules={required}><InputNumber min={1} max={86400} addonAfter="s" style={{width:'100%'}}/></Form.Item></Col></Row>
          <Form.Item noStyle shouldUpdate>{()=>{const slot=form.getFieldValue(['slots',field.name]) as SlotValues|undefined;
            const values=slot?[form.getFieldValue('maxConcurrent'),(form.getFieldValue('engineRules')||[]).find((r:Rule)=>r.code===slot.engine)?.maximum??form.getFieldValue('maxConcurrent'),(form.getFieldValue('taskRules')||[]).find((r:Rule)=>r.code===slot.taskKind)?.maximum??form.getFieldValue('maxConcurrent'),Math.floor(form.getFieldValue('cpuCores')/slot.cpuCores),Math.floor(form.getFieldValue('memoryMiB')/slot.memoryMiB),Math.floor(form.getFieldValue('scratchMiB')/slot.scratchMiB)]:[];
            return <Typography.Text type="secondary">At the current quota, when idle this task type fits at most  {values.length&&values.every(v=>Number.isFinite(v)&&v>=0)?Math.min(...values):'—'}  slots; actual acceptance also subtracts live usage.</Typography.Text>;
          }}</Form.Item>
        </Card>)}
      </Card>}</Form.List>
      </div>
      {stage===2&&probe&&<Space direction="vertical" style={{width:'100%'}}>
        <Descriptions bordered column={1} items={[
          {key:'name',label:'Node name',children:form.getFieldValue('name')},{key:'endpoint',label:'Service URL',children:form.getFieldValue('endpoint')},
          {key:'worker',label:'Verified service identity',children:probe.workerId},{key:'concurrency',label:'Max concurrency',children:form.getFieldValue('maxConcurrent')},
          {key:'memory',label:'Memory quota',children:`${form.getFieldValue('memoryMiB')} MiB`},
          {key:'checked',label:'Last check',children:new Date(probe.checkedAt).toLocaleString()},
        ]}/>
        <Alert type="info" showIcon message={probe.resourceLimitsVerified?'Connection and resource check passed; configuration will be saved as a draft.':'Node online; system-level resource isolation is not yet verified, so saving does not enable task acceptance automatically.'}/>
      </Space>}
      {stage>0&&<Button style={{marginTop:12}} onClick={()=>setStage(stage-1)}>Previous</Button>}
    </Form>
  </Modal>
  <Drawer title="Compute node details" open={!!detail} onClose={()=>setDetail(null)} width={520}>{detail&&<>
    <Descriptions column={1} bordered items={[
      {key:'name',label:'Name',children:detail.configuration.name},{key:'key',label:'Node ID',children:detail.nodeKey},
      {key:'endpoint',label:'Service URL',children:detail.configuration.endpoint},{key:'pool',label:'Resource pool',children:detail.configuration.poolCode},
      {key:'active',label:'Effective configuration',children:detail.activeRevision?`v${detail.activeRevision}`:'Not verified/enabled yet'},
      {key:'draft',label:'Draft version',children:`v${detail.revision}`},{key:'limit',label:'Total concurrency limit',children:detail.configuration.limits.maxConcurrent},
      {key:'engines',label:'Engine limits',children:Object.entries(detail.configuration.limits.engineConcurrent).map(([key,value])=>`${key}: ${value}`).join('; ')||'Uses total concurrency'},
      {key:'worker',label:'Compute service identity',children:detail.workerId||'Not tested yet'},
      {key:'runtime',label:'Actual resources and environment',children:detail.verification?`${detail.verification.resources.cpuMillis/1000} cores usable limit / ${Math.floor(detail.verification.resources.memoryBytes/MiB)} MiB memory / ${Math.floor(detail.verification.resources.scratchFreeBytes/MiB)} MiB free disk`:'Waiting for node verification and report'},
      {key:'credential',label:'Authentication info',children:detail.credentialConfigured?'Saved encrypted, not shown':'Not saved yet'},
      {key:'checked',label:'Latest connection check',children:detail.verification?new Date(detail.verification.checkedAt).toLocaleString():'Not tested yet'},
      {key:'slots',label:'Slot specs',children:(detail.configuration.slots||[]).map(slot=><p key={slot.engine+':'+slot.taskKind}>{slot.engine} / {slot.taskKind}: {slot.resources.cpuMillis/1000}  cores, {slot.resources.memoryBytes/MiB}  MiB memory, {slot.resources.scratchBytes/MiB}  MiB temp space</p>)},
    ]}/><Alert style={{marginTop:16}} type="info" message="Quotas on this page do not represent the machine’s physical configuration or enforced OS isolation limits."/>
  </>}</Drawer>
  </div>;
}
