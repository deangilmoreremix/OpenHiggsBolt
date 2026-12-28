"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import type {PrevizProject} from '@/types/previz';
import {mainAssistantTransport} from '@/utils/business/assistant';
import {createPrevizWorkspaceApi} from '@/utils/previz/remoteWorkspace';
import {synchronizeProject,PrevizSourceHeadChangedError} from '@/utils/previz/synchronizeProject';
import {previzErrorMessage as assistantErrorMessage} from '@/utils/previz/errorMessage';
import {previzCloudContent as content,samePrevizCloudContent as same,type PrevizCloudContent as Content} from '@/utils/previz/cloudSaveContent';

export function usePrevizCloudSave(project:PrevizProject,getProject:()=>PrevizProject,flushLocal:()=>Promise<void>,onSaved:(patch:Partial<PrevizProject>)=>void,autoSave:boolean) {
 const handlers=useRef({getProject,flushLocal,onSaved});handlers.current={getProject,flushLocal,onSaved};
 const saved=useRef(content(project)),flight=useRef<Promise<void>|null>(null),alive=useRef(true);
 const blockedSource=useRef<{projectId:string;version:string|null}|null>(null);
 const remoteUpdate=useRef(false);
 const reportedFailures=useRef(new WeakSet<object>());
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[epoch,setEpoch]=useState(0),[verified,setVerified]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  let current=true;const snapshot=handlers.current.getProject();
  if(!snapshot.remoteWorkspaceId)return;
  if(!autoSave){setVerified(true);return;}
  const scope=mainAssistantTransport.identityKey();
  void createPrevizWorkspaceApi().documentCurrent(snapshot.remoteWorkspaceId).then(head=>{
   if(!current||scope!==mainAssistantTransport.identityKey()||snapshot.remoteDocumentVersion!==handlers.current.getProject().remoteDocumentVersion)return;
   if(head.documentVersion!==(snapshot.remoteDocumentVersion??null))setError('The server has a newer version; export a local backup, then reopen from the project list to check. Local copy kept');
   setVerified(true);
  }).catch(e=>{if(current)setError(assistantErrorMessage(e));});
  return()=>{current=false;};
 },[autoSave,project.remoteWorkspaceId]);
 const flush=useCallback(async(recheck=false)=>{
  if(remoteUpdate.current)throw new Error('Syncing server object edits; save after it completes. Local draft kept');
  if(flight.current)return flight.current;
  const scope=mainAssistantTransport.identityKey();
  const guard=()=>{if(!alive.current||scope!==mainAssistantTransport.identityKey())throw new Error('Account or page changed; the working copy was not overwritten');};
  const work=async()=>{
   await handlers.current.flushLocal();guard();const snapshot=handlers.current.getProject();
   if(!snapshot.remoteWorkspaceId)return;
   if(same(saved.current,content(snapshot))&&snapshot.remoteDocumentVersion){
    if(!recheck)return;
    setBusy(true);
    const head=await createPrevizWorkspaceApi().documentCurrent(snapshot.remoteWorkspaceId);guard();
    if(snapshot.remoteSourceVersion!==undefined&&head.currentSourceVersion!==snapshot.remoteSourceVersion)throw new PrevizSourceHeadChangedError(snapshot.remoteWorkspaceId,snapshot.remoteSourceVersion);
    if(head.documentVersion===snapshot.remoteDocumentVersion){setVerified(true);setError("");return;}
   }
   if(snapshot.remoteRole==='VIEWER')throw new Error('This project is read-only and cannot be saved to the server');
   if(!snapshot.title.trim())throw new Error('Enter a project name before saving');
   setBusy(true);
   const patch=await synchronizeProject(snapshot,guard);guard();
   if(patch.versions && !same(content(snapshot),content(handlers.current.getProject()))) {
    throw new Error('Scene changed while checking revisions; save again. Local draft kept');
   }
   saved.current=content({...snapshot,...patch});setVerified(true);handlers.current.onSaved(patch);await handlers.current.flushLocal();setError("");
  };
  const promise=work().catch(e=>{
   if(alive.current){
    const current=handlers.current.getProject();
    blockedSource.current=e instanceof PrevizSourceHeadChangedError?{projectId:e.projectId,version:e.attemptedSourceVersion}:null;
    // A later adopted source may already be present. Its next save must recheck both authoritative heads.
    const moved=blockedSource.current&&current.remoteWorkspaceId===blockedSource.current.projectId
      &&current.remoteSourceVersion!==blockedSource.current.version;
    if(moved){blockedSource.current=null;setError('');}
    else {
     if(e && typeof e==='object')reportedFailures.current.add(e);
     setError(assistantErrorMessage(e));
    }
   }
   throw e;
  }).finally(()=>{flight.current=null;if(alive.current){setBusy(false);setEpoch(v=>v+1);}});
  flight.current=promise;return promise;
 },[]);
 const drain=useCallback(async(recheck=false)=>{
  await flush(recheck);
  while(alive.current&&handlers.current.getProject().remoteWorkspaceId&&!same(saved.current,content(handlers.current.getProject())))await flush();
 },[flush]);
 const changed=!same(saved.current,content(project));
 useEffect(()=>{
  const blocked=blockedSource.current;
  if(blocked&&project.remoteWorkspaceId===blocked.projectId&&project.remoteSourceVersion!==blocked.version){
   blockedSource.current=null;setError('');setEpoch(value=>value+1);
  }
 },[project.remoteWorkspaceId,project.remoteSourceVersion]);
 useEffect(()=>{
  if(!autoSave||remoteUpdate.current||!changed||error||busy||!project.remoteWorkspaceId||project.remoteRole==='VIEWER')return;
  const timer=setTimeout(()=>void flush().catch(()=>{}),1500);return()=>clearTimeout(timer);
 },[autoSave,changed,error,busy,project,epoch,flush]);
 useEffect(()=>{
  const warn=(event:BeforeUnloadEvent)=>{if(project.remoteWorkspaceId&&(autoSave&&changed||flight.current)){event.preventDefault();event.returnValue='';}};
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[autoSave,project.remoteWorkspaceId,changed]);
 return {flush:drain,retry:()=>drain(true),hasReportedFailure:(cause:unknown)=>Boolean(cause && typeof cause==='object' && reportedFailures.current.has(cause)),duringRemoteUpdate:async(work:()=>Promise<void>)=>{if(remoteUpdate.current)throw new Error('Syncing another project edit');remoteUpdate.current=true;try{await flight.current?.catch(()=>{});await work();}finally{remoteUpdate.current=false;setEpoch(v=>v+1);}},adoptServerSnapshot:(baseline?:Content)=>{saved.current=baseline??content(handlers.current.getProject());blockedSource.current=null;setError('');setVerified(true);setEpoch(v=>v+1);},error,busy,changed,status:!project.remoteWorkspaceId?'Local working copy only':project.remoteRole==='VIEWER'?'Read-only project':error?'Server save failed · local draft kept':busy?'Saving to server':!verified?'Checking server version':changed?'Waiting to sync to server':'Saved to server'};
}
