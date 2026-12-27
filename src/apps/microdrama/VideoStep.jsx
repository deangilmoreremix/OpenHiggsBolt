'use client';

import React from 'react';
import { Card, Empty, Failure, Field, Grid, Media, PaidButton } from './parts.jsx';

export default function VideoStep({ studio }) {
  const { project, running, saveItem } = studio;
  if (!project.shots.length) return <Empty>No shots yet. Make the storyboard first.</Empty>;
  return (
    <>
      <div className="flex flex-wrap gap-2"><PaidButton studio={studio} action="videos" label="Make all missing clips" /></div>
      <Grid>
        {project.shots.map((shot, i) => (
          <Card key={shot.id} title={`Shot ${i + 1}`}>
            {shot.video_url ? <Media url={shot.video_url} kind="video" label={`Shot ${i + 1} clip`} /> : <Media url={shot.frame_url} kind="image" label={`Shot ${i + 1} first frame`} />}
            <Failure item={shot} />
            <Field label="Motion" rows={2} value={shot.motion} disabled={running} onSave={(motion) => saveItem('shots', shot.id, { motion })} />
            <div className="flex flex-wrap gap-2">
              <PaidButton studio={studio} action="videos" ids={[shot.id]} label={shot.video_url ? 'Redo clip' : 'Make clip'} />
            </div>
          </Card>
        ))}
      </Grid>
    </>
  );
}
