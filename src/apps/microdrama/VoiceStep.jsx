'use client';

import React from 'react';
import { Card, Empty, Failure, Field, Grid, Media, PaidButton, Select } from './parts.jsx';

export default function VoiceStep({ studio }) {
  const { project, running, saveItem } = studio;
  const characters = project.assets.filter((a) => a.kind === 'character');
  if (!project.shots.length) return <Empty>No shots yet. Make the storyboard first.</Empty>;
  return (
    <>
      <Empty>Each character&apos;s voice is chosen in the Assets step. Only shots with dialogue get speech.</Empty>
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="voices" label="Make all missing voices" />
        <PaidButton studio={studio} action="lipsync" label="Lip sync all missing" />
      </div>
      <Grid>
        {project.shots.map((shot, i) => {
          const known = characters.some((c) => c.name === shot.speaker);
          const options = [{ id: '', label: 'Nobody' }, ...characters.map((c) => ({ id: c.name, label: c.name })),
            ...(shot.speaker && !known ? [{ id: shot.speaker, label: characters.find((c) => c.id === shot.speaker)?.name || shot.speaker }] : [])];
          return (
            <Card key={shot.id} title={`Shot ${i + 1}`}>
              <Media url={shot.lipsync_url || shot.video_url} kind="video" label={`Shot ${i + 1} clip`} />
              <Failure item={shot} />
              <Select label="Speaker" options={options} value={shot.speaker} disabled={running} onSave={(speaker) => saveItem('shots', shot.id, { speaker })} />
              <Field label="Dialogue" rows={2} value={shot.dialogue} disabled={running} onSave={(dialogue) => saveItem('shots', shot.id, { dialogue })} />
              <Media url={shot.voice_url} kind="audio" label={`Shot ${i + 1} voice`} />
              {shot.dialogue && (
                <div className="flex flex-wrap gap-2">
                  <PaidButton studio={studio} action="voices" ids={[shot.id]} label={shot.voice_url ? 'Redo voice' : 'Make voice'} />
                  {shot.video_url && shot.voice_url && <PaidButton studio={studio} action="lipsync" ids={[shot.id]} label={shot.lipsync_url ? 'Redo lip sync' : 'Lip sync'} />}
                </div>
              )}
            </Card>
          );
        })}
      </Grid>
    </>
  );
}
