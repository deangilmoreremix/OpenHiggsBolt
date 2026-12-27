'use client';

// Ported from aid-studio (https://github.com/shijue-aid/aid-studio), components/steps/StoryboardScript.tsx (toolbar, batch actions menu, empty state).
// MIT License, Copyright (c) 2026 光子讯息(杭州)科技有限公司. See THIRD_PARTY_NOTICES.md.
// Changes: antd replaced by plain elements, English, wired to the Micro Drama gateway. Paid actions show
// the cost first and run only after Confirm. Their controls the gateway cannot serve are left out.

import React, { useEffect, useState } from 'react';
import { Button, Empty, Field, PaidButton } from './parts.jsx';
import { SECTION_LABEL } from './options.js';
import ListView from './storyboard/ListView.jsx';
import CardView from './storyboard/CardView.jsx';
import { newShot, number2 } from './storyboard/shared.js';
import './storyboard.css';

/** Full-screen box for the shot editor and image previews. */
function Overlay({ label, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[200] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-2xl max-h-full overflow-y-auto rounded-xl border border-white/10 bg-[#0a0a0a] p-4 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
        {children}
        <Button help="Closes this box. Text is saved when you leave a field." onClick={onClose}>Done</Button>
      </div>
    </div>
  );
}

function Editor({ studio, shot }) {
  const { project, running, saveItem } = studio;
  const set = (key) => (value) => saveItem('shots', shot.id, { [key]: value });
  const toggle = (id) => saveItem('shots', shot.id, { asset_ids: shot.asset_ids.includes(id) ? shot.asset_ids.filter((x) => x !== id) : [...shot.asset_ids, id] });
  return (
    <>
      <Field label="What we see" rows={3} value={shot.visual} disabled={running} onSave={set('visual')} />
      <Field label="Motion" rows={2} value={shot.motion} disabled={running} onSave={set('motion')} />
      <Field label="Sound" value={shot.audio} disabled={running} onSave={set('audio')} />
      {project.assets.length > 0 && (
        <fieldset className="flex flex-wrap gap-x-3 gap-y-1" disabled={running}>
          <legend className={SECTION_LABEL}>In this shot</legend>
          {project.assets.map((a) => (
            <label key={a.id} className="text-xs text-white/70 flex items-center gap-1">
              <input type="checkbox" checked={shot.asset_ids.includes(a.id)} onChange={() => toggle(a.id)} />{a.name}
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}

export default function StoryboardStep({ studio, goStep }) {
  const { project, running, save, saveItem } = studio;
  const { scenes, shots, assets } = project;
  const [mode, setMode] = useState('list');
  const [ops, setOps] = useState(false);
  const [editing, setEditing] = useState(null);
  const [images, setImages] = useState(null);
  const edited = shots.find((s) => s.id === editing);
  const done = shots.filter((s) => s.frame_url).length;
  const planned = new Set(shots.map((s) => s.scene_id));

  const insert = (index, shot) => save((p) => ({ shots: [...p.shots.slice(0, index), newShot(shot), ...p.shots.slice(index)] }));
  const add = () => insert(shots.length, { scene_id: shots.at(-1)?.scene_id || scenes.at(-1).id });
  // A shot dragged into another scene joins it: the server keeps shots grouped by scene.
  const reorder = (from, to) => save((p) => {
    const list = [...p.shots];
    const a = list.findIndex((s) => s.id === from);
    const b = list.findIndex((s) => s.id === to);
    if (a < 0 || b < 0) return { shots: list };
    const [moved] = list.splice(a, 1);
    list.splice(b, 0, { ...moved, scene_id: p.shots[b].scene_id });
    return { shots: list };
  });

  const view = {
    studio,
    assetsOf: (shot) => assets.filter((a) => shot.asset_ids.includes(a.id)),
    sceneName: (shot) => {
      const i = scenes.findIndex((s) => s.id === shot.scene_id);
      return i < 0 ? '' : `${i + 1}. ${scenes[i].title}`;
    },
    onEdit: (shot) => setEditing(shot.id),
    onCopy: (index) => insert(index + 1, shots[index]),
    onRemove: (shot) => saveItem('shots', shot.id, null),
    onPreview: setImages,
    onGoVideo: () => goStep('Video'),
  };

  return (
    <div className="md-storyboard storyboard-step">
      <div className="storyboard-toolbar">
        <div className="storyboard-toolbar-left">
          <div className="storyboard-view-toggle" role="group" aria-label="View">
            {[['list', '☰ List'], ['card', '▦ Cards']].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} data-help-text={`Show shots as ${id === 'list' ? 'a list' : 'cards'}.`} onClick={() => setMode(id)}>{label}</button>
            ))}
          </div>
          <div className="storyboard-progress">Storyboard progress: {done}/{shots.length}</div>
        </div>
        <div className="storyboard-toolbar-right">
          {scenes.length > 0 && (
            <button type="button" className="storyboard-action-btn" data-help-text="Adds a blank shot at the end." disabled={running} onClick={add}>+ Add shot</button>
          )}
          {scenes.length > 0 && (
            <div className="md-ops">
              <button type="button" className="storyboard-action-btn storyboard-toolbar-cyan-btn" aria-expanded={ops} data-help-text="Plan shots or make frames for several shots. Each shows its cost first." onClick={() => setOps(!ops)}>
                Batch actions <span className={`storyboard-toolbar-ops-btn__arrow${ops ? ' storyboard-toolbar-ops-btn__arrow--open' : ''}`} aria-hidden="true">▼</span>
              </button>
              {/* Kept mounted so a quote survives closing the menu. */}
              <div className="storyboard-ops-panel" hidden={!ops}>
                <div className="storyboard-ops-panel__list">
                  <span className="md-paid"><PaidButton studio={studio} action="storyboard" label="Plan shots for scenes without any" /></span>
                  {shots.length > 0 && <span className="md-paid"><PaidButton studio={studio} action="frames" label="Make all missing frames" /></span>}
                  {scenes.map((scene, i) => (
                    <span key={scene.id} className="md-paid"><PaidButton studio={studio} action="storyboard" ids={[scene.id]} label={`${planned.has(scene.id) ? 'Redo' : 'Plan'} shots: scene ${i + 1}`} /></span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {!scenes.length && <Empty>No scenes yet. Write the script first.</Empty>}
      {scenes.length > 0 && !shots.length ? (
        <div className="storyboard-empty-content" style={{ minHeight: 240 }}>
          <div className="storyboard-empty-inner">
            <p className="storyboard-empty-title">No shots yet</p>
            <span className="md-paid"><PaidButton studio={studio} action="storyboard" label="Plan shots" /></span>
          </div>
        </div>
      ) : shots.length > 0 && (mode === 'card'
        ? <CardView view={view} />
        : <ListView view={view} onReorder={reorder} onInsert={(i) => insert(i, { scene_id: shots[i].scene_id })} onAdd={add} />)}

      {edited && (
        <Overlay label="Edit shot script" onClose={() => setEditing(null)}>
          <h2 className="text-sm font-bold text-white">Shot {number2(shots.indexOf(edited))} script</h2>
          <Editor studio={studio} shot={edited} />
        </Overlay>
      )}
      {images && (
        <Overlay label="Preview" onClose={() => setImages(null)}>
          {images.map((img) => <img key={img.image_url} src={img.image_url} alt={img.name} className="w-full object-contain rounded-lg" />)}
        </Overlay>
      )}
    </div>
  );
}
