'use client';

import React, { useState } from 'react';
import { Button, Card, Empty, Media } from './parts.jsx';

export default function ExportStep({ studio }) {
  const { project, running, run } = studio;
  const [skip, setSkip] = useState(false);
  const missing = project.shots.map((s, i) => (s.video_url || s.lipsync_url ? null : i + 1)).filter(Boolean);
  const { video_url: video, srt_url: srt, skipped = [] } = project.export || {};
  const name = (id) => { const i = project.shots.findIndex((s) => s.id === id); return i < 0 ? id : `Shot ${i + 1}`; };
  return (
    <Card>
      <Empty>Joins the clips into one MP4 with a subtitle file timed to it.</Empty>
      {missing.length > 0 && <p className="text-xs text-red-300">Shots without a clip: {missing.join(', ')}</p>}
      <label className="text-xs text-white/70 flex items-center gap-2">
        <input type="checkbox" checked={skip} disabled={running} onChange={(e) => setSkip(e.target.checked)} />Leave out shots that have no clip
      </label>
      <div className="flex">
        <Button help="Builds the finished video on the server." disabled={running || !project.shots.length || (missing.length > 0 && !skip)} onClick={() => run('export', { skip_missing: skip })}>Export video</Button>
      </div>
      {skipped.length > 0 && <p className="text-xs text-red-300" role="alert">Left out: {skipped.map((s) => s?.label || name(s?.id ?? s)).join(', ')}</p>}
      <Media url={video} kind="video" label="Finished video" />
      {video && (
        <div className="flex gap-4 text-xs text-primary">
          <a href={video} target="_blank" rel="noopener noreferrer">Open video</a>
          <a href={video} download={`microdrama-${project.id}.mp4`}>Download video</a>
          {srt && <a href={srt} download={`microdrama-${project.id}.srt`}>Download subtitles</a>}
        </div>
      )}
    </Card>
  );
}
