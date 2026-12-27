'use client';

import React from 'react';
import { Button, Card, Empty, Failure, Field, Grid, Media, PaidButton } from './parts.jsx';
import { SECTION_LABEL } from './options.js';

function Shot({ studio, shot, number }) {
  const { project, running, saveItem } = studio;
  const set = (key) => (value) => saveItem('shots', shot.id, { [key]: value });
  const toggle = (id) => saveItem('shots', shot.id, { asset_ids: shot.asset_ids.includes(id) ? shot.asset_ids.filter((x) => x !== id) : [...shot.asset_ids, id] });
  return (
    <Card title={`Shot ${number}`}>
      <Media url={shot.frame_url} kind="image" label={`Shot ${number} first frame`} />
      <Failure item={shot} />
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
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="frames" ids={[shot.id]} label={shot.frame_url ? 'Redo frame' : 'Make frame'} />
        <Button help="Removes this shot from the project." disabled={running} onClick={() => saveItem('shots', shot.id, null)}>Remove shot</Button>
      </div>
    </Card>
  );
}

export default function StoryboardStep({ studio }) {
  const { scenes, shots } = studio.project;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="storyboard" label="Plan shots for scenes without any" />
        {shots.length > 0 && <PaidButton studio={studio} action="frames" label="Make all missing frames" />}
      </div>
      {!scenes.length && <Empty>No scenes yet. Write the script first.</Empty>}
      {scenes.map((scene, i) => {
        const own = shots.filter((s) => s.scene_id === scene.id);
        return (
          <section key={scene.id} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-white">Scene {i + 1}: {scene.title}</h2>
              <PaidButton studio={studio} action="storyboard" ids={[scene.id]} label={own.length ? 'Redo shots' : 'Plan shots'} />
            </div>
            <Grid>{own.map((shot) => <Shot key={shot.id} studio={studio} shot={shot} number={shots.indexOf(shot) + 1} />)}</Grid>
          </section>
        );
      })}
    </>
  );
}
