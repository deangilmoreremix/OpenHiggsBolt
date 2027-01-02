"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AssistantArtifact } from "@/types/assistant-api";
import { createPrevizWorkspaceApi, type PrevizBuildArtifact } from "@/utils/previz/remoteWorkspace";
import { assistantErrorMessage } from "@/utils/assistant/assistantRequestCoordinator";
import { PrevizBuildFiles } from "./PrevizBuildFiles";
import { previzBuildArtifactBytes } from "@/utils/previz/buildArtifactBytes";
import { downloadPreviz } from "@/utils/previz/export";

export function PrevizBuildResult({ projectId, artifact }: { projectId: string; artifact: AssistantArtifact }) {
  const api = useMemo(createPrevizWorkspaceApi, [projectId]);
  const [manifest, setManifest] = useState<Omit<PrevizBuildArtifact, "contentBase64" | "mimeType"> | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [downloading,setDownloading]=useState(false),[downloadError,setDownloadError]=useState("");
  const downloadingRef=useRef(false),identity=useRef(""),downloadGeneration=useRef(0);
  const stepId = artifact.producerStepId;
  const currentIdentity=projectId+":"+stepId;identity.current=currentIdentity;
  useEffect(()=>{identity.current=currentIdentity;++downloadGeneration.current;downloadingRef.current=false;setDownloading(false);setDownloadError("");
    return()=>{identity.current="";++downloadGeneration.current;};},[currentIdentity]);
  const steps = useMemo(() => stepId ? [stepId] : [], [stepId]);
  useEffect(() => {
    let active = true;
    setManifest(null);setError("");
    if (!stepId) { setError("This result lacks build steps and cannot be read"); return; }
    void api.buildManifest(projectId, stepId).then(value => {
      if (value.runtimeStepId !== stepId || value.projectId !== projectId) throw new Error("Scene result does not match the project");
      if (active) { setManifest(value); setError(""); }
    }).catch(failure => { if (active) setError(assistantErrorMessage(failure)); });
    return () => { active = false; };
  }, [api, projectId, stepId, retry]);
  const download=async()=>{
    if(downloadingRef.current||!stepId||!manifest||manifest.runtimeStepId!==stepId)return;
    const expected=currentIdentity,generation=downloadGeneration.current;downloadingRef.current=true;setDownloading(true);setDownloadError("");
    try{
      const value=await api.artifact(projectId,stepId);
      if(value.projectId!==projectId||value.runtimeStepId!==stepId||value.sourceVersionId!==manifest.sourceVersionId
        ||value.artifact.sha256!==manifest.artifact.sha256)throw new Error("Downloaded artifact does not match build record");
      const bytes=await previzBuildArtifactBytes(value);
      if(identity.current===expected&&generation===downloadGeneration.current)downloadPreviz(new Blob([bytes],{type:"model/gltf-binary"}),`scene-${stepId}.glb`);
    }catch(failure){if(identity.current===expected&&generation===downloadGeneration.current)setDownloadError(assistantErrorMessage(failure));}
    finally{if(identity.current===expected&&generation===downloadGeneration.current){downloadingRef.current=false;setDownloading(false);}}
  };
  return <article className="assistant-inline-artifact" aria-label="3D scene build result">
    <header>3D scene build result</header>
    {manifest ? <>
      <p>{manifest.engine === "blender" ? "Blender" : "Three.js"} Scene built and archived.</p>
      <p>View the loaded result in the current project; a successful build does not mean the preview was accepted.</p>
      <div className="pv-reference-images"><button type="button" disabled={downloading} onClick={()=>void download()}>{downloading?"Verifying download…":"Download this GLB"}</button></div>
      {downloadError?<p role="alert">{downloadError}</p>:null}
      {manifest.warnings.length ? <details><summary>Export compatibility notes ({manifest.warnings.length})</summary>
        <ul>{manifest.warnings.map((warning, index) => <li key={index}>{warning.code === "LIGHT_NOT_EXPORTED"
          ? `${warning.type === "AREA" ? "Area light" : warning.type === "HemisphereLight" ? "Hemisphere light" : warning.type} cannot be exported to GLB; it stays in the source${manifest.nativeArtifacts?.length ? " and native project" : ""}.`
          : `Export note: ${warning.code}`}</li>)}</ul></details> : null}
      <PrevizBuildFiles projectId={projectId} stepIds={steps} />
    </> : !error ? <p role="status">Loading scene manifest…</p> : null}
    {error ? <p role="alert">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Reload</button></p> : null}
  </article>;
}
