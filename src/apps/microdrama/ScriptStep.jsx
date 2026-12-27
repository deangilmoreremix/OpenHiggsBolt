'use client';

import React, { useState } from 'react';
import { Button, Card, Empty, Field, Grid, PaidButton } from './parts.jsx';
import { FIELD } from './options.js';

function Scene({ studio, scene, index }) {
  const [instruction, setInstruction] = useState('');
  const { running, saveItem } = studio;
  return (
    <Card title={`Scene ${index + 1}`}>
      <Field label="Scene title" value={scene.title} disabled={running} onSave={(title) => saveItem('scenes', scene.id, { title })} />
      <Field label="Scene script" rows={8} value={scene.script} disabled={running} onSave={(script) => saveItem('scenes', scene.id, { script })} />
      <input aria-label={`AI help for scene ${index + 1}`} placeholder="Ask AI to change this scene…" className={FIELD} value={instruction} disabled={running} onChange={(e) => setInstruction(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="rewrite" ids={[scene.id]} extra={{ instruction: instruction.trim() }} label="Rewrite with AI" disabled={!instruction.trim()} />
        <Button help="Removes this scene from the project." disabled={running} onClick={() => saveItem('scenes', scene.id, null)}>Remove scene</Button>
      </div>
    </Card>
  );
}

export default function ScriptStep({ studio }) {
  const { project, running, save } = studio;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="script" label={project.scenes.length ? 'Write the script again' : 'Write the script'}
          warning={project.scenes.length ? `This replaces your scenes${project.shots.length ? ' and clears all shots, with their frames, clips and voices' : ''}.` : ''} />
      </div>
      <Field label="Story" rows={5} value={project.story} disabled={running} onSave={(story) => save(() => ({ story }))} />
      {!project.scenes.length && <Empty>No scenes yet.</Empty>}
      <Grid>{project.scenes.map((scene, i) => <Scene key={scene.id} studio={studio} scene={scene} index={i} />)}</Grid>
    </>
  );
}
