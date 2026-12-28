"use client";
import { digestSha256Hex } from "@/utils/sha256";
import {useEffect,useMemo,useState} from "react";
import {Modal} from "antd";
import {createPrevizWorkspaceApi} from "@/utils/previz/remoteWorkspace";
import {assistantErrorMessage} from "@/utils/assistant/assistantRequestCoordinator";

export function PrevizPreviewResult({projectId,stepId}:{projectId:string;stepId:string}) {
  const api=useMemo(createPrevizWorkspaceApi,[projectId]);
  const [open,setOpen]=useState(false),[image,setImage]=useState(""),[error,setError]=useState("");
  const [description,setDescription]=useState("");
  const [zoom,setZoom]=useState(false);
  useEffect(()=>{
    if(!open)return;
    let active=true,url="";setError("");
    void (async()=>{
      const result=await api.previewResult(projectId,stepId);
      if(result.projectId!==projectId)throw new Error("Preview project mismatch");
      const media=await api.referenceImage(projectId,result.imageId);
      const maxPreviewBytes=16*1024*1024;
      if(media.contentBase64.length>Math.ceil(maxPreviewBytes/3)*4||!['image/png','image/jpeg'].includes(media.mimeType))throw new Error("Invalid preview image format");
      const bytes=Uint8Array.from(atob(media.contentBase64),char=>char.charCodeAt(0));
      if(bytes.length>maxPreviewBytes)throw new Error("Preview image exceeds size limit");
      const digest = await digestSha256Hex(bytes);
      if(digest!==result.sha256||digest!==media.sha256)throw new Error("Preview image verification failed");
      if(!active)return;
      url=URL.createObjectURL(new Blob([bytes],{type:media.mimeType}));setImage(url);
      setDescription(`${result.width}×${result.height} · ${result.actualTime.toFixed(2)} sec${result.cameraId?` · ${result.cameraId}`:''}${result.addedPreviewLight?' · preview fill light':''}`);
    })().catch(failure=>{if(active)setError(assistantErrorMessage(failure));});
    return()=>{active=false;if(url)URL.revokeObjectURL(url);setImage("");};
  },[api,projectId,stepId,open]);
  return <details open={open} onToggle={event=>{setOpen(event.currentTarget.open);if(!event.currentTarget.open)setZoom(false);}}>
    <summary>Scene single-frame preview</summary>
    {image?<><button type="button" aria-label="Enlarge scene preview" onClick={()=>setZoom(true)} style={{display:"block",padding:0,border:0,background:"transparent",cursor:"zoom-in",maxWidth:"100%"}}>
      <img src={image} alt="Real single-frame preview of the built scene" style={{display:"block",maxWidth:"100%",width:320,height:"auto"}}/>
    </button><p>{description}</p>
      <Modal title="Scene single-frame preview" open={zoom} onCancel={()=>setZoom(false)} footer={null} width="min(960px, 94vw)" rootClassName="pv-modal">
        <img src={image} alt="Full scene preview image" style={{display:"block",margin:"auto",maxWidth:"100%",maxHeight:"75vh",width:"auto",height:"auto"}}/>
        <p>{description}</p>
      </Modal>
    </>:!error?<p role="status">Loading preview…</p>:null}
    {error?<p role="alert">{error}</p>:null}
    <p>This image is from the fixed edit version at build time; later changes show in the viewport. One frame does not approve the whole animation.</p>
  </details>;
}
