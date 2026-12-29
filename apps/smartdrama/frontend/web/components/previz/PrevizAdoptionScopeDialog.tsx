"use client";

import { useMemo, useState } from "react";
import { Button, Modal } from "antd";
import type { GlbObject } from "@/utils/previz/glbObjects";
import type { PrevizScene } from "@/types/previz";
import type { PrevizBuildOperation } from "@/utils/previz/buildAdoption";

export function PrevizAdoptionScopeDialog({objects,scene,editorVersion,targetNodeId,onChoose}: {
  objects:GlbObject[];scene:PrevizScene;editorVersion:string;targetNodeId?:string;
  onChoose:(operation:PrevizBuildOperation|null)=>void;
}){
  const [query,setQuery]=useState(""),[selected,setSelected]=useState<string[]>([]);
  const [limit,setLimit]=useState(150);
  const parentIds=useMemo(()=>new Set(objects.map(o=>o.parentId)),[objects]);
  const matches=objects.filter(o=>!o.bone&&(o.mesh||parentIds.has(o.id))&&(query?`${o.name} ${o.id}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()):o.depth<2));
  const choices=matches.slice(0,limit);
  const target=scene.nodes.find(n=>n.id===targetNodeId&&n.kind==="GLB"&&!n.locked);
  const choose=(kind:PrevizBuildOperation["kind"])=>onChoose({version:1,kind,editorVersion,sceneDigest:"manual-selection",
    targetNodeIds:kind==="MODIFY"&&target?[target.id]:kind==="REBUILD_SCENE"?scene.nodes.filter(n=>!n.parentId&&!["CAMERA","LIGHT"].includes(n.kind)).map(n=>n.id):[],
    outputObjectIds:kind==="MODIFY"?[]:selected,baseNodes:scene.nodes});
  return <Modal title="Choose how to adopt the result" open centered rootClassName="pv-modal" footer={null} onCancel={()=>onChoose(null)}>
    <p>This older build did not record add-or-replace scope. Choose groups or objects to add; the original scene is kept, and groups already include their parts.</p>
    <input aria-label="Search generated objects" placeholder="Search people, houses or parts…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(150);}}/>
    <div className="pv-adoption-objects">{choices.map(object=><label key={object.id} style={{paddingLeft:12+Math.min(object.depth,8)*12}}>
      <input type="checkbox" checked={selected.includes(object.id)} onChange={event=>setSelected(current=>event.target.checked?[...current,object.id]:current.filter(id=>id!==object.id))}/><span>{object.name}</span>
    </label>)}</div>
    {matches.length>limit?<Button onClick={()=>setLimit(value=>value+150)}>Show more objects ({choices.length}/{matches.length}）</Button>:null}
    <p className="pv-muted">Selected  {selected.length}  objects. Selected groups move as a whole and can be expanded to edit parts.</p>
    <div className="pv-adoption-actions">
      <Button type="primary" disabled={!selected.length} onClick={()=>choose("ADD")}>Add selected objects</Button>
      {target?<Button onClick={()=>choose("MODIFY")}>Keep editing "{target.name}", keep edits</Button>:null}
      <Button danger disabled={!selected.length||scene.nodes.some(n=>n.locked&&!["CAMERA","LIGHT"].includes(n.kind))} onClick={()=>choose("REBUILD_SCENE")}>Rebuild scene from selection</Button>
      <Button onClick={()=>onChoose(null)}>Don't adopt</Button>
    </div>
  </Modal>;
}
