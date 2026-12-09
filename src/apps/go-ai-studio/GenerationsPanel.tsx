/**
 * GO AI Studio: GenerationsPanel
 *
 * Displays generation history with retry, delete, and use-as-input actions.
 */

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { type GenerationJob } from './svStudio/generationGateway';
import { detectOutputType } from './svStudio/outputRenderer';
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
function Viewer({ job, type, onClose }: { job: GenerationJob; type: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const url = String(job.output);
  return (
    <div className="generation-viewer" role="dialog" aria-modal="true" aria-label="Generation viewer" onClick={onClose}>
      <div className="generation-viewer-body" onClick={e => e.stopPropagation()}>
        {type === 'image' && <img src={url} alt={String(job.input.prompt || 'Generated image')} />}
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
  const [viewing, setViewing] = useState<{ job: GenerationJob; type: string } | null>(null);
  const closeViewer = useCallback(() => setViewing(null), []);

  const filteredJobs = useMemo(() => {
    let result = jobs;

    // Filter by type
    if (filter !== 'all') {
      result = result.filter(j => {
        const type = j.outputType || detectOutputType(j.output, j.modelId);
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
        (j.input?.prompt && String(j.input.prompt).toLowerCase().includes(q))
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
            const outputType = job.output ? (job.outputType || detectOutputType(job.output, job.modelId)) : 'unknown';
            const shownType = outputType;
            const statusClass = job.status === 'completed' ? 'is-completed' :
                               job.status === 'failed' ? 'is-failed' : 'is-processing';

            return (
              <div key={job.id} className={`generation-card ${statusClass}`}>
                {/* Generation Preview */}
                <div className="generation-card-preview">
                  {shownType === 'image' && !!job.output && (
                    <button type="button" className="generation-card-open" onClick={() => setViewing({ job, type: 'image' })} aria-label="View image">
                      <img src={String(job.output)} alt="Generated" />
                    </button>
                  )}
                  {shownType === 'video' && !!job.output && (
                    <video src={String(job.output)} controls preload="metadata" aria-label="Generated video" />
                  )}
                  {shownType === 'audio' && !!job.output && (
                    <audio src={String(job.output)} controls />
                  )}
                  {shownType === '3d' && !!job.output && (
                    <div className="generation-card-placeholder">
                      <a href={String(job.output)} target="_blank" rel="noreferrer">Open 3D model</a>
                    </div>
                  )}
                  {shownType === 'unknown' && (
                    <div className="generation-card-placeholder">
                      {job.output ? (
                        <a href={String(job.output)} target="_blank" rel="noreferrer">Open output</a>
                      ) : (
                        <span>{job.status === 'failed' ? 'Failed' : job.status === 'completed' ? 'No output' : 'Generating...'}</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Generation Info */}
                <div className="generation-card-info">
                  <div className="generation-card-header">
                    <span className="generation-card-model">{job.modelName}</span>
                    <span className={`generation-card-status ${statusClass}`}>{job.status}</span>
                  </div>
                  {job.status === 'failed' && job.error && (
                    <p className="generation-card-error" role="alert">{job.error}</p>
                  )}
                  {!!job.input?.prompt && (
                    <p className="generation-card-prompt">{String(job.input.prompt)}</p>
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
                      {(outputType === 'image' || outputType === 'video') && typeof job.output === 'string' && isHostedUrl(job.output) && (
                        <VideoPageStep
                          mediaUrl={job.output}
                          mediaType={outputType === 'video' || VIDEO_URL.test(job.output) ? 'video' : 'image'}
                          title={String(job.input?.prompt || '').slice(0, 80) || job.modelName}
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
      {viewing && <Viewer job={viewing.job} type={viewing.type} onClose={closeViewer} />}
    </div>
  );
}
