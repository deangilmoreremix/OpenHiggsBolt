'use client';

// "Your dramas": the one-click jobs kept in this browser.
import React from 'react';
import { CARD, SECTION_LABEL, STAGES } from './options.js';

export default function History({ jobs, brokenUrls, setBrokenUrls }) {
  return (
    <section className="pt-4">
      <h2 className={`${SECTION_LABEL} mb-4`}>Your dramas</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {jobs.map((job) => (
          <div key={job.id} className={CARD} data-result-card={job.id}>
            {job.status === 'completed' && job.video_url && !brokenUrls.includes(job.video_url) ? (
              <video src={job.video_url} onError={() => setBrokenUrls((urls) => (urls.includes(job.video_url) ? urls : [...urls, job.video_url]))} controls playsInline loop autoPlay={job === jobs[0]} muted preload="metadata" className={`w-full bg-black ${job.ratio === '9:16' ? 'aspect-[9/16] max-h-80 object-contain' : job.ratio === '1:1' ? 'aspect-square max-h-80 object-contain' : 'aspect-video'}`} />
            ) : (
              <div className="w-full aspect-video bg-white/[0.03] flex flex-col items-center justify-center gap-3 px-4 text-center" role="status">
                {job.status === 'completed' ? (
                  <p className="text-xs text-red-300">This video could not be loaded. Reload the page to try again.</p>
                ) : job.status === 'failed' ? (
                  <p className="text-xs text-red-300 break-words">{job.error || 'Generation failed'}</p>
                ) : (
                  <>
                    <ol className="flex flex-wrap justify-center gap-x-2 gap-y-1">
                      {STAGES.map(([name, from, to]) => {
                        const p = job.progress || 0;
                        const state = p >= to ? 'done' : p >= from ? 'active' : 'pending';
                        return <li key={name} data-state={state} className={`text-[10px] ${state === 'done' ? 'text-primary' : state === 'active' ? 'text-white font-bold' : 'text-white/30'}`}>{state === 'done' ? '✓ ' : ''}{name}</li>;
                      })}
                    </ol>
                    <p className="text-xs text-white/60">{job.message || 'Starting…'} <span className="text-white/40">{job.progress || 0}%</span></p>
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full bg-primary transition-all" style={{ width: `${job.progress || 2}%` }} /></div>
                  </>
                )}
              </div>
            )}
            {job.log?.length > 0 && (
              <details className="px-3 py-2 border-t border-white/5 text-[11px] text-white/50" open={job.status === 'running'}>
                <summary className="cursor-pointer">Pipeline log</summary>
                <ul className="max-h-24 overflow-y-auto custom-scrollbar mt-1">{job.log.map((line, i) => <li key={i}>{line}</li>)}</ul>
              </details>
            )}
            <div className="p-3 bg-black/80 border-t border-white/5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-white/70 text-xs line-clamp-3">{job.prompt}</p>
                <p className="text-white/30 text-[10px] mt-1 truncate">{[job.style, job.ratio, `Job ${job.id.slice(0, 8)}`].filter(Boolean).join(' · ')}</p>
              </div>
              {job.status === 'completed' && job.video_url && !brokenUrls.includes(job.video_url) && (
                <div className="flex gap-3 shrink-0 text-xs text-primary">
                  <a href={job.video_url} target="_blank" rel="noopener noreferrer">Open</a>
                  <a href={job.video_url} download={`microdrama-${job.id}.mp4`}>Download</a>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
