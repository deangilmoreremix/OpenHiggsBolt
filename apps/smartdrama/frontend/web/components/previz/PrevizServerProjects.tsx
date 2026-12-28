"use client";
import { createRandomUuid } from '@/utils/clientId'
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Modal} from 'antd';
import {ArrowUpOutlined, DeleteOutlined, FolderOpenOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, UploadOutlined} from '@ant-design/icons';
import {BoxMark, Choice, Tool} from './PrevizControls';
import {PrevizProjectDialog} from './PrevizProjectDialog';
import {createPrevizWorkspaceApi} from '@/utils/previz/remoteWorkspace';
import {readServerProject} from '@/utils/previz/createServerProject';
import {assistantErrorMessage} from '@/utils/assistant/assistantRequestCoordinator';
import {usePrevizAssistantIdentity} from './usePrevizAssistantIdentity';
import type {PrevizProject} from '@/types/previz';
import {InfiniteScrollLoadFooter} from '@/components/common/InfiniteScrollLoadFooter';
import {waitInfiniteScrollAppendDelay} from '@/utils/infiniteScrollDelay';

type Api=ReturnType<typeof createPrevizWorkspaceApi>;
export function PrevizServerProjects({onOpen,embedded=false,workingCopies=[],onCreate,onImport,creating=false}:{onOpen:(project:PrevizProject)=>Promise<void>;embedded?:boolean;workingCopies?:PrevizProject[];onCreate?:()=>void;onImport?:()=>void;creating?:boolean}) {
 const identity=usePrevizAssistantIdentity(),api=useMemo(()=>createPrevizWorkspaceApi(),[identity.identity]);
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [trash,setTrash]=useState(false),[modal,modalContext]=Modal.useModal();
 const [search,setSearch]=useState(''),[sort,setSort]=useState('recent');
 const [loadingMore,setLoadingMore]=useState(false),[appendFrom,setAppendFrom]=useState<number|null>(null);
 const sentinel=useRef<HTMLDivElement>(null),pageGeneration=useRef(0),appendFlight=useRef<symbol|null>(null);
 const pendingLifecycle=useRef(new Map<string,string>());
 const [items,setItems]=useState<Awaited<ReturnType<Api['projectPage']>>['items']>([]),[cursor,setCursor]=useState<string>();
 const lock=useRef<{identity:string;token:symbol}|null>(null),alive=useRef(true),account=useRef(identity.identity);account.current=identity.identity;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const action=useCallback(async(work:(guard:()=>void)=>Promise<void>)=>{
  if(lock.current?.identity===identity.identity)return;const scope=identity.identity,token=Symbol();lock.current={identity:scope,token};setBusy(true);setError('');
  const guard=()=>{if(!alive.current||account.current!==scope)throw new Error('Account or page changed');};
  try{await work(guard);}catch(e){if(alive.current&&account.current===scope)setError(assistantErrorMessage(e));}
  finally{if(lock.current?.token===token){lock.current=null;if(alive.current&&account.current===scope)setBusy(false);}}
 },[identity.identity]);
 const list=useCallback(()=>action(async guard=>{
  ++pageGeneration.current;setAppendFrom(null);
  const page=await (trash?api.projectTrashPage():api.projectPage());guard();
  setItems(page.items);setCursor(page.nextCursor);setMessage('');
 }),[action,api,trash]);
 const append=useCallback(async()=>{
  if(!cursor||appendFlight.current||lock.current||error)return;
  const token=Symbol(),scope=identity.identity,generation=pageGeneration.current,started=Date.now();
  appendFlight.current=token;setLoadingMore(true);
  const valid=()=>alive.current&&account.current===scope&&pageGeneration.current===generation;
  try{
   const before=cursor;
   const page=await (trash?api.projectTrashPage(before):api.projectPage(before));
   await waitInfiniteScrollAppendDelay(started);
   if(!valid())return;
   if(page.nextCursor===before)throw new Error('Project paging state did not update; refresh the list and retry');
   setAppendFrom(items.length);setItems(old=>[...new Map([...old,...page.items].map(item=>[item.id,item])).values()]);
   setCursor(page.nextCursor);
  }catch(cause){if(valid())setError(assistantErrorMessage(cause));}
  finally{if(appendFlight.current===token){appendFlight.current=null;if(alive.current)setLoadingMore(false);}}
 },[api,cursor,error,identity.identity,items.length,trash]);
 useEffect(()=>{++pageGeneration.current;appendFlight.current=null;setItems([]);setCursor(undefined);setError('');setBusy(false);setLoadingMore(false);pendingLifecycle.current.clear();},[identity.identity]);
 useEffect(()=>{if((embedded||open)&&identity.actorId)void list();},[embedded,open,identity.actorId,list]);
 useEffect(()=>{
  const target=sentinel.current;if(!target||!cursor||busy||loadingMore||error||!identity.actorId||(!embedded&&!open))return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))void append();},{rootMargin:'120px 0px'});
  observer.observe(target);return()=>observer.disconnect();
 },[append,busy,cursor,embedded,error,identity.actorId,loadingMore,open]);
 const load=(id:string)=>action(async guard=>{
  const project=await readServerProject(id,guard);guard();
  await onOpen(project);guard();setOpen(false);
 });
 const change=(item:(typeof items)[number],operation:'DELETE'|'RESTORE')=>action(async guard=>{
  ++pageGeneration.current;
  const key=[item.id,operation,item.revision].join(':');let request=pendingLifecycle.current.get(key);
  if(!request){request=createRandomUuid();pendingLifecycle.current.set(key,request);}
  const result=await api.projectLifecycle(item.id,operation,String(item.revision),request);guard();pendingLifecycle.current.delete(key);
  const page=await (trash?api.projectTrashPage():api.projectPage());guard();setItems(page.items);setCursor(page.nextCursor);
  setMessage(result.deleted?'Project moved to trash; saved files are kept and can be restored.':'Project restored with its scene, source and member settings.');
 });
 const remove=(item:(typeof items)[number])=>modal.confirm({title:`Move "${item.title}" to trash?`,content:'Members lose access; saved files are kept and can be restored. Not possible while tasks are running or pending verification.',okText:'Move to trash',cancelText:'Cancel',onOk:()=>change(item,'DELETE')});
 const visible=items.filter(item=>item.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 if(sort==='name')visible.sort((a,b)=>a.title.localeCompare(b.title,'en-US'));
 const copies=new Map(workingCopies.slice().sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt)).map(project=>[project.remoteWorkspaceId,project]));
 const appendedIds=new Set(appendFrom===null?[]:items.slice(appendFrom).map(item=>item.id));
 const content=<>
  {modalContext}
  <header className="pv-project-library__header"><div><h2>{trash?'Project trash':embedded?'Server project':'My 3D previz'}</h2><p>{trash?'Saved files are kept and can be restored anytime':embedded?'Choose a modeling project to migrate':'Keep creating from your last scene'}</p></div>
   <div className="pv-project-library-tools">
   {onImport&&!trash?<button type="button" className="pv-secondary" disabled={busy||creating} onClick={onImport}><UploadOutlined/> Import project</button>:null}
   <button type="button" className="pv-secondary" disabled={busy||loadingMore||!identity.actorId} onClick={()=>{++pageGeneration.current;setTrash(value=>!value);setItems([]);setSearch('');setCursor(undefined);setMessage('');}}>{trash?'Back to my projects':'Trash'}</button>
   <Tool label="Refresh projects" disabled={busy||!identity.actorId} onClick={()=>void list()} icon={<ReloadOutlined spin={busy}/>}/>
   </div>
  </header>
  {items.length?<div className="pv-project-filter"><label className="pv-project-search"><SearchOutlined/><input aria-label="Search loaded projects" placeholder="Search projects" value={search} onChange={event=>setSearch(event.target.value)}/></label><Choice label="Sort projects" value={sort} onChange={setSort} items={[{key:'recent',label:'Recently updated'},{key:'name',label:'By name'}]}/></div>:null}
  {!identity.actorId?<div className="pv-empty"><FolderOpenOutlined/><h3>{identity.connected?'Verifying account…':'Sign in to keep creating'}</h3><p>{identity.error||'Projects load after account verification.'}</p>{identity.connected&&identity.error?<button className="pv-secondary" onClick={identity.retry}>Retry verification</button>:null}</div>:null}
  {error?<p className="pv-inline-error" role="alert">{error}</p>:null}
  {message?<p role="status">{message}</p>:null}
  {identity.actorId&&!items.length&&!error?<div className="pv-library-notice" role="status">{busy?'Loading projects…':trash?'Trash is empty':'No projects yet. Describe a scene, or start from empty space.'}</div>:null}
  {search&&!visible.length?<p className="pv-library-notice" role="status">No matches in loaded projects{cursor?'; you can load more projects.':'。'}</p>:null}
  <div className="pv-project-grid">
   {!trash&&onCreate?<button type="button" className="pv-create-project" disabled={busy||creating||!identity.actorId} onClick={onCreate}><span className="pv-create-project__art"><PlusOutlined/></span><strong>New 3D previz</strong><span>Start from an empty scene <ArrowUpOutlined/></span></button>:null}
   {visible.map(item=>{const copy=copies.get(item.id),thumbnail=copy?.remoteDocumentVersion===item.documentVersion?copy?.thumbnail:undefined;return <article className={`pv-server-project-card-wrap${appendedIds.has(item.id)?' is-appended':''}`} key={item.id}>
    <button className="pv-server-project-card" type="button" aria-label={`Open project ${item.title}`} disabled={busy||trash} onClick={()=>void load(item.id)}>
     <span className="pv-project-cover">{thumbnail?<img src={thumbnail} alt="" loading="lazy"/>:<span className="pv-project-cover__empty"><BoxMark/><span>{item.documentVersion?'Scene previz':'Empty scene'}</span></span>}<span className="pv-project-open"><ArrowUpOutlined/></span></span>
     <span className="pv-project-card-copy"><strong>{item.title}</strong><span>{trash?'Restorable':item.documentVersion?'Saved scene':'Empty project'}<span>{item.role==='OWNER'?'My projects':item.role==='EDITOR'?'Can edit':'Read-only'}</span></span></span>
    </button>
    {item.role==='OWNER'?<div className="pv-server-project-actions"><Tool label={`${trash?'Restore project':'Move to trash'} ${item.title}`} disabled={busy} onClick={()=>trash?void change(item,'RESTORE'):remove(item)} icon={trash?<ReloadOutlined/>:<DeleteOutlined/>}/></div>:null}
   </article>})}
  </div>
  <div ref={sentinel} className="pv-project-load-sentinel" aria-hidden="true" />
  <InfiniteScrollLoadFooter loading={loadingMore} hasMore={Boolean(cursor)} hasItems={items.length>0} endText="All projects loaded"/>
 </>;
 const library=<section className="pv-project-library" aria-label="Server projects">{content}</section>;
 if(embedded)return library;
 return <><button type="button" className="pv-secondary" onClick={()=>{setOpen(true);}}>Server projects</button>
  <PrevizProjectDialog title="Server projects" open={open} onCancel={()=>{if(!busy)setOpen(false);}} closable={!busy} mask={{closable:!busy}} keyboard={!busy}>{library}</PrevizProjectDialog></>;
}
