/**
 * GO AI Studio: GenerationsPanel
 *
 * Displays generation history with retry, delete, and use-as-input actions.
 */

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { type GenerationJob } from './svStudio/generationGateway';
import { detectOutputType, extensionOutputType } from './svStudio/outputRenderer';
import { formatUsd } from './svStudio/format';
import { VideoPageStep, isHostedUrl } from '../../../components/VideoPageStep';

interface GenerationsPanelProps {
  jobs: GenerationJob[];
  loading?: boolean;
  onRetry?: (job: GenerationJob) => void;
  onDelete?: (jobId: string) => void;
  /** Puts the job's prompt back in the prompt bar. */
  onUseAsInput?: (job: GenerationJob) => void;
  /** Loads older generations from the account history; the button shows only when this is set. */
  onLoadMore?: () => void;
  loadingMore?: boolean;
}

type FilterType = 'all' | 'images' | 'video' | 'audio' | 'avatar' | '3d';

const VIDEO_URL = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

/** Full-size view of a finished result. Escape or a click outside closes it. */
/** What the user typed: `prompt`, or `text` for models whose schema names it that way. */
const promptOf = (j: GenerationJob): string => {
  const v = j.input?.prompt ?? j.input?.text;
  return typeof v === 'string' ? v : '';
};

function Viewer({ job, type, url, onClose }: { job: GenerationJob; type: string; url: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="generation-viewer" role="dialog" aria-modal="true" aria-label="Generation viewer" onClick={onClose}>
      <div className="generation-viewer-body" onClick={e => e.stopPropagation()}>
        {type === 'image' && <img src={url} alt={promptOf(job) || 'Generated image'} />}
        {type === 'video' && <video src={url} controls autoPlay loop />}
        {type === 'audio' && <audio src={url} controls autoPlay />}
        <div className="generation-viewer-bar">
          <span className="generation-viewer-title">{job.modelName}</span>
          <a href={url} target="_blank" rel="noreferrer" className="generation-action-btn">Open original</a>
          <button type="button" className="generation-action-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

export default function GenerationsPanel({ jobs, loading, onRetry, onDelete, onUseAsInput, onLoadMore, loadingMore }: GenerationsPanelProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewing, setViewing] = useState<{ job: GenerationJob; type: string; url: string } | null>(null);
  // A model can return several results for one run; this is the one shown on each card.
  const [picked, setPicked] = useState<Record<string, number>>({});
  const closeViewer = useCallback(() => setViewing(null), []);

  const filteredJobs = useMemo(() => {
    let result = jobs;

    // Filter by type
    if (filter !== 'all') {
      result = result.filter(j => {
        const type = extensionOutputType(j.output) || j.outputType || detectOutputType(j.output, j.modelId);
        if (filter === 'images') return type === 'image';
        if (filter === 'video') return type === 'video';
        if (filter === 'audio') return type === 'audio';
        if (filter === 'avatar') return j.mode === 'avatar' || j.modelId.toLowerCase().includes('avatar') || j.modelId.toLowerCase().includes('lip');
        if (filter === '3d') return type === '3d' || j.mode === '3d';
        return true;
      });
    }

    // Filter by search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(j =>
        j.modelName.toLowerCase().includes(q) ||
        promptOf(j).toLowerCase().includes(q)
      );
    }

    return result;
  }, [jobs, filter, searchQuery]);

  const handleDelete = useCallback((jobId: string) => {
    if (window.confirm('Remove this generation from the list? It stays in your MuAPI account history.')) {
      onDelete?.(jobId);
    }
  }, [onDelete]);

  const handleRetry = useCallback((job: GenerationJob) => {
    onRetry?.(job);
  }, [onRetry]);

  const handleUseAsInput = useCallback((job: GenerationJob) => {
    onUseAsInput?.(job);
  }, [onUseAsInput]);

  if (loading) {
    return (
      <div className="generations-panel-loading">
        <div className="smart-skeleton" />
        <div className="smart-skeleton" />
        <div className="smart-skeleton" />
      </div>
    );
  }

  return (
    <div className="generations-panel">
      {/* Filters */}
      <div className="generations-panel-filters">
        <div className="generations-filter-tabs">
          {(['all', 'images', 'video', 'audio', 'avatar', '3d'] as FilterType[]).map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`generations-filter-tab ${filter === f ? 'is-active' : ''}`}
            >
              {f === 'all' ? 'All' : f === 'images' ? 'Images' : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search generations..."
          className="generations-search"
        />
      </div>

      {/* Jobs List */}
      <div className="generations-list">
        {filteredJobs.length === 0 ? (
          <div className="generations-empty">
            <p>No generations yet. Start by entering a prompt and clicking Generate.</p>
          </div>
        ) : (
          filteredJobs.map(job => {
            // The job's own type wins (it is what the Images/Video filters use); detect only when it has none.
            const all = (job.outputs && job.outputs.length ? job.outputs : job.output ? [job.output] : []).map(String);
            const at = Math.min(picked[job.id] ?? 0, Math.max(all.length - 1, 0));
            const current = all[at];
            const step = (by: number) => setPicked(prev => ({ ...prev, [job.id]: (at + by + all.length) % all.length }));
            // What the file itself is wins: a model grouped under video (an effects model) can still return a picture.
            const outputType = current ? (extensionOutputType(current) || job.outputType || detectOutputType(current, job.modelId)) : 'unknown';
            const shownType = outputType;
            const statusClass = job.status === 'completed' ? 'is-completed' :
                               job.status === 'failed' ? 'is-failed' : 'is-processing';

            return (
              <div key={job.id} className={`generation-card ${statusClass}`}>
                {/* Generation Preview */}
                <div className="generation-card-preview">
                  {shownType === 'image' && !!current && (
                    <button type="button" className="generation-card-open" onClick={() => setViewing({ job, type: 'image', url: current })} aria-label="View image">
                      <img src={current} alt="Generated" />
                    </button>
                  )}
                  {shownType === 'video' && !!current && (
                    <video src={current} controls preload="metadata" aria-label="Generated video" />
                  )}
                  {shownType === 'audio' && !!current && (
                    <audio src={current} controls />
                  )}
                  {shownType === '3d' && !!current && (
                    <div className="generation-card-placeholder">
                      <a href={current} target="_blank" rel="noreferrer">Open 3D model</a>
                    </div>
                  )}
                  {shownType === 'unknown' && (
                    <div className="generation-card-placeholder">
                      {current ? (
                        <a href={current} target="_blank" rel="noreferrer">Open output</a>
                      ) : (
                        <span>{job.status === 'failed' ? 'Failed' : job.status === 'completed' ? 'No output' : 'Generating...'}</span>
                      )}
                    </div>
                  )}
                </div>
                {all.length > 1 && (
                  <div className="generation-card-outputs" role="group" aria-label="Results of this run">
                    <button type="button" className="generation-action-btn" onClick={() => step(-1)} aria-label="Previous result">‹</button>
                    <span>{at + 1} / {all.length}</span>
                    <button type="button" className="generation-action-btn" onClick={() => step(1)} aria-label="Next result">›</button>
                  </div>
                )}

                {/* Generation Info */}
                <div className="generation-card-info">
                  <div className="generation-card-header">
                    <span className="generation-card-model">{job.modelName}</span>
                    <span className={`generation-card-status ${statusClass}`}>{job.status}</span>
                  </div>
                  {job.status === 'failed' && job.error && (
                    <p className="generation-card-error" role="alert">{job.error}</p>
                  )}
                  {!!promptOf(job) && (
                    <p className="generation-card-prompt">{promptOf(job)}</p>
                  )}
                  <div className="generation-card-meta">
                    <span>{new Date(job.createdAt).toLocaleString()}</span>
                    {typeof job.cost === 'number' && job.cost > 0 && <span>{formatUsd(job.cost)}</span>}
                  </div>
                </div>

                {/* Actions */}
                <div className="generation-card-actions">
                  {(job.status === 'completed' || job.status === 'failed') && (
                    <button
                      type="button"
                      onClick={() => handleRetry(job)}
                      className="generation-action-btn"
                      title="Retry"
                    >
                      🔄
                    </button>
                  )}
                  {job.status === 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleUseAsInput(job)}
                        className="generation-action-btn"
                        title="Reuse this prompt"
                        aria-label="Reuse prompt"
                      >
                        ↗️
                      </button>
                      {(outputType === 'image' || outputType === 'video') && !!current && isHostedUrl(current) && (
                        <VideoPageStep
                          mediaUrl={current}
                          mediaType={outputType === 'video' || VIDEO_URL.test(current) ? 'video' : 'image'}
                          title={promptOf(job).slice(0, 80) || job.modelName}
                          studio="muapi-studio"
                          label=""
                          className="generation-action-btn generation-action-video-page"
                        />
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(job.id)}
                    className="generation-action-btn generation-action-delete"
                    title="Delete"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            );
          })
        )}
        {onLoadMore && (
          <button type="button" className="generation-load-more" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading...' : 'Load more history'}
          </button>
        )}
      </div>
      {viewing && <Viewer job={viewing.job} type={viewing.type} url={viewing.url} onClose={closeViewer} />}
    </div>
  );
}
